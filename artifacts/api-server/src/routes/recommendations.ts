import { Router } from "express";
import { db, ordersTable, contributionsTable } from "@workspace/db";
import { eq, sql } from "drizzle-orm";
import { requireAuth, type AuthRequest } from "../middlewares/auth";
import { GetOrderRecommendationsParams } from "@workspace/api-zod";

const router = Router();

const PLATFORM_ITEMS: Record<string, Array<{ name: string; category: string; estimatedPrice: number }>> = {
  blinkit: [
    { name: "Amul Milk (1L)", category: "Dairy", estimatedPrice: 7200 },
    { name: "Lay's Classic Salted (26g)", category: "Snacks", estimatedPrice: 2000 },
    { name: "Maggi Noodles (Pack of 4)", category: "Instant Food", estimatedPrice: 7200 },
    { name: "Britannia Good Day Cookies", category: "Biscuits", estimatedPrice: 3500 },
    { name: "Real Juice Orange (1L)", category: "Beverages", estimatedPrice: 12500 },
    { name: "Surf Excel Easy Wash (1kg)", category: "Household", estimatedPrice: 25000 },
    { name: "Colgate Strong Teeth Toothpaste", category: "Personal Care", estimatedPrice: 9900 },
    { name: "Bread (White)", category: "Bakery", estimatedPrice: 4500 },
  ],
  zomato: [
    { name: "Butter Chicken (Half)", category: "Main Course", estimatedPrice: 28000 },
    { name: "Garlic Naan (2 pcs)", category: "Bread", estimatedPrice: 7000 },
    { name: "Veg Biryani", category: "Rice", estimatedPrice: 18000 },
    { name: "Raita (200ml)", category: "Sides", estimatedPrice: 5500 },
    { name: "Mango Lassi", category: "Beverages", estimatedPrice: 9900 },
    { name: "Masala Papad (3 pcs)", category: "Starters", estimatedPrice: 4500 },
  ],
  swiggy: [
    { name: "Chicken Wrap", category: "Fast Food", estimatedPrice: 18000 },
    { name: "French Fries (Regular)", category: "Sides", estimatedPrice: 8900 },
    { name: "Cold Coffee", category: "Beverages", estimatedPrice: 12000 },
    { name: "Veggie Pizza (7 inch)", category: "Pizza", estimatedPrice: 24900 },
    { name: "Masala Dosa", category: "South Indian", estimatedPrice: 14000 },
    { name: "Samosa (2 pcs)", category: "Snacks", estimatedPrice: 5000 },
  ],
};

function getItemsForPlatform(platform: string) {
  const normalized = platform.toLowerCase();
  for (const [key, items] of Object.entries(PLATFORM_ITEMS)) {
    if (normalized.includes(key)) return items;
  }
  return PLATFORM_ITEMS.blinkit;
}

router.get("/:orderId", requireAuth, async (req: AuthRequest, res) => {
  const { orderId } = GetOrderRecommendationsParams.parse(req.params);

  const orders = await db.select().from(ordersTable).where(eq(ordersTable.id, orderId)).limit(1);
  if (orders.length === 0) {
    res.status(404).json({ error: "Order not found" });
    return;
  }

  const order = orders[0];
  const totalResult = await db
    .select({ total: sql<number>`coalesce(sum(amount), 0)::int` })
    .from(contributionsTable)
    .where(eq(contributionsTable.orderId, orderId));

  const currentTotal = totalResult[0]?.total ?? 0;
  const remaining = order.minimumOrderValue - currentTotal;

  const platformItems = getItemsForPlatform(order.platform);

  const recommendations = platformItems.map((item, idx) => {
    const helpsReachMin = item.estimatedPrice <= remaining && remaining > 0;
    const popularityScore = Math.max(30, 90 - idx * 8);
    let reason = helpsReachMin
      ? `Adding this would bring you Rs.${((remaining - item.estimatedPrice) / 100).toFixed(0)} closer to the minimum`
      : `Popular choice on ${order.platform}`;
    if (currentTotal >= order.minimumOrderValue) {
      reason = `Frequently ordered together by groups on ${order.platform}`;
    }

    return {
      id: `rec_${orderId}_${idx}`,
      name: item.name,
      category: item.category,
      estimatedPrice: item.estimatedPrice,
      reason,
      popularityScore,
    };
  });

  recommendations.sort((a, b) => {
    const aHelps = a.estimatedPrice <= remaining && remaining > 0;
    const bHelps = b.estimatedPrice <= remaining && remaining > 0;
    if (aHelps && !bHelps) return -1;
    if (!aHelps && bHelps) return 1;
    return b.popularityScore - a.popularityScore;
  });

  res.json(recommendations.slice(0, 5));
});

export default router;
