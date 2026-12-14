// Returns already in the returns-center queue when the demo opens. All products are DonkFashion catalog items.
// IDs stay below R-5101 so the customer's first new request is still R-5101.
import { CUSTOMER, IMG, ORDERS, PICKUP_WINDOWS, POLICY, currentDay } from './data.js';
import { addBusinessDays, addDays, refundBreakdown } from './rules.js';

const now = Date.now();
const hoursAgo = h => new Date(now - h * 3_600_000);
const today = currentDay();
const at = (days, hour) => new Date(today.getFullYear(), today.getMonth(), today.getDate() - days, hour);

// Pickups never fall on Saturday; a seeded date that would is moved to Friday.
const pickupOn = days => { const day = addDays(today, days); return day.getDay() === 6 ? addDays(day, -1) : day; };

const line = (orderId, card, item) => ({ key: `${orderId}/${item.id}`, orderId, card, outcome: 'refund', ...item });

function seed({ items, cost = 0, ...ret }) {
  const refunds = refundBreakdown(items, cost);
  return {
    items, cost, refunds, dueNow: 0, eta: null,
    refund: refunds.reduce((sum, row) => sum + Math.round(row.net * 100), 0) / 100,
    ...ret,
  };
}

const knit = ORDERS.find(order => order.id === 'DF-09921');

export const SEED_RETURNS = [
  seed({
    id: 'R-5099', customer: { first: 'רון', last: 'אלון', email: 'ron.alon@mail.co.il', phone: '054-3318902' },
    method: 'store', created: at(1, 18), step: 0, cancelled: true, cancelledAt: hoursAgo(5),
    items: [line('DF-10498', '7781', { id: 'suitcase', name: 'מזוודה קשיחה 24 אינץ׳', variant: 'אפור פחם', price: 499, category: 'luggage', img: IMG.suitcase, reason: 'regret' })],
    log: [{ at: at(1, 18), text: 'הבקשה נפתחה באפליקציה' }, { at: hoursAgo(5), text: 'הלקוח ביטל את הבקשה לפני המסירה' }],
  }),
  seed({
    id: 'R-5098', customer: { first: 'מאיה', last: 'כהן', email: 'maya.cohen@mail.co.il', phone: '050-6624175' },
    method: 'courier', pickup: { day: pickupOn(-2), window: PICKUP_WINDOWS[0] }, created: at(4, 21),
    step: 3, handedAt: at(2, 10), receivedAt: hoursAgo(20), eta: addBusinessDays(today, 2),
    items: [line('DF-10530', '2045', { id: 'hat', name: 'כובע קש', variant: 'טבעי · מידה אחת', price: 89, category: 'clothing', img: IMG.home4, reason: 'defect', received: true, check: { ok: true } })],
    log: [
      { at: at(4, 21), text: 'הבקשה נפתחה · איסוף חינם, הסיבה באחריות החנות' },
      { at: at(2, 10), text: 'השליח אסף את הפריטים' },
      { at: hoursAgo(20), text: 'נקלט פריט 1 מתוך 1' },
      { at: hoursAgo(2), text: 'הבדיקה הושלמה · הפגם אומת, האחריות על החנות' },
    ],
  }),
  seed({
    id: 'R-5097', customer: { first: 'יוסי', last: 'מזרחי', email: 'yossi.m@mail.co.il', phone: '053-4471290' },
    method: 'store', created: at(3, 12), step: 2, handedAt: hoursAgo(26), receivedAt: hoursAgo(26),
    eta: addBusinessDays(addDays(today, -1), POLICY.refundBusinessDays),
    items: [line('DF-10466', '5512', { id: 'sandals', name: 'סנדלי עור', variant: 'חום · מידה 42', price: 219, category: 'shoes', img: IMG.home3, reason: 'comfort', received: true })],
    log: [
      { at: at(3, 12), text: 'הבקשה נפתחה באפליקציה' },
      { at: hoursAgo(26), text: 'הפריטים נמסרו בקופה בסניף הדגל' },
      { at: hoursAgo(26), text: 'נקלט פריט 1 מתוך 1' },
    ],
  }),
  seed({
    id: 'R-5096', customer: { first: 'נועה', last: 'לוי', email: 'noa.levi@mail.co.il', phone: '058-2290634' },
    method: 'courier', pickup: { day: pickupOn(0), window: PICKUP_WINDOWS[0] }, created: at(2, 9), cost: POLICY.courierFee,
    step: 1, handedAt: hoursAgo(3),
    items: [
      line('DF-10511', '3307', { id: 'shirt', name: 'חולצת פשתן', variant: 'לבן · מידה L', price: 129, category: 'clothing', img: IMG.home1, reason: 'size' }),
      line('DF-10511', '3307', { id: 'bermuda', name: 'מכנסי ברמודה', variant: 'בז׳ · מידה 32', price: 149, category: 'clothing', img: IMG.home2, reason: 'regret' }),
    ],
    log: [{ at: at(2, 9), text: 'הבקשה נפתחה · דמי שליח 35 ₪ ינוכו מהזיכוי' }, { at: hoursAgo(3), text: 'השליח אסף את הפריטים' }],
  }),
  // Flow 4: a completed refund where the courier fee was deducted although the reason is the store's fault.
  seed({
    id: 'R-5094', customer: CUSTOMER, method: 'courier', pickup: { day: pickupOn(-34), window: PICKUP_WINDOWS[1] },
    created: at(36, 20), cost: POLICY.courierFee, step: 4, refunded: true, refundedAt: at(32, 15),
    handedAt: at(34, 15), receivedAt: at(33, 11),
    items: [line(knit.id, knit.card, { ...knit.items[0], reason: 'defect', received: true, check: { ok: true } })],
    log: [
      { at: at(36, 20), text: 'הבקשה נפתחה באפליקציה' },
      { at: at(34, 15), text: 'השליח אסף את הפריטים' },
      { at: at(33, 11), text: 'נקלט פריט 1 מתוך 1' },
      { at: at(32, 14), text: 'הבדיקה הושלמה · כל הפריטים תקינים' },
      { at: at(32, 15), text: 'בוצע זיכוי 164 ₪' },
    ],
  }),
];
