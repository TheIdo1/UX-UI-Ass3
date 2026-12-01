// All demo data lives here. Everything is fictional (DonkFashion is not a real store).
// To swap an illustration for a real photo: drop the file in public/img/ and change its line in IMG.

const DAY = 864e5;
const today = new Date();
today.setHours(0, 0, 0, 0);
export const TODAY = today;
const daysAgo = n => new Date(today.getTime() - n * DAY);

export const IMG = {
  banner: 'img/banner-home.svg',
  dress: 'img/dress.jpg',
  sneakers: 'img/sneakers.svg',
  perfume: 'img/perfume.svg',
  swimsuit: 'img/swimsuit.svg',
  suitcase: 'img/suitcase.svg',
  jeans: 'img/jeans.svg',
  home1: 'img/home-1.svg',
  home2: 'img/home-2.svg',
  home3: 'img/home-3.svg',
  home4: 'img/home-4.svg',
  old1: 'img/old-1.svg',
  old2: 'img/old-2.svg',
};

export const CUSTOMER = { first: 'מיכל', last: 'לוי', email: 'michal.levi@example.com', card: '4821' };

// ASSUMPTIONS (not from the research): 14-day return window, free prepaid post label,
// free courier when the store is at fault, tracking-number format, store address and hours.
export const POLICY = {
  windowDays: 14,
  courierFee: 12, // Flow 4 in assignment 2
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
    id: 'DF-10482',
    delivered: daysAgo(3),
    items: [
      { id: 'dress', name: 'שמלת מידי פשתן', variant: 'ירוק זית · מידה M', price: 189, category: 'clothing', img: IMG.dress },
      { id: 'sneakers', name: 'סניקרס עור', variant: 'לבן · מידה 38', price: 349, category: 'shoes', img: IMG.sneakers },
      { id: 'perfume', name: 'בושם DF Bloom', variant: '50 מ״ל · בקבוק זכוכית', price: 229, category: 'beauty', fragile: true, img: IMG.perfume },
      { id: 'swimsuit', name: 'בגד ים שלם', variant: 'שחור · מידה S', price: 129, category: 'clothing', nonReturnable: 'מוצר היגייני, לא ניתן להחזרה', img: IMG.swimsuit },
    ],
  },
  {
    id: 'DF-10377',
    delivered: daysAgo(10),
    items: [
      { id: 'suitcase', name: 'מזוודה קשיחה 24 אינץ׳', variant: 'אפור פחם', price: 499, category: 'luggage', heavy: true, img: IMG.suitcase },
      { id: 'jeans', name: 'ג׳ינס גבוה', variant: 'כחול כהה · מידה 28', price: 239, category: 'clothing', img: IMG.jeans },
    ],
  },
  {
    id: 'DF-09921',
    delivered: daysAgo(40),
    items: [
      { id: 'knit', name: 'סוודר סריג', variant: 'שמנת · מידה M', price: 199, category: 'clothing', img: IMG.old1 },
      { id: 'bag', name: 'תיק צד', variant: 'קאמל', price: 159, category: 'clothing', img: IMG.old2 },
    ],
  },
];

export const HOME_PRODUCTS = [
  { name: 'חולצת פשתן', price: 129, img: IMG.home1 },
  { name: 'מכנסי ברמודה', price: 149, img: IMG.home2 },
  { name: 'סנדלי עור', price: 219, img: IMG.home3 },
  { name: 'כובע קש', price: 89, img: IMG.home4 },
];
