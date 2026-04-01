import { Layout } from "@/components/layout";
import { useGetContributionHistory } from "@workspace/api-client-react";
import { formatCurrency, formatDate } from "@/lib/utils";
import { cn } from "@/lib/utils";
import { Link } from "wouter";

export default function HistoryPage() {
  const { data, isLoading } = useGetContributionHistory();

  return (
    <Layout>
      <div className="space-y-6">
        <div>
          <h1 className="text-2xl font-bold text-foreground">Contribution history</h1>
          <p className="text-muted-foreground text-sm mt-1">All your contributions across group orders</p>
        </div>

        {!isLoading && data && (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="bg-card border border-card-border rounded-xl p-5">
              <p className="text-sm text-muted-foreground mb-1">Total paid</p>
              <p className="text-3xl font-bold text-foreground">{formatCurrency(data.totalPaid)}</p>
            </div>
            <div className="bg-card border border-card-border rounded-xl p-5">
              <p className="text-sm text-muted-foreground mb-1">Pending payment</p>
              <p className="text-3xl font-bold text-foreground">{formatCurrency(data.totalPending)}</p>
            </div>
          </div>
        )}

        <div className="space-y-3">
          <h2 className="font-semibold text-foreground">All contributions</h2>

          {isLoading ? (
            <div className="space-y-3">
              {[...Array(5)].map((_, i) => (
                <div key={i} className="bg-card border border-card-border rounded-xl p-4 animate-pulse">
                  <div className="h-4 bg-muted rounded w-1/2 mb-2" />
                  <div className="h-3 bg-muted rounded w-1/4" />
                </div>
              ))}
            </div>
          ) : data?.contributions && data.contributions.length > 0 ? (
            <div className="space-y-3">
              {data.contributions.map((contribution: any) => (
                <div
                  key={contribution.id}
                  className="bg-card border border-card-border rounded-xl p-4 flex items-center justify-between gap-4"
                >
                  <div className="flex-1 min-w-0">
                    <Link
                      href={`/orders/${contribution.orderId}`}
                      className="font-medium text-foreground hover:text-primary transition-colors truncate block"
                    >
                      {contribution.orderTitle}
                    </Link>
                    <div className="flex items-center gap-2 mt-1">
                      <span className="text-xs text-muted-foreground">{contribution.orderPlatform}</span>
                      <span className="text-muted-foreground">·</span>
                      <span className="text-xs text-muted-foreground">{formatDate(contribution.createdAt)}</span>
                    </div>
                    {contribution.note && (
                      <p className="text-xs text-muted-foreground mt-1 italic">{contribution.note}</p>
                    )}
                  </div>
                  <div className="text-right shrink-0">
                    <p className="font-semibold text-foreground">{formatCurrency(contribution.amount)}</p>
                    <span
                      className={cn(
                        "text-xs px-2 py-0.5 rounded-full font-medium",
                        contribution.isPaid
                          ? "bg-green-100 text-green-700"
                          : "bg-yellow-100 text-yellow-700"
                      )}
                    >
                      {contribution.isPaid ? "Paid" : "Pending"}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <div className="bg-card border border-dashed border-border rounded-xl p-10 text-center">
              <p className="text-muted-foreground text-sm">No contributions yet</p>
              <Link href="/dashboard" className="mt-2 inline-block text-sm text-primary hover:underline">
                Go to dashboard
              </Link>
            </div>
          )}
        </div>
      </div>
    </Layout>
  );
}
