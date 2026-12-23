export const PAYTRACK_PLANS = {
  starter: { label: "Starter", amount: 299, monthlyInvoiceLimit: 10 },
  professional: { label: "Professional", amount: 799, monthlyInvoiceLimit: null },
  agency: { label: "Agency", amount: 1499, monthlyInvoiceLimit: null },
} as const;

export type SubscriptionStatus = "created" | "authenticated" | "pending" | "active" | "past_due" | "paused" | "cancelled" | "expired" | "completed" | "unknown";
export type PaidPlan = keyof typeof PAYTRACK_PLANS;
export const FREE_MONTHLY_INVOICE_LIMIT = 3;

const checkoutBlockingStatuses = new Set<SubscriptionStatus>(["created", "active", "authenticated", "pending", "past_due", "paused"]);
const cancellationAllowedStatuses = new Set<SubscriptionStatus>(["active", "authenticated", "pending", "past_due", "paused"]);

export function isSubscriptionBlockingCheckout(status: string | null | undefined): boolean {
  return checkoutBlockingStatuses.has((status || "unknown") as SubscriptionStatus);
}

export function canCancelSubscription(status: string | null | undefined, cancelAtCycleEnd = false): boolean {
  return !cancelAtCycleEnd && cancellationAllowedStatuses.has((status || "unknown") as SubscriptionStatus);
}

export function hasPaidEntitlement(status: string | null | undefined): boolean {
  return status === "active";
}

export function getMonthlyInvoiceLimit(
  plan: string | null | undefined,
  status: string | null | undefined,
  cancelAtCycleEnd = false,
  currentEnd: number | null | undefined = null,
  nowSeconds = Math.floor(Date.now() / 1000),
): number | null {
  const entitlementStillValid = hasPaidEntitlement(status) &&
    (!cancelAtCycleEnd || (currentEnd !== null && currentEnd !== undefined && currentEnd > nowSeconds));
  if (!entitlementStillValid) return FREE_MONTHLY_INVOICE_LIMIT;
  if (plan === "starter") return PAYTRACK_PLANS.starter.monthlyInvoiceLimit;
  if (plan === "professional" || plan === "agency") return null;
  return FREE_MONTHLY_INVOICE_LIMIT;
}

export function isWithinMonthlyInvoiceLimit(currentCount: number, limit: number | null): boolean {
  return limit === null || currentCount < limit;
}

const razorpayStatusMap: Record<string, string> = {
  created: "created",
  authenticated: "authenticated",
  active: "active",
  pending: "pending",
  halted: "past_due",
  paused: "paused",
  cancelled: "cancelled",
  completed: "expired",
  expired: "expired",
};

export function mapRazorpaySubscriptionStatus(status: string | null | undefined): string {
  return status ? razorpayStatusMap[status] || "unknown" : "unknown";
}

export function canResumeRazorpayCheckout(status: string | null | undefined): boolean {
  return status === "created" || status === "authenticated" || status === "pending";
}
