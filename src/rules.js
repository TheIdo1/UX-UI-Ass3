import { PICKUP_WINDOWS, POLICY, REASONS } from './data.js';

export const addDays = (date, days) => new Date(date.getFullYear(), date.getMonth(), date.getDate() + days);

export function addBusinessDays(date, days) {
  let next = addDays(date, 0);
  while (days > 0) {
    next = addDays(next, 1);
    if (next.getDay() < 5) days--;
  }
  return next;
}

export const itemKey = (orderId, itemId) => `${orderId}/${itemId}`;
export const deadline = (item, order) => addDays(item.delivered ?? order.delivered, POLICY.windowDays);

export function blockReason(item, order, today, returns = []) {
  if (item.nonReturnable) return item.nonReturnable;
  const existing = returns.find(r => !r.cancelled && r.items.some(i =>
    i.id === item.id && (i.orderId ?? r.orderId ?? order.id) === order.id));
  if (existing) return `כבר בהחזרה ${existing.id}`;
  if (addDays(today, 0) > deadline(item, order)) return `חלפו ${POLICY.windowDays} יום ממועד המסירה`;
  return null;
}

export function pickupDays(today) {
  return Array.from({ length: POLICY.pickupDaysAhead }, (_, i) => addDays(today, i + 1))
    .filter(day => day.getDay() !== 6);
}

export const validPickup = (pickup, today) => Boolean(pickup &&
  PICKUP_WINDOWS.includes(pickup.window) &&
  pickupDays(today).some(day => day.getTime() === pickup.day.getTime()));

export const canCancel = ret => !ret.cancelled && ret.step === 0;

export const canChangePickup = (ret, today) => !!ret?.pickup && canCancel(ret) && ret.method === 'courier' &&
  addDays(today, 0) < addDays(ret.pickup.day, -1);

export function exchangeOptions(item) {
  return ['small', 'big'].includes(item.reason) ? item.sizes ?? [] : [];
}

const reasonOf = item => REASONS[item.category]?.find(reason => reason.id === item.reason);
export const hasRefund = items => items.some(item => item.outcome !== 'exchange');

export function groupItems(items) {
  const groups = new Map();
  for (const item of items) {
    if (!groups.has(item.orderId)) groups.set(item.orderId, []);
    groups.get(item.orderId).push(item);
  }
  return [...groups];
}

export function refundBreakdown(items, cost) {
  const totals = groupItems(items.filter(i => i.outcome !== 'exchange')).map(([orderId, lines]) => ({
    orderId, card: lines[0].card,
    gross: lines.reduce((sum, i) => sum + Math.round(i.price * 100), 0),
  }));
  const gross = totals.reduce((sum, row) => sum + row.gross, 0);
  const deduction = Math.min(gross, Math.round(cost * 100));
  let subtotal = 0;
  let allocated = 0;
  return totals.map(row => {
    subtotal += row.gross;
    const next = gross ? Math.round(deduction * subtotal / gross) : 0;
    const discount = next - allocated;
    allocated = next;
    return { ...row, gross: row.gross / 100, deduction: discount / 100, net: (row.gross - discount) / 100 };
  });
}

export const isStoreFault = items => items.some(i => reasonOf(i)?.fault === 'store');
export const reasonLabel = item => reasonOf(item)?.label ?? '';

// Returns center: an item counts toward the refund unless it was marked missing or failed inspection.
export const isApproved = item => item.received !== false && item.check?.ok !== false;
// ponytail: the courier fee stays deducted even if every refundable item is excluded; a manager decides that case.
export const settle = ret => refundBreakdown(ret.items.filter(isApproved), ret.cost);
export const canRefund = ret => !ret.cancelled && ret.step === 3 && !ret.refunded;
export const OVERDUE_MS = 24 * 3_600_000; // Flow 4: measured from intake
export const isOverdue = (ret, now = Date.now()) => !ret.cancelled && !ret.delay && ret.step === 2 && now - ret.receivedAt >= OVERDUE_MS;
export const correctionTotal = (ret, orderId) => (ret.corrections ?? [])
  .filter(c => !orderId || c.orderId === orderId)
  .reduce((sum, c) => sum + Math.round(c.amount * 100), 0) / 100;
// Most a correction may add to one order: what the items cost minus what was already refunded.
export const correctionRoom = (ret, row) => (Math.round(row.gross * 100) - Math.round(row.net * 100) - Math.round(correctionTotal(ret, row.orderId) * 100)) / 100;

export function quote(items, choice, today) {
  const storeFault = isStoreFault(items);
  const methods = {
    courier: { cost: storeFault ? 0 : POLICY.courierFee },
    store: { cost: 0 },
  };
  const method = Object.hasOwn(methods, choice.method) ? choice.method : null;
  const cost = method ? methods[method].cost : null;
  // Preview refunds for undecided items and use the store fee until a delivery method is selected.
  const refunds = refundBreakdown(items, cost ?? methods.store.cost);
  const cents = field => refunds.reduce((sum, row) => sum + Math.round(row[field] * 100), 0);
  const dueNow = (Math.round((cost ?? 0) * 100) - cents('deduction')) / 100;
  const missing = [];
  if (!items.length) missing.push('בחירת פריטים');
  for (const item of items) {
    if (!reasonOf(item)) missing.push(`סיבה ל${item.name}`);
    if (item.outcome !== 'refund' && item.outcome !== 'exchange') missing.push(`סוג החזרה ל${item.name}`);
    if (item.outcome === 'exchange' && !exchangeOptions(item).some(size => size.label === item.size && size.available)) {
      missing.push(`מידה זמינה ל${item.name}`);
    }
  }
  const detailsReady = missing.length === 0;
  if (!method) missing.push('דרך מסירה');
  const pickup = method === 'courier' && validPickup(choice.pickup, today) ? choice.pickup : null;
  if (method === 'courier' && !pickup) missing.push('יום וחלון שעות לאיסוף');
  const eta = pickup && hasRefund(items) ? addBusinessDays(pickup.day, POLICY.refundBusinessDays) : null;
  return {
    methods, method, pickup, cost, eta, storeFault, detailsReady, missing,
    refunds, gross: cents('gross') / 100, refund: cents('net') / 100, dueNow, ready: missing.length === 0,
  };
}
