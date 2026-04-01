import { z } from "zod";

// Health
export const HealthCheckResponse = z.object({
  status: z.string(),
});
export type HealthCheckResponse = z.infer<typeof HealthCheckResponse>;

// Orders
export const CreateOrderBody = z.object({
  platform: z.string(),
  title: z.string(),
  minValue: z.number().optional(),
  targetAmount: z.number().optional(),
  notes: z.string().optional(),
});
export type CreateOrderBody = z.infer<typeof CreateOrderBody>;

export const UpdateOrderBody = z.object({
  status: z.enum(["active", "completed", "cancelled"]).optional(),
  title: z.string().optional(),
});
export type UpdateOrderBody = z.infer<typeof UpdateOrderBody>;

export const JoinOrderParams = z.object({
  shareCode: z.string(),
});
export type JoinOrderParams = z.infer<typeof JoinOrderParams>;

export const GetOrderParams = z.object({
  orderId: z.string(),
});
export type GetOrderParams = z.infer<typeof GetOrderParams>;

export const DeleteOrderParams = z.object({
  orderId: z.string(),
});
export type DeleteOrderParams = z.infer<typeof DeleteOrderParams>;

export const UpdateOrderParams = z.object({
  orderId: z.string(),
});
export type UpdateOrderParams = z.infer<typeof UpdateOrderParams>;

// Contributions
export const AddContributionBody = z.object({
  amount: z.number(),
  description: z.string().optional(),
});
export type AddContributionBody = z.infer<typeof AddContributionBody>;

export const AddContributionParams = z.object({
  orderId: z.string(),
});
export type AddContributionParams = z.infer<typeof AddContributionParams>;

export const RemoveContributionParams = z.object({
  orderId: z.string(),
  contributionId: z.string(),
});
export type RemoveContributionParams = z.infer<typeof RemoveContributionParams>;

export const ListContributionsParams = z.object({
  orderId: z.string(),
});
export type ListContributionsParams = z.infer<typeof ListContributionsParams>;

// Payments
export const CreatePaymentOrderBody = z.object({
  orderId: z.string(),
  amount: z.number(),
  userId: z.string().optional(),
});
export type CreatePaymentOrderBody = z.infer<typeof CreatePaymentOrderBody>;

export const VerifyPaymentBody = z.object({
  razorpayOrderId: z.string(),
  razorpayPaymentId: z.string(),
  razorpaySignature: z.string(),
});
export type VerifyPaymentBody = z.infer<typeof VerifyPaymentBody>;

// Dashboard
export const GetActivityFeedQueryParams = z.object({
  limit: z.number().optional(),
  offset: z.number().optional(),
});
export type GetActivityFeedQueryParams = z.infer<
  typeof GetActivityFeedQueryParams
>;

// Recommendations
export const GetOrderRecommendationsParams = z.object({
  orderId: z.string(),
});
export type GetOrderRecommendationsParams = z.infer<
  typeof GetOrderRecommendationsParams
>;
