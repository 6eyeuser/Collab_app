import { Router } from "express";
import { db, ordersTable, participantsTable, contributionsTable, usersTable, activityTable } from "@workspace/db";
import { eq, and, sql, desc, inArray } from "drizzle-orm";
import { v4 as uuidv4 } from "uuid";
import { requireAuth, upsertUser, type AuthRequest } from "../middlewares/auth";
import { emitToOrder } from "../lib/socket";
import {
  CreateOrderBody,
  UpdateOrderBody,
  JoinOrderParams,
  GetOrderParams,
  DeleteOrderParams,
  UpdateOrderParams,
} from "@workspace/api-zod";

const router = Router();

function generateShareCode(): string {
  return Math.random().toString(36).substring(2, 8).toUpperCase();
}

async function getOrderWithStats(orderId: string) {
  const orders = await db.select().from(ordersTable).where(eq(ordersTable.id, orderId)).limit(1);
  if (orders.length === 0) return null;

  const order = orders[0];

  const creator = await db.select().from(usersTable).where(eq(usersTable.id, order.creatorId)).limit(1);
  const creatorName = creator.length > 0 ? creator[0].name : "Unknown";

  const participantCount = await db
    .select({ count: sql<number>`count(*)::int` })
    .from(participantsTable)
    .where(eq(participantsTable.orderId, orderId));

  const totalResult = await db
    .select({ total: sql<number>`coalesce(sum(amount), 0)::int` })
    .from(contributionsTable)
    .where(and(eq(contributionsTable.orderId, orderId)));

  const currentTotal = totalResult[0]?.total ?? 0;
  const progressPercentage = Math.min(100, Math.round((currentTotal / order.minimumOrderValue) * 100));

  return {
    id: order.id,
    title: order.title,
    description: order.description ?? undefined,
    platform: order.platform,
    creatorId: order.creatorId,
    creatorName,
    shareCode: order.shareCode,
    status: order.status,
    minimumOrderValue: order.minimumOrderValue,
    currentTotal,
    participantCount: participantCount[0]?.count ?? 0,
    progressPercentage,
    createdAt: order.createdAt.toISOString(),
    expiresAt: order.expiresAt?.toISOString() ?? undefined,
  };
}

router.get("/", requireAuth, async (req: AuthRequest, res) => {
  const { status, role } = req.query as { status?: string; role?: string };
  const userId = req.dbUserId!;

  let orderIds: string[] = [];

  if (!role || role === "creator" || role === "all") {
    const created = await db.select({ id: ordersTable.id }).from(ordersTable).where(eq(ordersTable.creatorId, userId));
    orderIds.push(...created.map((o) => o.id));
  }

  if (!role || role === "participant" || role === "all") {
    const joined = await db.select({ orderId: participantsTable.orderId })
      .from(participantsTable)
      .where(eq(participantsTable.userId, userId));
    orderIds.push(...joined.map((p) => p.orderId));
  }

  orderIds = [...new Set(orderIds)];

  if (orderIds.length === 0) {
    res.json([]);
    return;
  }

  let ordersQuery = db.select().from(ordersTable).where(inArray(ordersTable.id, orderIds));

  const orders = await ordersQuery.orderBy(desc(ordersTable.createdAt));

  const filteredOrders = status && status !== "all"
    ? orders.filter((o) => o.status === status)
    : orders;

  const result = await Promise.all(filteredOrders.map((o) => getOrderWithStats(o.id)));
  res.json(result.filter(Boolean));
});

router.post("/", requireAuth, async (req: AuthRequest, res) => {
  const authHeader = req.headers.authorization;
  const clerkId = req.userId!;

  const clerkUser = (req as any).auth?.sessionClaims;
  const email = clerkUser?.email ?? `${clerkId}@collab.buy`;
  const name = clerkUser?.fullName ?? clerkUser?.firstName ?? "User";

  await upsertUser(clerkId, email, name);

  const body = CreateOrderBody.parse(req.body);

  const orderId = uuidv4();
  const shareCode = generateShareCode();

  await db.insert(ordersTable).values({
    id: orderId,
    title: body.title,
    description: body.description ?? null,
    platform: body.platform,
    creatorId: clerkId,
    shareCode,
    minimumOrderValue: body.minimumOrderValue,
    expiresAt: body.expiresAt ? new Date(body.expiresAt) : null,
  });

  await db.insert(participantsTable).values({
    orderId,
    userId: clerkId,
  });

  await db.insert(activityTable).values({
    id: uuidv4(),
    userId: clerkId,
    type: "order_created",
    message: `Created order "${body.title}" on ${body.platform}`,
    orderId,
    orderTitle: body.title,
  });

  const order = await getOrderWithStats(orderId);
  res.status(201).json(order);
});

router.get("/join/:shareCode", requireAuth, async (req: AuthRequest, res) => {
  const { shareCode } = JoinOrderParams.parse(req.params);
  const order = await db.select().from(ordersTable).where(eq(ordersTable.shareCode, shareCode)).limit(1);
  if (order.length === 0) {
    res.status(404).json({ error: "Order not found" });
    return;
  }
  const orderDetail = await getOrderWithStats(order[0].id);
  res.json(orderDetail);
});

router.post("/join/:shareCode", requireAuth, async (req: AuthRequest, res) => {
  const { shareCode } = JoinOrderParams.parse(req.params);
  const clerkId = req.userId!;

  const clerkUser = (req as any).auth?.sessionClaims;
  const email = clerkUser?.email ?? `${clerkId}@collab.buy`;
  const name = clerkUser?.fullName ?? clerkUser?.firstName ?? "User";
  await upsertUser(clerkId, email, name);

  const orders = await db.select().from(ordersTable).where(eq(ordersTable.shareCode, shareCode)).limit(1);
  if (orders.length === 0) {
    res.status(404).json({ error: "Order not found" });
    return;
  }

  const order = orders[0];

  const existing = await db.select().from(participantsTable)
    .where(and(eq(participantsTable.orderId, order.id), eq(participantsTable.userId, clerkId)))
    .limit(1);

  if (existing.length === 0) {
    await db.insert(participantsTable).values({ orderId: order.id, userId: clerkId });

    await db.insert(activityTable).values({
      id: uuidv4(),
      userId: clerkId,
      type: "order_joined",
      message: `Joined order "${order.title}"`,
      orderId: order.id,
      orderTitle: order.title,
    });

    emitToOrder(order.id, "order:updated", { orderId: order.id });
  }

  const orderDetail = await getOrderWithStats(order.id);
  res.json(orderDetail);
});

router.get("/:orderId", requireAuth, async (req: AuthRequest, res) => {
  const { orderId } = GetOrderParams.parse(req.params);

  const order = await getOrderWithStats(orderId);
  if (!order) {
    res.status(404).json({ error: "Order not found" });
    return;
  }

  const contributionsRaw = await db.select().from(contributionsTable)
    .where(eq(contributionsTable.orderId, orderId))
    .orderBy(desc(contributionsTable.createdAt));

  const userIds = [...new Set(contributionsRaw.map((c) => c.userId))];
  const users = userIds.length > 0
    ? await db.select().from(usersTable).where(inArray(usersTable.id, userIds))
    : [];
  const userMap = new Map(users.map((u) => [u.id, u]));

  const contributions = contributionsRaw.map((c) => ({
    id: c.id,
    orderId: c.orderId,
    userId: c.userId,
    userName: userMap.get(c.userId)?.name ?? "Unknown",
    userEmail: userMap.get(c.userId)?.email ?? undefined,
    amount: c.amount,
    note: c.note ?? undefined,
    isPaid: c.isPaid,
    paymentId: c.paymentId ?? undefined,
    createdAt: c.createdAt.toISOString(),
  }));

  const participantsRaw = await db.select().from(participantsTable).where(eq(participantsTable.orderId, orderId));
  const participantUserIds = participantsRaw.map((p) => p.userId);
  const participantUsers = participantUserIds.length > 0
    ? await db.select().from(usersTable).where(inArray(usersTable.id, participantUserIds))
    : [];
  const participantUserMap = new Map(participantUsers.map((u) => [u.id, u]));

  const participantContribTotals = await db
    .select({
      userId: contributionsTable.userId,
      total: sql<number>`coalesce(sum(amount), 0)::int`,
    })
    .from(contributionsTable)
    .where(eq(contributionsTable.orderId, orderId))
    .groupBy(contributionsTable.userId);
  const contribMap = new Map(participantContribTotals.map((p) => [p.userId, p.total]));

  const participants = participantsRaw.map((p) => ({
    userId: p.userId,
    userName: participantUserMap.get(p.userId)?.name ?? "Unknown",
    userEmail: participantUserMap.get(p.userId)?.email ?? undefined,
    contributionTotal: contribMap.get(p.userId) ?? 0,
    joinedAt: p.joinedAt.toISOString(),
  }));

  res.json({ ...order, contributions, participants });
});

router.patch("/:orderId", requireAuth, async (req: AuthRequest, res) => {
  const { orderId } = UpdateOrderParams.parse(req.params);
  const userId = req.dbUserId!;

  const orders = await db.select().from(ordersTable).where(eq(ordersTable.id, orderId)).limit(1);
  if (orders.length === 0) {
    res.status(404).json({ error: "Order not found" });
    return;
  }
  if (orders[0].creatorId !== userId) {
    res.status(403).json({ error: "Forbidden" });
    return;
  }

  const body = UpdateOrderBody.parse(req.body);
  const updates: Partial<typeof ordersTable.$inferInsert> = { updatedAt: new Date() };
  if (body.title !== undefined) updates.title = body.title;
  if (body.description !== undefined) updates.description = body.description;
  if (body.status !== undefined) updates.status = body.status as any;
  if (body.expiresAt !== undefined) updates.expiresAt = body.expiresAt ? new Date(body.expiresAt) : null;

  await db.update(ordersTable).set(updates).where(eq(ordersTable.id, orderId));

  if (body.status === "completed") {
    await db.insert(activityTable).values({
      id: uuidv4(),
      userId,
      type: "order_completed",
      message: `Completed order "${orders[0].title}"`,
      orderId,
      orderTitle: orders[0].title,
    });
  }

  emitToOrder(orderId, "order:updated", { orderId });

  const updatedOrder = await getOrderWithStats(orderId);
  res.json(updatedOrder);
});

router.delete("/:orderId", requireAuth, async (req: AuthRequest, res) => {
  const { orderId } = DeleteOrderParams.parse(req.params);
  const userId = req.dbUserId!;

  const orders = await db.select().from(ordersTable).where(eq(ordersTable.id, orderId)).limit(1);
  if (orders.length === 0) {
    res.status(404).json({ error: "Order not found" });
    return;
  }
  if (orders[0].creatorId !== userId) {
    res.status(403).json({ error: "Forbidden" });
    return;
  }

  await db.update(ordersTable).set({ status: "cancelled", updatedAt: new Date() }).where(eq(ordersTable.id, orderId));
  emitToOrder(orderId, "order:updated", { orderId });

  res.json({ message: "Order cancelled" });
});

export default router;
