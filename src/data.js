// All demo data lives here. Everything is fictional (DonkFashion is not a real store).
// To swap an illustration for a real photo: drop the file in public/img/ and change its line in IMG.


const israelDate = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'Asia/Jerusalem', year: 'numeric', month: 'numeric', day: 'numeric',
});

export function currentDay(now = new Date()) {
  const parts = Object.fromEntries(israelDate.formatToParts(now).map(part => [part.type, Number(part.value)]));
  return new Date(parts.year, parts.month - 1, parts.day);
}

const today = currentDay();
const daysAgo = n => new Date(today.getFullYear(), today.getMonth(), today.getDate() - n);

export const IMG = {
  banner: 'img/banner-home.jpg',
  dress: 'img/dress.jpg',
  sneakers: 'img/sneakers.jpg',
  perfume: 'img/perfume.jpg',
  swimsuit: 'img/swimsuit.jpg',
  suitcase: 'img/suitcase.jpg',
  jeans: 'img/jeans.jpg',
  home1: 'img/home-1.jpg',
  home2: 'img/home-2.jpg',
  home3: 'img/home-3.jpg',
  home4: 'img/home-4.jpg',
  old1: 'img/old-1.jpg',
  old2: 'img/old-2.jpg',
};

export const CUSTOMER = { first: 'דני', last: 'אבדיה', email: 'DeniAvdi@nba.goat', phone: '052-7184406', card: '6767' };

// Demo return policy and pickup availability.
export const PICKUP_WINDOWS = ['09:00–13:00', '13:00–17:00'];

export const POLICY = {
  windowDays: 14,
  courierFee: 35,
  refundBusinessDays: 3, // Flow 2 in assignment 2
  pickupDaysAhead: 14,
  store: { name: 'DF סניף הדגל', address: 'שדרות רוטשילד 42, תל אביב', hours: 'א׳–ה׳ 10:00–21:00 · ו׳ 9:00–14:00' },
};

// fault: who pays when this reason is chosen. 'store' = our mistake, 'customer' = the customer's choice.
const R = {
  small: { id: 'small', label: 'קטן מדי', fault: 'customer' },
  big: { id: 'big', label: 'גדול מדי', fault: 'customer' },
  photo: { id: 'photo', label: 'לא דומה לתמונה באתר', fault: 'customer' },
  defect: { id: 'defect', label: 'יש בו פגם', fault: 'store' },
  wrong: { id: 'wrong', label: 'נשלח מוצר שגוי', fault: 'store' },
  regret: { id: 'regret', label: 'התחרטתי', fault: 'customer' },
  comfort: { id: 'comfort', label: 'לא נוח', fault: 'customer' },
  broken: { id: 'broken', label: 'הגיע פגום או שבור', fault: 'store' },
  regretSealed: { id: 'regretSealed', label: 'התחרטתי (באריזה סגורה)', fault: 'customer' },
};

export const REASONS = {
  clothing: [R.small, R.big, R.photo, R.defect, R.wrong, R.regret],
  shoes: [R.small, R.big, R.comfort, R.defect, R.wrong],
  beauty: [R.broken, R.wrong, R.regretSealed],
  luggage: [R.defect, R.wrong, R.regret],
};

export const ORDERS = [
  {
    id: 'DF-10482', card: '4821',
    delivered: daysAgo(3),
    items: [
      { id: 'dress', name: 'שמלת מידי פשתן', variant: 'ירוק זית · מידה M', price: 189, category: 'clothing', img: IMG.dress, sizes: [{ label: 'S', available: true }, { label: 'L', available: false }, { label: 'XL', available: true }] },
      { id: 'sneakers', name: 'סניקרס עור', variant: 'לבן · מידה 38', price: 349, category: 'shoes', img: IMG.sneakers, sizes: [{ label: '37', available: true }, { label: '39', available: true }, { label: '40', available: false }] },
      { id: 'perfume', name: 'בושם DF Bloom', variant: '50 מ״ל · בקבוק זכוכית', price: 229, category: 'beauty', img: IMG.perfume },
      { id: 'swimsuit', name: 'בגד ים שלם', variant: 'שחור · מידה S', price: 129, category: 'clothing', nonReturnable: 'מוצר היגייני, לא ניתן להחזרה', img: IMG.swimsuit },
    ],
  },
  {
    id: 'DF-10377', card: '9364',
    delivered: daysAgo(10),
    items: [
      { id: 'suitcase', name: 'מזוודה קשיחה 24 אינץ׳', variant: 'אפור פחם', price: 499, category: 'luggage', img: IMG.suitcase },
      { id: 'jeans', name: 'ג׳ינס גבוה', variant: 'כחול כהה · מידה 28', price: 239, category: 'clothing', img: IMG.jeans, delivered: daysAgo(8), sizes: [{ label: '27', available: true }, { label: '29', available: true }, { label: '30', available: false }] },
    ],
  },
  {
    id: 'DF-09921', card: '4821',
    delivered: daysAgo(40),
    items: [
      { id: 'knit', name: 'סוודר סריג', variant: 'שמנת · מידה M', price: 199, category: 'clothing', img: IMG.old1 },
      { id: 'bag', name: 'תיק צד', variant: 'קאמל', price: 159, category: 'clothing', img: IMG.old2 },
    ],
  },
];

// Returns-center vocabulary. `customer` is the wording the customer sees on the phone.
export const ISSUES = [
  { id: 'used', label: 'נעשה שימוש בפריט', customer: 'בבדיקה נמצאו סימני שימוש בפריט' },
  { id: 'tags', label: 'חסרות תוויות או אריזה', customer: 'הפריט הגיע ללא התוויות או האריזה המקורית' },
  { id: 'defect', label: 'פגם שלא דווח בבקשה', customer: 'בבדיקה נמצא פגם שלא דווח בבקשה' },
  { id: 'mismatch', label: 'פריט לא תואם להזמנה', customer: 'הפריט שהתקבל אינו הפריט שהוזמן' },
  { id: 'other', label: 'אחר' },
];
// 'other' has no fixed wording: the worker's own text (check.detail) is shown on both sides.
export const issueText = (check, side = 'label') => check.issue === 'other'
  ? check.detail : ISSUES.find(issue => issue.id === check.issue)?.[side];
export const DELAY_REASONS = ['עומס בקליטה במרכז ההחזרות', 'נדרשת בדיקה נוספת של פריט', 'ממתין לאישור מנהל משמרת'];
export const CORRECTION_REASONS = ['נוכו דמי שליח בטעות', 'סכום פריט חושב בטעות', 'פיצוי שאושר על ידי מנהל'];
export const STATION = { name: 'עמדת קליטה 2', worker: 'אורי בן דוד' };

export const HOME_PRODUCTS = [
  { name: 'חולצת פשתן', price: 129, img: IMG.home1 },
  { name: 'מכנסי ברמודה', price: 149, img: IMG.home2 },
  { name: 'סנדלי עור', price: 219, img: IMG.home3 },
  { name: 'כובע קש', price: 89, img: IMG.home4 },
];
