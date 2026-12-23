import test from 'node:test';
import assert from 'node:assert/strict';
import {
  isSubscriptionBlockingCheckout, canCancelSubscription, hasPaidEntitlement,
  PAYTRACK_PLANS, getMonthlyInvoiceLimit, isWithinMonthlyInvoiceLimit,
  FREE_MONTHLY_INVOICE_LIMIT, mapRazorpaySubscriptionStatus, canResumeRazorpayCheckout,
} from '../src/lib/billing.ts';

test('active and pending subscriptions block duplicate checkout', () => {
  for (const status of ['created', 'active', 'authenticated', 'pending', 'past_due', 'paused']) {
    assert.equal(isSubscriptionBlockingCheckout(status), true);
  }
  assert.equal(isSubscriptionBlockingCheckout('cancelled'), false);
  assert.equal(isSubscriptionBlockingCheckout(undefined), false);
});

test('cancellation is allowed only for eligible non-cancelled subscriptions', () => {
  assert.equal(canCancelSubscription('active'), true);
  assert.equal(canCancelSubscription('pending'), true);
  assert.equal(canCancelSubscription('cancelled'), false);
  assert.equal(canCancelSubscription('active', true), false);
});

test('paid entitlements require an active subscription', () => {
  assert.equal(hasPaidEntitlement('active'), true);
  assert.equal(hasPaidEntitlement('authenticated'), false);
  assert.equal(hasPaidEntitlement('created'), false);
  assert.equal(hasPaidEntitlement('past_due'), false);
});

test('plan catalogue remains INR monthly pricing', () => {
  assert.deepEqual(
    Object.fromEntries(Object.entries(PAYTRACK_PLANS).map(([key, value]) => [key, value.amount])),
    { starter: 299, professional: 799, agency: 1499 }
  );
});

test('free workspace is limited to three invoices per UTC month', () => {
  assert.equal(FREE_MONTHLY_INVOICE_LIMIT, 3);
  assert.equal(getMonthlyInvoiceLimit(undefined, undefined), 3);
  assert.equal(isWithinMonthlyInvoiceLimit(2, 3), true);
  assert.equal(isWithinMonthlyInvoiceLimit(3, 3), false);
});

test('paid plan quotas follow the selected active subscription', () => {
  assert.equal(getMonthlyInvoiceLimit('starter', 'active'), 10);
  assert.equal(getMonthlyInvoiceLimit('professional', 'active'), null);
  assert.equal(getMonthlyInvoiceLimit('agency', 'active'), null);
  assert.equal(getMonthlyInvoiceLimit('professional', 'pending'), 3);
});

test('period-end cancellation retains paid quota only until currentEnd', () => {
  const now = 2_000_000_000;
  assert.equal(getMonthlyInvoiceLimit('professional', 'active', true, now + 100, now), null);
  assert.equal(getMonthlyInvoiceLimit('professional', 'active', true, now - 100, now), 3);
  assert.equal(getMonthlyInvoiceLimit('professional', 'active', true, null, now), 3);
  assert.equal(getMonthlyInvoiceLimit('professional', 'cancelled', false, null, now), 3);
});

test('unknown plan/status cannot grant unlimited invoice creation', () => {
  assert.equal(getMonthlyInvoiceLimit('enterprise', 'active'), 3);
  assert.equal(getMonthlyInvoiceLimit('professional', 'created'), 3);
});

test('maps Razorpay subscription lifecycle statuses safely', () => {
  assert.equal(mapRazorpaySubscriptionStatus('created'), 'created');
  assert.equal(mapRazorpaySubscriptionStatus('authenticated'), 'authenticated');
  assert.equal(mapRazorpaySubscriptionStatus('active'), 'active');
  assert.equal(mapRazorpaySubscriptionStatus('halted'), 'past_due');
  assert.equal(mapRazorpaySubscriptionStatus('cancelled'), 'cancelled');
  assert.equal(mapRazorpaySubscriptionStatus('completed'), 'expired');
  assert.equal(mapRazorpaySubscriptionStatus('unexpected'), 'unknown');
});

test('allows retrying the same recoverable Razorpay checkout without creating duplicates', () => {
  assert.equal(canResumeRazorpayCheckout('created'), true);
  assert.equal(canResumeRazorpayCheckout('authenticated'), true);
  assert.equal(canResumeRazorpayCheckout('pending'), true);
  assert.equal(canResumeRazorpayCheckout('active'), false);
  assert.equal(canResumeRazorpayCheckout('cancelled'), false);
  assert.equal(canResumeRazorpayCheckout('halted'), false);
});
