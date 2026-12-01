// Pure return rules. No React here, so rules.check.js can test them in node.
import { POLICY, REASONS } from './data.js';

const DAY = 864e5;
const at = d => { const x = new Date(d); x.setHours(0, 0, 0, 0); return x; };
export const addDays = (d, n) => new Date(at(d).getTime() + n * DAY);

// Israeli business days: Sunday to Thursday.
export function addBusinessDays(d, n) {
  let x = at(d);
  while (n > 0) { x = addDays(x, 1); if (x.getDay() < 5) n--; }
  return x;
}

// Can this item be returned? Returns null when it can, or the reason it cannot.
// openReturns: returns already opened in this session, so an item cannot be returned twice.
export function blockReason(item, order, today, openReturns = []) {
  if (item.nonReturnable) return item.nonReturnable;
  const open = openReturns.find(r => r.items.some(i => i.id === item.id));
  if (open) return `כבר בהחזרה ${open.id}`;
  const age = Math.round((at(today) - at(order.delivered)) / DAY);
  if (age > POLICY.windowDays) return `חלפו ${POLICY.windowDays} יום מהמסירה`;
  return null;
}

// Days a courier can come: from tomorrow, no Saturdays.
export function pickupDays(today) {
  const days = [];
  for (let i = 1; i <= POLICY.pickupDaysAhead; i++) {
    const d = addDays(today, i);
    if (d.getDay() !== 6) days.push(d);
  }
  return days;
}

const reasonOf = item => REASONS[item.category].find(r => r.id === item.reason);

// items: the selected items, each with an optional `reason` id.
// choice: { method: 'courier' | 'post' | 'store' | null, range: [from, to] | null }
export function quote(items, choice, today) {
  const storeFault = items.some(i => reasonOf(i)?.fault === 'store');
  const noPost = items.filter(i => i.fragile || i.heavy);
  const methods = {
    courier: { ok: true, cost: storeFault ? 0 : POLICY.courierFee },
    post: noPost.length
      ? { ok: false, cost: 0, why: noPost.map(i => `${i.name}: ${i.fragile ? 'שביר' : 'כבד'}, לא נשלח בדואר`).join(' · ') }
      : { ok: true, cost: 0 },
    store: { ok: true, cost: 0 },
  };
  const method = methods[choice.method]?.ok ? choice.method : null;
  const range = method === 'courier' ? choice.range : null;

  const missing = [];
  for (const i of items) if (!reasonOf(i)) missing.push(`סיבה ל${i.name}`);
  if (!method) missing.push('דרך החזרה');
  else if (method === 'courier' && !range) missing.push('מועד איסוף');

  const refund = items.reduce((s, i) => s + i.price, 0);
  const cost = method ? methods[method].cost : null;
  // Estimate only: assumes the parcel reaches us the day it is collected.
  const eta = range ? addBusinessDays(range[1], POLICY.refundBusinessDays) : null;
  return { methods, method, refund, cost, eta, storeFault, missing, ready: missing.length === 0 };
}
