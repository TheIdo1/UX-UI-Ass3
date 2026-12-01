// node src/rules.check.js  — fails loudly if a return rule breaks.
import assert from 'node:assert/strict';
import { ORDERS, POLICY } from './data.js';
import { quote, blockReason, pickupDays, addBusinessDays, addDays } from './rules.js';

const today = new Date(2026, 10, 25); // Wednesday
const [recent, older, old] = ORDERS.map(o => ({ ...o, delivered: addDays(today, -Math.round((Date.now() - o.delivered) / 864e5)) }));
const item = (order, id, reason) => ({ ...order.items.find(i => i.id === id), reason });

// Who can be returned
assert.equal(blockReason(recent.items[0], recent, today), null);
assert.match(blockReason(recent.items[3], recent, today), /היגייני/);
assert.match(blockReason(old.items[0], old, today), /14/);
assert.equal(blockReason(older.items[0], older, today), null);
assert.match(blockReason(recent.items[0], recent, today, [{ id: 'R-5101', items: [{ id: 'dress' }] }]), /R-5101/);

// Post is blocked for fragile and heavy items, with the item named
let q = quote([item(recent, 'dress', 'small'), item(recent, 'perfume', 'regretSealed')], { method: 'post' }, today);
assert.equal(q.methods.post.ok, false);
assert.match(q.methods.post.why, /בושם/);
assert.equal(q.method, null, 'a blocked method cannot stay selected');
assert.equal(quote([item(older, 'suitcase', 'regret')], { method: null }, today).methods.post.ok, false);
assert.equal(quote([item(recent, 'dress', 'small')], { method: null }, today).methods.post.ok, true);

// Costs: courier is paid only when every reason is the customer's
const two = [item(recent, 'dress', 'small'), item(recent, 'sneakers', 'big')];
const range = [addDays(today, 1), addDays(today, 3)];
q = quote(two, { method: 'courier', range }, today);
assert.equal(q.cost, POLICY.courierFee);
assert.equal(q.refund, 189 + 349);
assert.equal(q.ready, true);
assert.equal(quote([item(recent, 'dress', 'defect'), item(recent, 'sneakers', 'big')], { method: 'courier', range }, today).cost, 0);
assert.equal(quote(two, { method: 'post' }, today).cost, 0);
assert.equal(quote(two, { method: 'store' }, today).cost, 0);

// Nothing can be confirmed until it is complete, and the customer is told what is missing
q = quote([item(recent, 'dress'), item(recent, 'sneakers', 'big')], { method: 'courier' }, today);
assert.deepEqual(q.missing, ['סיבה לשמלת מידי פשתן', 'מועד איסוף']);
assert.equal(q.ready, false);

// Calendar: no past days, no Saturdays; business days skip Friday and Saturday
const days = pickupDays(today);
assert(days.every(d => d > today && d.getDay() !== 6));
assert.equal(days.length, 12);
assert.equal(addBusinessDays(new Date(2026, 10, 26), 1).getDay(), 0, 'Thursday + 1 business day = Sunday');
assert.equal(q.eta, null);
const eta = quote(two, { method: 'courier', range: [addDays(today, 1), addDays(today, 1)] }, today).eta;
assert.equal(eta.toDateString(), new Date(2026, 11, 1).toDateString(), 'pickup Thu 26.11 + 3 business days = Tue 1.12');

console.log('rules: all checks passed');
