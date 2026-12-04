import assert from 'node:assert/strict';
import { currentDay, CUSTOMER, ORDERS, PICKUP_WINDOWS, POLICY } from './data.js';
import { addBusinessDays, addDays, blockReason, canCancel, canChangePickup, canRefund, correctionRoom, correctionTotal, deadline, isOverdue, isStoreFault, OVERDUE_MS, pickupDays, quote, settle } from './rules.js';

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

// Returns center
const inCase = { id: 'R-5101', cost: POLICY.courierFee, step: 3, items: [dress, jeans] };
assert.deepEqual(settle(inCase).map(row => row.net), q.refunds.map(row => row.net), 'all items approved: same as the quote');
const missingDress = { ...inCase, items: [{ ...dress, received: false }, jeans] };
assert.deepEqual(settle(missingDress), [{ orderId: second.id, card: second.card, gross: 239, deduction: 35, net: 204 }], 'missing item drops out, fee moves to the rest');
const usedJeans = { ...inCase, cost: 0, items: [dress, { ...jeans, check: { ok: false, issue: 'used' } }] };
assert.deepEqual(settle(usedJeans).map(row => row.net), [189]);
assert.equal(settle({ ...inCase, items: [exchange] }).length, 0, 'exchange-only requests have no refund');
assert.equal(canRefund(inCase), true);
assert.equal(canRefund({ ...inCase, refunded: true }), false, 'a refund cannot be confirmed twice');
assert.equal(canRefund({ ...inCase, cancelled: true }), false);
assert.equal(canRefund({ ...inCase, step: 2 }), false, 'inspection comes first');

const received = { ...inCase, step: 2, receivedAt: 0 };
assert.equal(isOverdue(received, OVERDUE_MS - 1), false);
assert.equal(isOverdue(received, OVERDUE_MS), true, 'flag at 24h from intake');
assert.equal(isOverdue({ ...received, delay: { until: today } }, OVERDUE_MS), false, 'a delay already informs the customer');
assert.equal(isOverdue({ ...received, step: 3 }, OVERDUE_MS), false);

const wrongFee = { gross: 199, net: 164, orderId: 'DF-09921' };
const done = { corrections: [{ orderId: 'DF-09921', amount: 20 }, { orderId: 'other', amount: 5 }] };
assert.equal(correctionTotal(done), 25);
assert.equal(correctionTotal(done, 'DF-09921'), 20);
assert.equal(correctionRoom(done, wrongFee), 15, 'a correction cannot refund more than the items cost');
assert.equal(isStoreFault([{ ...dress, reason: 'defect' }]), true);

assert(pickupDays(today).every(day => day > today && day.getDay() !== 6));
assert.equal(pickupDays(today).length, 12);
assert.equal(addBusinessDays(pickup.day, 1).getDay(), 0);

// Shared state and customer notifications
const createdAt = today.getTime();
const storeReturn = { id: 'R-5102', customer: CUSTOMER, step: 0, method: 'store', refunds: [{ net: 239 }], log: [] };
const courierReturn = { ...request, customer: CUSTOMER, refunds: [] };
const otherCustomer = { id: 'R-5090', customer: { first: 'נועה' }, step: 1, method: 'store', refunds: [] };
const worker = (id, expectedStep, patch, event) => ({ type: 'worker', id, expectedStep, patch, text: 'x', event, createdAt });
let state = createReturnState(createdAt, [otherCustomer]);
assert.equal(state.notifications.length, 1);
assert.equal(state.notifications[0].read, true);
state = returnReducer(state, { type: 'create', request: storeReturn });
state = returnReducer(state, { type: 'create', request: courierReturn });
const newSlot = { ...pickup, day: addDays(today, 2) };
state = returnReducer(state, { type: 'reschedule', id: courierReturn.id, pickup: newSlot, today });
assert.equal(state.returns[0].pickup, newSlot);
assert.equal(state.notifications.length, 1, 'the customer’s own changes are not notifications');

const collect = worker(courierReturn.id, 0, { step: 1 }, 'collected');
state = returnReducer(state, collect);
assert.equal(state.notifications[0].event, 'collected');
assert.equal(state.returns[0].log.length, 1);
assert.equal(returnReducer(state, collect), state, 'a stale double click is ignored');
assert.equal(returnReducer(state, worker(storeReturn.id, 0, () => false, 'droppedOff')), state, 'a failed guard changes nothing');

const delayUntil = addDays(today, 2);
state = returnReducer(state, worker(storeReturn.id, 0, { delay: { reason: 'עומס', until: delayUntil } }, 'delayed'));
assert.equal(state.notifications[0].expectedUpdate, delayUntil);
state = returnReducer(state, worker(storeReturn.id, 0, { step: 1, delay: null }, 'droppedOff'));
assert.equal(state.notifications[0].expectedUpdate, null);

const before = state.notifications.length;
state = returnReducer(state, worker(otherCustomer.id, 1, { step: 2 }, 'received'));
assert.equal(state.returns.at(-1).step, 2);
assert.equal(state.notifications.length, before, 'other customers do not reach this phone');
state = returnReducer(state, worker(storeReturn.id, 1, { step: 2 }));
assert.equal(state.notifications.length, before, 'no event, no notification');
assert.deepEqual(state.notifications.map(n => n.event), ['droppedOff', 'delayed', 'collected', undefined]);
assert.equal(new Set(state.notifications.map(n => n.id)).size, state.notifications.length);

state = returnReducer(state, { type: 'read', id: state.notifications[0].id });
assert.equal(state.notifications.filter(n => !n.read).length, 2);
state = returnReducer(state, { type: 'readAll' });
assert(state.notifications.every(n => n.read));
state = returnReducer(state, { type: 'create', request: { ...storeReturn, id: 'R-5103' } });
state = returnReducer(state, { type: 'cancel', id: 'R-5103', createdAt });
assert.equal(state.returns[0].cancelled, true);
assert.equal(state.returns[0].log.length, 1);
assert.equal(returnReducer(state, worker('R-5103', 0, { step: 1 }, 'droppedOff')), state, 'a cancelled return cannot be processed');

let rollbackState = createReturnState(createdAt, [courierReturn, storeReturn, otherCustomer]);
rollbackState = returnReducer(rollbackState, collect);
rollbackState = returnReducer(rollbackState, { type: 'readAll' });
const reopenPickup = worker(courierReturn.id, 1, { step: 0 });
rollbackState = returnReducer(rollbackState, reopenPickup);
const pickupUpdate = rollbackState.notifications[0];
assert.deepEqual(
  [pickupUpdate.event, pickupUpdate.returnId, pickupUpdate.step, pickupUpdate.method, pickupUpdate.read],
  ['rolledBack', courierReturn.id, 0, 'courier', false],
);
assert.equal(rollbackState.returns[0].step, 0);
assert.equal(returnReducer(rollbackState, reopenPickup), rollbackState, 'a duplicate rollback should not notify again');

rollbackState = returnReducer(rollbackState, collect);
assert.equal(pickupUpdate.step, 0, 'a notification should reflect the stage at the time of the action');
rollbackState = returnReducer(rollbackState, worker(courierReturn.id, 1, { step: 2 }, 'received'));
rollbackState = returnReducer(rollbackState, worker(courierReturn.id, 2, { step: 1 }));
assert.equal(rollbackState.notifications[0].step, 1);
const notificationCount = rollbackState.notifications.length;
rollbackState = returnReducer(rollbackState, worker(otherCustomer.id, 1, { step: 0 }));
assert.equal(rollbackState.returns.at(-1).step, 0);
assert.equal(rollbackState.notifications.length, notificationCount, 'another customer’s rollback should stay private');

console.log('rules: all checks passed');
