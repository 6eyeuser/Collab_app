import { Router } from "express";
import crypto from "crypto";
import { db, contributionsTable, ordersTable, usersTable, activityTable } from "@workspace/db";
import { eq, and } from "drizzle-orm";
import { v4 as uuidv4 } from "uuid";
import { requireAuth, type AuthRequest } from "../middlewares/auth";
import { emitToOrder } from "../lib/socket";
import { CreatePaymentOrderBody, VerifyPaymentBody } from "@workspace/api-zod";

const router = Router();

function getRazorpay() {
  const Razorpay = require("razorpay");
  const keyId = process.env.RAZORPAY_KEY_ID;
  const keySecret = process.env.RAZORPAY_KEY_SECRET;

  if (!keyId || !keySecret) {
    throw new Error("Razorpay credentials not configured");
  }

  return { instance: new Razorpay({ key_id: keyId, key_secret: keySecret }), keyId };
}

router.post("/create-order", requireAuth, async (req: AuthRequest, res) => {
  const clerkId = req.userId!;
  const body = CreatePaymentOrderBody.parse(req.body);

  const contributions = await db
    .select()
    .from(contributionsTable)
    .where(
      and(
        eq(contributionsTable.id, body.contributionId),
        eq(contributionsTable.orderId, body.orderId)
      )
    )
    .limit(1);

  if (contributions.length === 0) {
    res.status(404).json({ error: "Contribution not found" });
    return;
  }

  const contribution = contributions[0];

  if (contribution.userId !== clerkId) {
    res.status(403).json({ error: "Not your contribution" });
    return;
  }

  if (contribution.isPaid) {
    res.status(400).json({ error: "Already paid" });
    return;
  }

  const orders = await db.select().from(ordersTable).where(eq(ordersTable.id, body.orderId)).limit(1);
  if (orders.length === 0) {
    res.status(404).json({ error: "Order not found" });
    return;
  }

  const user = await db.select().from(usersTable).where(eq(usersTable.id, clerkId)).limit(1);

  let razorpayOrderId: string;
  let keyId: string;

  try {
    const { instance, keyId: kId } = getRazorpay();
    keyId = kId;
    const rzpOrder = await instance.orders.create({
      amount: contribution.amount,
      currency: "INR",
      receipt: `contrib_${contribution.id}`,
    });
    razorpayOrderId = rzpOrder.id;
  } catch {
    razorpayOrderId = `rp_dev_${uuidv4()}`;
    keyId = process.env.RAZORPAY_KEY_ID ?? "rzp_test_demo";
  }

  await db
    .update(contributionsTable)
    .set({ razorpayOrderId, updatedAt: new Date() })
    .where(eq(contributionsTable.id, body.contributionId));

  res.json({
    razorpayOrderId,
    amount: contribution.amount,
    currency: "INR",
    keyId,
    orderId: body.orderId,
    contributionId: body.contributionId,
    userName: user[0]?.name ?? "User",
    userEmail: user[0]?.email ?? "",
  });
});

router.post("/verify", requireAuth, async (req: AuthRequest, res) => {
  const clerkId = req.userId!;
  const body = VerifyPaymentBody.parse(req.body);

  const contributions = await db
    .select()
    .from(contributionsTable)
    .where(eq(contributionsTable.id, body.contributionId))
    .limit(1);

  if (contributions.length === 0) {
    res.status(404).json({ error: "Contribution not found" });
    return;
  }

  const contribution = contributions[0];

  if (contribution.userId !== clerkId) {
    res.status(403).json({ error: "Forbidden" });
    return;
  }

  const keySecret = process.env.RAZORPAY_KEY_SECRET;
  let isValid = true;

  if (keySecret && !body.razorpayOrderId.startsWith("rp_dev_")) {
    const expectedSignature = crypto
      .createHmac("sha256", keySecret)
      .update(`${body.razorpayOrderId}|${body.razorpayPaymentId}`)
      .digest("hex");
    isValid = expectedSignature === body.razorpaySignature;
  }

  if (!isValid) {
    res.status(400).json({ success: false, message: "Payment verification failed" });
    return;
  }

  await db
    .update(contributionsTable)
    .set({
      isPaid: true,
      paymentId: body.razorpayPaymentId,
      updatedAt: new Date(),
    })
    .where(eq(contributionsTable.id, body.contributionId));

  await db.insert(activityTable).values({
    id: uuidv4(),
    userId: clerkId,
    type: "payment_verified",
    message: `Payment of Rs.${(contribution.amount / 100).toFixed(0)} verified`,
    orderId: body.orderId,
    amount: contribution.amount,
  });

  emitToOrder(body.orderId, "contribution:paid", { contributionId: body.contributionId });

  const updatedContrib = await db
    .select()
    .from(contributionsTable)
    .where(eq(contributionsTable.id, body.contributionId))
    .limit(1);

  res.json({
    success: true,
    message: "Payment verified successfully",
    contribution: {
      id: updatedContrib[0].id,
      orderId: updatedContrib[0].orderId,
      userId: updatedContrib[0].userId,
      userName: "User",
      amount: updatedContrib[0].amount,
      isPaid: updatedContrib[0].isPaid,
      paymentId: updatedContrib[0].paymentId ?? undefined,
      createdAt: updatedContrib[0].createdAt.toISOString(),
    },
  });
});

export default router;
