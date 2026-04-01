import { useState } from "react";
import { useLocation } from "wouter";
import { useForm } from "react-hook-form";
import { Layout } from "@/components/layout";
import { useCreateOrder } from "@workspace/api-client-react";
import { queryClient } from "@/lib/queryClient";
import { getListOrdersQueryKey } from "@workspace/api-client-react";

const PLATFORMS = ["Blinkit", "Zomato", "Swiggy", "Amazon Fresh", "BigBasket", "Dunzo", "Other"];

type FormData = {
  title: string;
  platform: string;
  customPlatform: string;
  description: string;
  minimumOrderValue: string;
  expiresAt: string;
};

export default function CreateOrderPage() {
  const [, navigate] = useLocation();
  const createOrder = useCreateOrder();
  const [error, setError] = useState("");

  const {
    register,
    handleSubmit,
    watch,
    formState: { errors, isSubmitting },
  } = useForm<FormData>({
    defaultValues: { platform: "Blinkit" },
  });

  const selectedPlatform = watch("platform");

  const onSubmit = async (data: FormData) => {
    setError("");
    try {
      const platform = data.platform === "Other" ? data.customPlatform : data.platform;
      const amountPaise = Math.round(parseFloat(data.minimumOrderValue) * 100);
      const result = await createOrder.mutateAsync({
        data: {
          title: data.title,
          platform,
          description: data.description || undefined,
          minimumOrderValue: amountPaise,
          expiresAt: data.expiresAt ? new Date(data.expiresAt).toISOString() : undefined,
        },
      });
      queryClient.invalidateQueries({ queryKey: getListOrdersQueryKey() });
      navigate(`/orders/${result.id}`);
    } catch (err: any) {
      setError(err?.message ?? "Failed to create order");
    }
  };

  return (
    <Layout>
      <div className="max-w-xl mx-auto space-y-6">
        <div>
          <h1 className="text-2xl font-bold text-foreground">Create a group order</h1>
          <p className="text-muted-foreground text-sm mt-1">Set up a shareable order link for your group</p>
        </div>

        <form onSubmit={handleSubmit(onSubmit)} className="space-y-5 bg-card border border-card-border rounded-xl p-6">
          {error && (
            <div className="bg-destructive/10 text-destructive text-sm px-3 py-2 rounded-lg border border-destructive/20">
              {error}
            </div>
          )}

          <div className="space-y-1.5">
            <label className="text-sm font-medium text-foreground">Order title</label>
            <input
              {...register("title", { required: "Title is required", minLength: { value: 3, message: "At least 3 characters" } })}
              className="w-full border border-input rounded-lg px-3 py-2.5 text-sm bg-background text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-ring"
              placeholder="e.g., Sunday groceries run"
            />
            {errors.title && <p className="text-xs text-destructive">{errors.title.message}</p>}
          </div>

          <div className="space-y-1.5">
            <label className="text-sm font-medium text-foreground">Platform</label>
            <div className="flex flex-wrap gap-2">
              {PLATFORMS.map((p) => (
                <label key={p} className="cursor-pointer">
                  <input type="radio" value={p} {...register("platform")} className="sr-only" />
                  <span
                    className={`inline-block px-3 py-1.5 rounded-lg border text-sm font-medium transition-colors ${
                      selectedPlatform === p
                        ? "bg-primary text-primary-foreground border-primary"
                        : "border-border text-muted-foreground hover:border-primary/40 hover:text-foreground"
                    }`}
                  >
                    {p}
                  </span>
                </label>
              ))}
            </div>
            {selectedPlatform === "Other" && (
              <input
                {...register("customPlatform", { required: "Platform name required" })}
                className="w-full border border-input rounded-lg px-3 py-2.5 text-sm bg-background text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-ring mt-2"
                placeholder="Platform name"
              />
            )}
          </div>

          <div className="space-y-1.5">
            <label className="text-sm font-medium text-foreground">
              Minimum order value <span className="text-muted-foreground font-normal">(Rs.)</span>
            </label>
            <input
              type="number"
              step="0.01"
              min="1"
              {...register("minimumOrderValue", {
                required: "Required",
                min: { value: 1, message: "Must be at least Rs.1" },
              })}
              className="w-full border border-input rounded-lg px-3 py-2.5 text-sm bg-background text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-ring"
              placeholder="199"
            />
            <p className="text-xs text-muted-foreground">Amount needed to avoid delivery charges</p>
            {errors.minimumOrderValue && <p className="text-xs text-destructive">{errors.minimumOrderValue.message}</p>}
          </div>

          <div className="space-y-1.5">
            <label className="text-sm font-medium text-foreground">Description <span className="text-muted-foreground font-normal">(optional)</span></label>
            <textarea
              {...register("description", { maxLength: 500 })}
              className="w-full border border-input rounded-lg px-3 py-2.5 text-sm bg-background text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-ring resize-none"
              rows={2}
              placeholder="What's this order for?"
            />
          </div>

          <div className="space-y-1.5">
            <label className="text-sm font-medium text-foreground">Expires at <span className="text-muted-foreground font-normal">(optional)</span></label>
            <input
              type="datetime-local"
              {...register("expiresAt")}
              className="w-full border border-input rounded-lg px-3 py-2.5 text-sm bg-background text-foreground focus:outline-none focus:ring-2 focus:ring-ring"
            />
          </div>

          <button
            type="submit"
            disabled={isSubmitting || createOrder.isPending}
            className="w-full bg-primary text-primary-foreground py-2.5 rounded-lg text-sm font-semibold hover:opacity-90 transition-opacity disabled:opacity-60 disabled:cursor-not-allowed"
          >
            {isSubmitting || createOrder.isPending ? "Creating..." : "Create order and get link"}
          </button>
        </form>
      </div>
    </Layout>
  );
}
