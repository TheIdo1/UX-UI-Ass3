import assert from 'node:assert/strict';
import { currentDay, ORDERS, PICKUP_WINDOWS, POLICY } from './data.js';
import { addBusinessDays, addDays, blockReason, canCancel, canChangePickup, deadline, pickupDays, quote } from './rules.js';

import { createReturnState, returnReducer } from './returnState.js';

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
const createdAt = today.getTime();
const storeReturn = { id: 'R-5102', step: 0, method: 'store', refunds: [{ net: 239 }] };
const courierReturn = { ...request, refunds: [] };
const workerAction = (type, id, expectedStep) => ({ type, id, expectedStep, today, createdAt });
let state = createReturnState(createdAt);
assert.equal(state.notifications.length, 1);
assert.equal(state.notifications[0].read, true);
state = returnReducer(state, { type: 'create', request: storeReturn });
state = returnReducer(state, { type: 'create', request: courierReturn });
const newSlot = { ...pickup, day: addDays(today, 2) };
state = returnReducer(state, { type: 'reschedule', id: courierReturn.id, pickup: newSlot, today });
assert.equal(state.returns[0].pickup, newSlot);
assert.equal(state.notifications.length, 1);
assert.equal(returnReducer(state, workerAction('delay', courierReturn.id, 0)), state);

const collect = workerAction('advance', courierReturn.id, 0);
state = returnReducer(state, collect);
assert.equal(state.notifications[0].event, 'collected');
assert.equal(returnReducer(state, collect), state);

state = returnReducer(state, workerAction('advance', storeReturn.id, 0));
assert.equal(state.notifications[0].event, 'droppedOff');
const delay = workerAction('delay', storeReturn.id, 1);
state = returnReducer(state, delay);
assert.equal(state.notifications[0].event, 'delayed');
assert.equal(state.notifications[0].expectedUpdate, state.returns[1].delay);
assert.equal(returnReducer(state, delay), state);

for (const step of [1, 2, 3]) {
  state = returnReducer(state, workerAction('advance', storeReturn.id, step));
  state = returnReducer(state, workerAction('advance', courierReturn.id, step));
}
assert.deepEqual(state.notifications.map(notification => notification.event),
  ['exchanged', 'refunded', 'inspected', 'inspected', 'received', 'received', 'delayed', 'droppedOff', 'collected', undefined]);
assert.equal(state.returns[0].refunded, false);
assert.equal(state.returns[1].refunded, true);
assert.equal(state.returns[1].delay, null);
assert.equal(state.returns[1].eta.getTime(), addBusinessDays(today, POLICY.refundBusinessDays).getTime());
assert.equal(returnReducer(state, workerAction('advance', storeReturn.id, 4)), state);
assert.equal(returnReducer(state, delay), state);

state = returnReducer(state, { type: 'read', id: state.notifications[0].id });
assert.equal(state.notifications.filter(notification => !notification.read).length, 8);
state = returnReducer(state, { type: 'readAll' });
assert(state.notifications.every(notification => notification.read));
state = returnReducer(state, { type: 'create', request: { ...storeReturn, id: 'R-5103' } });
state = returnReducer(state, { type: 'cancel', id: 'R-5103' });
assert.equal(state.returns[0].cancelled, true);
assert.equal(state.notifications.length, 10);
assert.equal(returnReducer(state, workerAction('advance', 'R-5103', 0)), state);

console.log('rules: all checks passed');
