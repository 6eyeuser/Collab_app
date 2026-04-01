import { useState, useEffect, useCallback } from "react";
import { useParams, useLocation } from "wouter";
import { io, type Socket } from "socket.io-client";
import { Layout } from "@/components/layout";
import {
  useGetOrder,
  useListContributions,
  useAddContribution,
  useRemoveContribution,
  useCreatePaymentOrder,
  useVerifyPayment,
  useGetOrderRecommendations,
  useUpdateOrder,
  getGetOrderQueryKey,
  getListContributionsQueryKey,
  getGetDashboardSummaryQueryKey,
} from "@workspace/api-client-react";
import { queryClient } from "@/lib/queryClient";
import { formatCurrency, formatDateTime } from "@/lib/utils";
import { cn } from "@/lib/utils";
import { useUser } from "@clerk/react";

declare global {
  interface Window {
    Razorpay: any;
  }
}

function loadRazorpayScript(): Promise<boolean> {
  return new Promise((resolve) => {
    if (window.Razorpay) { resolve(true); return; }
    const script = document.createElement("script");
    script.src = "https://checkout.razorpay.com/v1/checkout.js";
    script.onload = () => resolve(true);
    script.onerror = () => resolve(false);
    document.body.appendChild(script);
  });
}

function ProgressBar({ current, minimum }: { current: number; minimum: number }) {
  const pct = Math.min(100, Math.round((current / minimum) * 100));
  const reached = pct >= 100;

  return (
    <div className="space-y-2">
      <div className="flex justify-between text-sm">
        <span className="text-muted-foreground">
          {formatCurrency(current)} raised
        </span>
        <span className="font-semibold text-foreground">
          {reached ? "Minimum reached!" : `${formatCurrency(minimum - current)} to go`}
        </span>
      </div>
      <div className="w-full bg-muted rounded-full h-3 overflow-hidden">
        <div
          className={cn(
            "h-full rounded-full transition-all duration-500",
            reached ? "bg-green-500" : "bg-primary"
          )}
          style={{ width: `${pct}%` }}
        />
      </div>
      <div className="flex justify-between text-xs text-muted-foreground">
        <span>{pct}% of {formatCurrency(minimum)}</span>
        <span>{reached ? "Ready to order!" : "Keep going"}</span>
      </div>
    </div>
  );
}

export default function OrderDetailPage() {
  const { orderId } = useParams<{ orderId: string }>();
  const { user } = useUser();
  const [, navigate] = useLocation();
  const [copied, setCopied] = useState(false);
  const [showAddForm, setShowAddForm] = useState(false);
  const [amount, setAmount] = useState("");
  const [note, setNote] = useState("");
  const [addError, setAddError] = useState("");
  const [payingId, setPayingId] = useState<string | null>(null);

  const { data: order, isLoading: orderLoading } = useGetOrder(orderId!, {
    query: { enabled: !!orderId, queryKey: getGetOrderQueryKey(orderId!) },
  });

  const { data: contributions, isLoading: contribLoading } = useListContributions(orderId!, {
    query: { enabled: !!orderId, queryKey: getListContributionsQueryKey(orderId!) },
  });

  const { data: recommendations } = useGetOrderRecommendations(orderId!);
  const addContribution = useAddContribution();
  const removeContribution = useRemoveContribution();
  const createPaymentOrder = useCreatePaymentOrder();
  const verifyPayment = useVerifyPayment();
  const updateOrder = useUpdateOrder();

  const refetchOrder = useCallback(() => {
    queryClient.invalidateQueries({ queryKey: getGetOrderQueryKey(orderId!) });
    queryClient.invalidateQueries({ queryKey: getListContributionsQueryKey(orderId!) });
    queryClient.invalidateQueries({ queryKey: getGetDashboardSummaryQueryKey() });
  }, [orderId]);

  useEffect(() => {
    if (!orderId) return;
    const socket: Socket = io("", {
      path: "/ws/socket.io",
      transports: ["websocket", "polling"],
    });

    socket.on("connect", () => {
      socket.emit("join:order", orderId);
    });

    socket.on("contribution:added", () => refetchOrder());
    socket.on("contribution:removed", () => refetchOrder());
    socket.on("contribution:paid", () => refetchOrder());
    socket.on("order:updated", () => refetchOrder());

    return () => {
      socket.emit("leave:order", orderId);
      socket.disconnect();
    };
  }, [orderId, refetchOrder]);

  function copyShareLink() {
    const link = `${window.location.origin}/orders/join/${order?.shareCode}`;
    navigator.clipboard.writeText(link).then(() => {
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    });
  }

  async function handleAddContribution(e: React.FormEvent) {
    e.preventDefault();
    setAddError("");
    const paise = Math.round(parseFloat(amount) * 100);
    if (!paise || paise < 1) {
      setAddError("Enter a valid amount");
      return;
    }
    try {
      await addContribution.mutateAsync({
        orderId: orderId!,
        data: { amount: paise, note: note || undefined },
      });
      setAmount("");
      setNote("");
      setShowAddForm(false);
      refetchOrder();
    } catch (err: any) {
      setAddError(err?.message ?? "Failed to add contribution");
    }
  }

  async function handlePayment(contribution: any) {
    setPayingId(contribution.id);
    try {
      const loaded = await loadRazorpayScript();
      const rzpOrder = await createPaymentOrder.mutateAsync({
        data: { orderId: orderId!, contributionId: contribution.id },
      });

      if (!loaded || !window.Razorpay) {
        await verifyPayment.mutateAsync({
          data: {
            razorpayOrderId: rzpOrder.razorpayOrderId,
            razorpayPaymentId: `pay_demo_${Date.now()}`,
            razorpaySignature: "demo",
            contributionId: contribution.id,
            orderId: orderId!,
          },
        });
        refetchOrder();
        return;
      }

      const options = {
        key: rzpOrder.keyId,
        amount: rzpOrder.amount,
        currency: rzpOrder.currency,
        name: "CollabBuy",
        description: `Contribution for ${order?.title}`,
        order_id: rzpOrder.razorpayOrderId,
        prefill: {
          name: rzpOrder.userName,
          email: rzpOrder.userEmail,
        },
        handler: async (response: any) => {
          await verifyPayment.mutateAsync({
            data: {
              razorpayOrderId: response.razorpay_order_id,
              razorpayPaymentId: response.razorpay_payment_id,
              razorpaySignature: response.razorpay_signature,
              contributionId: contribution.id,
              orderId: orderId!,
            },
          });
          refetchOrder();
        },
        theme: { color: "#7c3aed" },
      };

      const rzp = new window.Razorpay(options);
      rzp.open();
    } catch (err: any) {
      console.error("Payment error", err);
    } finally {
      setPayingId(null);
    }
  }

  async function handleCompleteOrder() {
    if (!order) return;
    await updateOrder.mutateAsync({
      orderId: orderId!,
      data: { status: "completed" },
    });
    refetchOrder();
  }

  if (orderLoading) {
    return (
      <Layout>
        <div className="space-y-4 animate-pulse">
          <div className="h-8 bg-muted rounded w-1/3" />
          <div className="h-4 bg-muted rounded w-1/4" />
          <div className="h-32 bg-card border border-card-border rounded-xl" />
        </div>
      </Layout>
    );
  }

  if (!order) {
    return (
      <Layout>
        <div className="text-center py-20">
          <p className="text-muted-foreground">Order not found</p>
          <button onClick={() => navigate("/dashboard")} className="mt-4 text-primary hover:underline text-sm">
            Back to dashboard
          </button>
        </div>
      </Layout>
    );
  }

  const myContributions = contributions?.filter((c: any) => c.userId === user?.id) ?? [];
  const isCreator = order.creatorId === user?.id;

  return (
    <Layout>
      <div className="space-y-6 max-w-4xl">
        <div className="flex items-start justify-between gap-4 flex-wrap">
          <div>
            <div className="flex items-center gap-2 mb-1">
              <h1 className="text-2xl font-bold text-foreground">{order.title}</h1>
              <span
                className={cn(
                  "text-xs px-2 py-1 rounded-full font-medium",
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
            <p className="text-sm text-muted-foreground">
              {order.platform} · {order.participantCount} participants · created by {order.creatorName}
            </p>
            {order.description && <p className="text-sm text-foreground mt-2">{order.description}</p>}
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={copyShareLink}
              className={cn(
                "px-4 py-2 rounded-lg text-sm font-medium border transition-colors",
                copied
                  ? "border-green-500 text-green-700 bg-green-50"
                  : "border-border text-foreground hover:bg-muted"
              )}
            >
              {copied ? "Link copied!" : "Share link"}
            </button>
            {isCreator && order.status === "active" && order.progressPercentage >= 100 && (
              <button
                onClick={handleCompleteOrder}
                disabled={updateOrder.isPending}
                className="px-4 py-2 rounded-lg text-sm font-semibold bg-green-600 text-white hover:bg-green-700 transition-colors disabled:opacity-60"
              >
                Complete order
              </button>
            )}
          </div>
        </div>

        <div className="bg-card border border-card-border rounded-xl p-5">
          <ProgressBar current={order.currentTotal} minimum={order.minimumOrderValue} />
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <div className="lg:col-span-2 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="font-semibold text-foreground">Contributions</h2>
              {order.status === "active" && (
                <button
                  onClick={() => setShowAddForm(!showAddForm)}
                  className="text-sm bg-primary text-primary-foreground px-3 py-1.5 rounded-lg font-medium hover:opacity-90 transition-opacity"
                >
                  {showAddForm ? "Cancel" : "Add contribution"}
                </button>
              )}
            </div>

            {showAddForm && (
              <form onSubmit={handleAddContribution} className="bg-card border border-card-border rounded-xl p-4 space-y-3">
                {addError && (
                  <p className="text-xs text-destructive">{addError}</p>
                )}
                <div className="flex gap-3">
                  <div className="flex-1">
                    <label className="text-xs font-medium text-muted-foreground block mb-1">Amount (Rs.)</label>
                    <input
                      type="number"
                      step="0.01"
                      min="1"
                      value={amount}
                      onChange={(e) => setAmount(e.target.value)}
                      required
                      className="w-full border border-input rounded-lg px-3 py-2 text-sm bg-background text-foreground focus:outline-none focus:ring-2 focus:ring-ring"
                      placeholder="99"
                    />
                  </div>
                  <div className="flex-1">
                    <label className="text-xs font-medium text-muted-foreground block mb-1">Note (optional)</label>
                    <input
                      value={note}
                      onChange={(e) => setNote(e.target.value)}
                      className="w-full border border-input rounded-lg px-3 py-2 text-sm bg-background text-foreground focus:outline-none focus:ring-2 focus:ring-ring"
                      placeholder="Milk, eggs, bread..."
                    />
                  </div>
                </div>
                <button
                  type="submit"
                  disabled={addContribution.isPending}
                  className="w-full bg-primary text-primary-foreground py-2 rounded-lg text-sm font-semibold hover:opacity-90 transition-opacity disabled:opacity-60"
                >
                  {addContribution.isPending ? "Adding..." : "Add contribution"}
                </button>
              </form>
            )}

            {contribLoading ? (
              <div className="space-y-2">
                {[...Array(3)].map((_, i) => (
                  <div key={i} className="bg-card border border-card-border rounded-xl p-3 animate-pulse h-16" />
                ))}
              </div>
            ) : contributions && contributions.length > 0 ? (
              <div className="space-y-2">
                {contributions.map((c: any) => (
                  <div key={c.id} className="bg-card border border-card-border rounded-xl p-3 flex items-center justify-between gap-3">
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="w-8 h-8 rounded-full bg-primary/10 text-primary font-bold text-sm flex items-center justify-center shrink-0">
                        {c.userName[0]?.toUpperCase() ?? "?"}
                      </div>
                      <div className="min-w-0">
                        <p className="text-sm font-medium text-foreground truncate">{c.userName}</p>
                        {c.note && <p className="text-xs text-muted-foreground truncate">{c.note}</p>}
                        <p className="text-xs text-muted-foreground">{formatDateTime(c.createdAt)}</p>
                      </div>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <div className="text-right">
                        <p className="font-semibold text-foreground text-sm">{formatCurrency(c.amount)}</p>
                        <span
                          className={cn(
                            "text-xs px-1.5 py-0.5 rounded-full font-medium",
                            c.isPaid ? "bg-green-100 text-green-700" : "bg-yellow-100 text-yellow-700"
                          )}
                        >
                          {c.isPaid ? "Paid" : "Unpaid"}
                        </span>
                      </div>
                      {!c.isPaid && c.userId === user?.id && order.status === "active" && (
                        <button
                          onClick={() => handlePayment(c)}
                          disabled={payingId === c.id}
                          className="text-xs bg-primary text-primary-foreground px-2.5 py-1 rounded-lg font-medium hover:opacity-90 transition-opacity disabled:opacity-60"
                        >
                          {payingId === c.id ? "..." : "Pay"}
                        </button>
                      )}
                      {c.userId === user?.id && !c.isPaid && (
                        <button
                          onClick={() =>
                            removeContribution.mutateAsync({ orderId: orderId!, contributionId: c.id }).then(refetchOrder)
                          }
                          className="text-xs text-muted-foreground hover:text-destructive transition-colors"
                        >
                          Remove
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <div className="bg-card border border-dashed border-border rounded-xl p-8 text-center">
                <p className="text-muted-foreground text-sm">No contributions yet</p>
                <p className="text-xs text-muted-foreground mt-1">Be the first to contribute!</p>
              </div>
            )}
          </div>

          <div className="space-y-4">
            <h2 className="font-semibold text-foreground">Suggestions</h2>
            {recommendations && recommendations.length > 0 ? (
              <div className="space-y-2">
                {recommendations.map((rec: any) => (
                  <div key={rec.id} className="bg-card border border-card-border rounded-xl p-3">
                    <div className="flex items-start justify-between gap-2 mb-1">
                      <p className="text-sm font-medium text-foreground">{rec.name}</p>
                      <p className="text-sm font-semibold text-foreground shrink-0">{formatCurrency(rec.estimatedPrice)}</p>
                    </div>
                    <p className="text-xs text-muted-foreground">{rec.category}</p>
                    <p className="text-xs text-accent-foreground mt-1">{rec.reason}</p>
                  </div>
                ))}
              </div>
            ) : (
              <div className="bg-card border border-dashed border-border rounded-xl p-6 text-center">
                <p className="text-sm text-muted-foreground">Loading suggestions...</p>
              </div>
            )}

            {myContributions.length > 0 && (
              <div className="bg-accent/30 border border-accent-border rounded-xl p-4">
                <p className="text-sm font-medium text-foreground mb-1">Your total</p>
                <p className="text-2xl font-bold text-primary">
                  {formatCurrency(myContributions.reduce((s: number, c: any) => s + c.amount, 0))}
                </p>
                <p className="text-xs text-muted-foreground mt-1">
                  {myContributions.filter((c: any) => c.isPaid).length}/{myContributions.length} contributions paid
                </p>
              </div>
            )}
          </div>
        </div>
      </div>
    </Layout>
  );
}
