import assert from 'node:assert/strict';
import { currentDay, ORDERS, PICKUP_WINDOWS, POLICY } from './data.js';
import { addBusinessDays, addDays, blockReason, canCancel, canChangePickup, deadline, pickupDays, quote } from './rules.js';

const today = new Date(2026, 10, 25);
const [recent, second] = ORDERS.map(order => ({ ...order, delivered: addDays(today, -3) }));
const item = (order, id, reason, input = {}) => ({
  ...order.items.find(entry => entry.id === id), orderId: order.id, card: order.card,
  reason, outcome: 'refund', ...input,
});
const dress = item(recent, 'dress', 'small');
const jeans = item(second, 'jeans', 'regret');
const pickup = { day: addDays(today, 1), window: PICKUP_WINDOWS[0] };

assert.equal(currentDay(new Date('2026-11-24T23:00:00Z')).getDate(), 25);
assert.equal(addDays(new Date(2026, 9, 25), 1).getDate(), 26);
assert.equal(blockReason(dress, recent, addDays(recent.delivered, 14)), null);
assert.match(blockReason(dress, recent, addDays(recent.delivered, 15)), /14/);
assert.equal(deadline({ delivered: today }, recent).getTime(), addDays(today, 14).getTime());
assert.match(blockReason(recent.items[3], recent, today), /היגייני/);
const history = [{ id: 'R-5101', items: [dress] }];
assert.match(blockReason(dress, recent, today, history), /R-5101/);
assert.equal(blockReason(dress, second, today, history), null, 'an item ID can occur in two orders');

const undecided = { ...dress, outcome: undefined };
const estimate = quote([undecided, jeans], { method: null }, today);
assert.equal(estimate.refund, 428);
assert.equal(estimate.method, null);
assert.equal(estimate.detailsReady, false);
assert.equal(quote([undecided], { method: 'store' }, today).ready, false);
assert.equal(quote([undecided, jeans], { method: 'courier' }, today).refund, 393);

const q = quote([dress, jeans], { method: 'courier', pickup }, today);
assert.equal(q.ready, true);
assert.equal(q.gross, 428);
assert.equal(q.refund, 393);
assert.equal(q.dueNow, 0);
assert.deepEqual(q.refunds.map(row => row.deduction), [15.46, 19.54]);
assert.deepEqual(q.refunds.map(row => row.card), [recent.card, second.card]);
assert.equal(q.eta.getTime(), new Date(2026, 11, 1).getTime());

const exchange = item(recent, 'sneakers', 'small', { outcome: 'exchange', size: '39' });
const mixed = quote([jeans, exchange], { method: 'courier', pickup }, today);
assert.equal(mixed.ready, true);
assert.equal(mixed.refund, 204);
assert.equal(mixed.refunds.length, 1);
assert.equal(quote([exchange], { method: null }, today).refund, 0);
assert.equal(quote([exchange], { method: 'courier', pickup }, today).dueNow, POLICY.courierFee);
assert.equal(quote([exchange], { method: 'store' }, today).ready, true);
assert.equal(quote([{ ...exchange, size: '40' }], { method: 'store' }, today).ready, false);
assert.equal(quote([{ ...dress, reason: 'defect' }], { method: 'courier', pickup }, today).cost, 0);
assert.equal(quote([], { method: 'store' }, today).ready, false);
assert.equal(quote([dress], { method: 'courier' }, today).ready, false);
assert.equal(quote([dress], { method: 'courier', pickup: { ...pickup, window: '18:00' } }, today).ready, false);

assert.deepEqual(Object.keys(q.methods), ['courier', 'store']);
assert.equal(quote([dress], { method: 'post' }, today).ready, false);
assert.equal(quote([dress], { method: 'store' }, today).cost, 0);

const request = { ...history[0], method: 'courier', step: 0, pickup: { ...pickup, day: addDays(today, 3) } };
assert.equal(canChangePickup(request, addDays(today, 1)), true);
assert.equal(canChangePickup(request, addDays(today, 2)), false);
assert.equal(canChangePickup({ ...request, step: 1 }, today), false);
assert.equal(canCancel(request), true);
assert.equal(canCancel({ ...request, step: 1 }), false);
const cancelled = { ...request, cancelled: true };
assert.equal(canCancel(cancelled), false);
assert.equal(canChangePickup(cancelled, today), false);
assert.equal(blockReason(dress, recent, today, [cancelled]), null);

assert(pickupDays(today).every(day => day > today && day.getDay() !== 6));
assert.equal(pickupDays(today).length, 12);
assert.equal(addBusinessDays(pickup.day, 1).getDay(), 0);
console.log('rules: all checks passed');
