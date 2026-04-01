import { useEffect, useState } from "react";
import { useLocation, useParams } from "wouter";
import { useJoinOrder } from "@workspace/api-client-react";

export default function JoinOrderPage() {
  const { shareCode } = useParams<{ shareCode: string }>();
  const [, navigate] = useLocation();
  const joinOrder = useJoinOrder();
  const [error, setError] = useState("");
  const [joining, setJoining] = useState(true);

  useEffect(() => {
    if (!shareCode) return;
    joinOrder
      .mutateAsync({ shareCode })
      .then((order: any) => {
        navigate(`/orders/${order.id}`);
      })
      .catch((err: any) => {
        setError(err?.message ?? "Could not join order");
        setJoining(false);
      });
  }, [shareCode]);

  if (joining && !error) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-background">
        <div className="text-center space-y-3">
          <div className="w-12 h-12 border-2 border-primary border-t-transparent rounded-full animate-spin mx-auto" />
          <p className="text-foreground font-medium">Joining order...</p>
          <p className="text-sm text-muted-foreground">Hold on, fetching the order details</p>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen flex items-center justify-center bg-background px-4">
      <div className="text-center space-y-4 max-w-sm">
        <div className="w-16 h-16 bg-destructive/10 rounded-full flex items-center justify-center mx-auto">
          <span className="text-destructive text-2xl font-bold">!</span>
        </div>
        <h2 className="text-xl font-bold text-foreground">Could not join order</h2>
        <p className="text-muted-foreground text-sm">{error}</p>
        <button
          onClick={() => navigate("/dashboard")}
          className="bg-primary text-primary-foreground px-6 py-2.5 rounded-lg text-sm font-semibold hover:opacity-90 transition-opacity"
        >
          Go to dashboard
        </button>
      </div>
    </div>
  );
}
