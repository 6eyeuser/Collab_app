import { Link } from "wouter";
import { Layout } from "@/components/layout";
import { useGetDashboardSummary, useListOrders, useGetActivityFeed } from "@workspace/api-client-react";
import { formatCurrency, formatDateTime } from "@/lib/utils";
import { cn } from "@/lib/utils";

const PLATFORM_COLORS: Record<string, string> = {
  blinkit: "bg-yellow-100 text-yellow-800",
  zomato: "bg-red-100 text-red-800",
  swiggy: "bg-orange-100 text-orange-800",
};

function platformBadge(platform: string) {
  const key = platform.toLowerCase();
  for (const [k, cls] of Object.entries(PLATFORM_COLORS)) {
    if (key.includes(k)) return cls;
  }
  return "bg-accent text-accent-foreground";
}

function OrderCard({ order }: { order: any }) {
  return (
    <Link href={`/orders/${order.id}`}>
      <div className="bg-card border border-card-border rounded-xl p-4 hover:border-primary/40 transition-colors cursor-pointer group">
        <div className="flex items-start justify-between gap-2 mb-3">
          <div className="flex-1 min-w-0">
            <h3 className="font-semibold text-foreground truncate group-hover:text-primary transition-colors">
              {order.title}
            </h3>
            <div className="flex items-center gap-2 mt-1">
              <span className={cn("text-xs px-2 py-0.5 rounded-full font-medium", platformBadge(order.platform))}>
                {order.platform}
              </span>
              <span className="text-xs text-muted-foreground">{order.participantCount} people</span>
            </div>
          </div>
          <span
            className={cn(
              "text-xs px-2 py-1 rounded-full font-medium shrink-0",
              order.status === "active"
                ? "bg-green-100 text-green-700"
                : order.status === "completed"
                ? "bg-blue-100 text-blue-700"
                : "bg-muted text-muted-foreground"
            )}
          >
            {order.status}
          </span>
        </div>

        <div className="space-y-1.5">
          <div className="flex justify-between text-xs text-muted-foreground">
            <span>{formatCurrency(order.currentTotal)} raised</span>
            <span>{formatCurrency(order.minimumOrderValue)} needed</span>
          </div>
          <div className="w-full bg-muted rounded-full h-2 overflow-hidden">
            <div
              className={cn(
                "h-full rounded-full transition-all",
                order.progressPercentage >= 100 ? "bg-green-500" : "bg-primary"
              )}
              style={{ width: `${Math.min(100, order.progressPercentage)}%` }}
            />
          </div>
          <p className="text-xs text-muted-foreground text-right">{order.progressPercentage}% of minimum</p>
        </div>
      </div>
    </Link>
  );
}

export default function DashboardPage() {
  const { data: summary, isLoading: summaryLoading } = useGetDashboardSummary();
  const { data: orders, isLoading: ordersLoading } = useListOrders({ status: "active" });
  const { data: activity } = useGetActivityFeed({ limit: 5 });

  const stats = [
    { label: "Orders created", value: summary?.totalOrdersCreated ?? 0 },
    { label: "Orders joined", value: summary?.totalOrdersJoined ?? 0 },
    { label: "Total contributed", value: formatCurrency(summary?.totalContributed ?? 0) },
    { label: "Saved on delivery", value: formatCurrency(summary?.totalSavedOnDelivery ?? 0) },
  ];

  return (
    <Layout>
      <div className="space-y-8">
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-2xl font-bold text-foreground">Dashboard</h1>
            <p className="text-muted-foreground text-sm mt-1">Your active orders and contribution overview</p>
          </div>
          <Link
            href="/orders/create"
            className="bg-primary text-primary-foreground px-4 py-2 rounded-lg text-sm font-semibold hover:opacity-90 transition-opacity"
          >
            New order
          </Link>
        </div>

        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          {stats.map((stat) => (
            <div key={stat.label} className="bg-card border border-card-border rounded-xl p-4">
              <p className="text-2xl font-bold text-foreground">{summaryLoading ? "..." : stat.value}</p>
              <p className="text-xs text-muted-foreground mt-1">{stat.label}</p>
            </div>
          ))}
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <div className="lg:col-span-2 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="font-semibold text-foreground">Active orders</h2>
              <Link href="#" className="text-sm text-primary hover:underline">
                View all
              </Link>
            </div>

            {ordersLoading ? (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                {[...Array(4)].map((_, i) => (
                  <div key={i} className="bg-card border border-card-border rounded-xl p-4 animate-pulse">
                    <div className="h-4 bg-muted rounded w-3/4 mb-3" />
                    <div className="h-2 bg-muted rounded w-full" />
                  </div>
                ))}
              </div>
            ) : orders && orders.length > 0 ? (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                {orders.map((order: any) => (
                  <OrderCard key={order.id} order={order} />
                ))}
              </div>
            ) : (
              <div className="bg-card border border-dashed border-border rounded-xl p-10 text-center">
                <p className="text-muted-foreground text-sm">No active orders yet</p>
                <Link
                  href="/orders/create"
                  className="mt-3 inline-block text-sm text-primary hover:underline"
                >
                  Create your first group order
                </Link>
              </div>
            )}
          </div>

          <div className="space-y-4">
            <h2 className="font-semibold text-foreground">Recent activity</h2>
            <div className="space-y-2">
              {activity && activity.length > 0 ? (
                activity.map((item: any) => (
                  <div key={item.id} className="bg-card border border-card-border rounded-lg p-3">
                    <p className="text-sm text-foreground">{item.message}</p>
                    <p className="text-xs text-muted-foreground mt-1">{formatDateTime(item.createdAt)}</p>
                  </div>
                ))
              ) : (
                <div className="bg-card border border-dashed border-border rounded-lg p-6 text-center">
                  <p className="text-sm text-muted-foreground">No activity yet</p>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </Layout>
  );
}
