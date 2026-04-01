import { Router } from "express";
import { db, ordersTable, contributionsTable, participantsTable, activityTable } from "@workspace/db";
import { eq, and, sql, desc } from "drizzle-orm";
import { requireAuth, type AuthRequest } from "../middlewares/auth";
import { GetActivityFeedQueryParams } from "@workspace/api-zod";

const router = Router();

router.get("/summary", requireAuth, async (req: AuthRequest, res) => {
  const userId = req.dbUserId!;

  const createdOrders = await db
    .select({ id: ordersTable.id, status: ordersTable.status })
    .from(ordersTable)
    .where(eq(ordersTable.creatorId, userId));

  const joinedParticipations = await db
    .select({ orderId: participantsTable.orderId })
    .from(participantsTable)
    .where(eq(participantsTable.userId, userId));

  const allOrderIds = [...new Set([
    ...createdOrders.map((o) => o.id),
    ...joinedParticipations.map((p) => p.orderId),
  ])];

  const activeOrders = createdOrders.filter((o) => o.status === "active").length;
  const completedOrders = createdOrders.filter((o) => o.status === "completed").length;

  const contribResult = await db
    .select({
      total: sql<number>`coalesce(sum(amount), 0)::int`,
      paidTotal: sql<number>`coalesce(sum(case when is_paid then amount else 0 end), 0)::int`,
    })
    .from(contributionsTable)
    .where(eq(contributionsTable.userId, userId));

  const totalContributed = contribResult[0]?.paidTotal ?? 0;
  const estimatedDeliverySaved = completedOrders * 4000;
  const successRate = createdOrders.length > 0
    ? Math.round((completedOrders / createdOrders.length) * 100)
    : 0;

  res.json({
    totalOrdersCreated: createdOrders.length,
    totalOrdersJoined: joinedParticipations.length,
    activeOrders,
    completedOrders,
    totalContributed,
    totalSavedOnDelivery: estimatedDeliverySaved,
    successRate,
  });
});

router.get("/activity", requireAuth, async (req: AuthRequest, res) => {
  const { limit } = GetActivityFeedQueryParams.parse(req.query);
  const userId = req.dbUserId!;

  const activities = await db
    .select()
    .from(activityTable)
    .where(eq(activityTable.userId, userId))
    .orderBy(desc(activityTable.createdAt))
    .limit(limit ?? 10);

  res.json(
    activities.map((a) => ({
      id: a.id,
      type: a.type,
      message: a.message,
      orderId: a.orderId ?? undefined,
      orderTitle: a.orderTitle ?? undefined,
      amount: a.amount ?? undefined,
      createdAt: a.createdAt.toISOString(),
    }))
  );
});

router.get("/contribution-history", requireAuth, async (req: AuthRequest, res) => {
  const userId = req.dbUserId!;

  const contributions = await db
    .select({
      id: contributionsTable.id,
      orderId: contributionsTable.orderId,
      userId: contributionsTable.userId,
      amount: contributionsTable.amount,
      note: contributionsTable.note,
      isPaid: contributionsTable.isPaid,
      paymentId: contributionsTable.paymentId,
      createdAt: contributionsTable.createdAt,
      orderTitle: ordersTable.title,
      orderPlatform: ordersTable.platform,
      orderStatus: ordersTable.status,
    })
    .from(contributionsTable)
    .innerJoin(ordersTable, eq(contributionsTable.orderId, ordersTable.id))
    .where(eq(contributionsTable.userId, userId))
    .orderBy(desc(contributionsTable.createdAt));

  const totalPaid = contributions.filter((c) => c.isPaid).reduce((sum, c) => sum + c.amount, 0);
  const totalPending = contributions.filter((c) => !c.isPaid).reduce((sum, c) => sum + c.amount, 0);

  res.json({
    totalPaid,
    totalPending,
    contributions: contributions.map((c) => ({
      id: c.id,
      orderId: c.orderId,
      userId: c.userId,
      userName: "You",
      amount: c.amount,
      note: c.note ?? undefined,
      isPaid: c.isPaid,
      paymentId: c.paymentId ?? undefined,
      createdAt: c.createdAt.toISOString(),
      orderTitle: c.orderTitle,
      orderPlatform: c.orderPlatform,
      orderStatus: c.orderStatus,
    })),
  });
});

export default router;
