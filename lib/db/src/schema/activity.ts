import { pgTable, text, timestamp, integer, pgEnum } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod/v4";

export const activityTypeEnum = pgEnum("activity_type", [
  "order_created",
  "contribution_added",
  "order_joined",
  "order_completed",
  "payment_verified",
]);

export const activityTable = pgTable("activity", {
  id: text("id").primaryKey(),
  userId: text("user_id").notNull(),
  type: activityTypeEnum("type").notNull(),
  message: text("message").notNull(),
  orderId: text("order_id"),
  orderTitle: text("order_title"),
  amount: integer("amount"),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
});

export const insertActivitySchema = createInsertSchema(activityTable).omit({ createdAt: true });
export type InsertActivity = z.infer<typeof insertActivitySchema>;
export type Activity = typeof activityTable.$inferSelect;
