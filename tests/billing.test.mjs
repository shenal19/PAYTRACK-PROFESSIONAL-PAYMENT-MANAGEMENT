import test from 'node:test';
import assert from 'node:assert/strict';
import { isSubscriptionBlockingCheckout, canCancelSubscription, hasPaidEntitlement, PAYTRACK_PLANS } from '../src/lib/billing.ts';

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

test('paid entitlements require an authenticated or active subscription', () => {
  assert.equal(hasPaidEntitlement('active'), true);
  assert.equal(hasPaidEntitlement('authenticated'), true);
  assert.equal(hasPaidEntitlement('created'), false);
  assert.equal(hasPaidEntitlement('past_due'), false);
});

test('plan catalogue remains INR monthly pricing', () => {
  assert.deepEqual(
    Object.fromEntries(Object.entries(PAYTRACK_PLANS).map(([key, value]) => [key, value.amount])),
    { starter: 299, professional: 799, agency: 1299 }
  );
});
