import { Router } from "express";
import { db, contributionsTable, ordersTable, participantsTable, usersTable, activityTable } from "@workspace/db";
import { eq, and } from "drizzle-orm";
import { v4 as uuidv4 } from "uuid";
import { requireAuth, upsertUser, type AuthRequest } from "../middlewares/auth";
import { emitToOrder } from "../lib/socket";
import {
  AddContributionBody,
  AddContributionParams,
  RemoveContributionParams,
  ListContributionsParams,
} from "@workspace/api-zod";

const router = Router({ mergeParams: true });

router.get("/", requireAuth, async (req: AuthRequest, res) => {
  const { orderId } = ListContributionsParams.parse(req.params);

  const contributions = await db
    .select()
    .from(contributionsTable)
    .where(eq(contributionsTable.orderId, orderId));

  const userIds = [...new Set(contributions.map((c) => c.userId))];
  const users =
    userIds.length > 0
      ? await db.select().from(usersTable).where(
          userIds.length === 1
            ? eq(usersTable.id, userIds[0])
            : eq(usersTable.id, userIds[0])
        )
      : [];
  const userMap = new Map(users.map((u) => [u.id, u]));

  res.json(
    contributions.map((c) => ({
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
    }))
  );
});

router.post("/", requireAuth, async (req: AuthRequest, res) => {
  const { orderId } = AddContributionParams.parse(req.params);
  const clerkId = req.userId!;

  const clerkUser = (req as any).auth?.sessionClaims;
  const email = clerkUser?.email ?? `${clerkId}@collab.buy`;
  const name = clerkUser?.fullName ?? clerkUser?.firstName ?? "User";
  await upsertUser(clerkId, email, name);

  const orders = await db
    .select()
    .from(ordersTable)
    .where(eq(ordersTable.id, orderId))
    .limit(1);
  if (orders.length === 0) {
    res.status(404).json({ error: "Order not found" });
    return;
  }

  const participant = await db
    .select()
    .from(participantsTable)
    .where(
      and(
        eq(participantsTable.orderId, orderId),
        eq(participantsTable.userId, clerkId)
      )
    )
    .limit(1);

  if (participant.length === 0) {
    await db.insert(participantsTable).values({ orderId, userId: clerkId });
  }

  const body = AddContributionBody.parse(req.body);

  const contributionId = uuidv4();
  await db.insert(contributionsTable).values({
    id: contributionId,
    orderId,
    userId: clerkId,
    amount: body.amount,
    note: body.note ?? null,
  });

  await db.insert(activityTable).values({
    id: uuidv4(),
    userId: clerkId,
    type: "contribution_added",
    message: `Added Rs.${(body.amount / 100).toFixed(0)} to "${orders[0].title}"`,
    orderId,
    orderTitle: orders[0].title,
    amount: body.amount,
  });

  const user = await db
    .select()
    .from(usersTable)
    .where(eq(usersTable.id, clerkId))
    .limit(1);

  const contribution = {
    id: contributionId,
    orderId,
    userId: clerkId,
    userName: user[0]?.name ?? name,
    userEmail: user[0]?.email ?? email,
    amount: body.amount,
    note: body.note ?? undefined,
    isPaid: false,
    createdAt: new Date().toISOString(),
  };

  emitToOrder(orderId, "contribution:added", contribution);

  res.status(201).json(contribution);
});

router.delete("/:contributionId", requireAuth, async (req: AuthRequest, res) => {
  const { orderId, contributionId } = RemoveContributionParams.parse(req.params);
  const clerkId = req.userId!;

  const contributions = await db
    .select()
    .from(contributionsTable)
    .where(
      and(
        eq(contributionsTable.id, contributionId),
        eq(contributionsTable.orderId, orderId)
      )
    )
    .limit(1);

  if (contributions.length === 0) {
    res.status(404).json({ error: "Contribution not found" });
    return;
  }

  if (contributions[0].userId !== clerkId) {
    res.status(403).json({ error: "Forbidden" });
    return;
  }

  await db
    .delete(contributionsTable)
    .where(eq(contributionsTable.id, contributionId));

  emitToOrder(orderId, "contribution:removed", { contributionId, orderId });

  res.json({ message: "Contribution removed" });
});

export default router;
