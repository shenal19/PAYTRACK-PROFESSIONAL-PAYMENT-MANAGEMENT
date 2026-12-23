export const PAYTRACK_PLANS = {
  starter: { label: "Starter", amount: 299, monthlyInvoiceLimit: 10 },
  professional: { label: "Professional", amount: 799, monthlyInvoiceLimit: null },
  agency: { label: "Agency", amount: 1299, monthlyInvoiceLimit: null },
} as const;

export type SubscriptionStatus = "created" | "authenticated" | "pending" | "active" | "past_due" | "paused" | "cancelled" | "expired" | "completed" | "unknown";

const checkoutBlockingStatuses = new Set<SubscriptionStatus>(["created", "active", "authenticated", "pending", "past_due", "paused"]);
const cancellationAllowedStatuses = new Set<SubscriptionStatus>(["active", "authenticated", "pending", "past_due", "paused"]);

export function isSubscriptionBlockingCheckout(status: string | null | undefined): boolean {
  return checkoutBlockingStatuses.has((status || "unknown") as SubscriptionStatus);
}

export function canCancelSubscription(status: string | null | undefined, cancelAtCycleEnd = false): boolean {
  return !cancelAtCycleEnd && cancellationAllowedStatuses.has((status || "unknown") as SubscriptionStatus);
}

export function hasPaidEntitlement(status: string | null | undefined): boolean {
  return status === "active" || status === "authenticated";
}
