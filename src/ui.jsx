import { useState } from 'react';
import { pickupDays } from './rules.js';

export const ils = n => `${n} ₪`;
export const dateHe = d => d.toLocaleDateString('he-IL', { weekday: 'short', day: 'numeric', month: 'numeric' });
export const asset = p => import.meta.env.BASE_URL + p;

const PATHS = {
  menu: 'M4 7h16M4 12h16M4 17h16',
  user: 'M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8Zm-7 8a7 7 0 0 1 14 0',
  bag: 'M6 8h12l-1 12H7L6 8Zm3 0a3 3 0 0 1 6 0',
  heart: 'M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.6-7 10-7 10Z',
  back: 'M9 6l6 6-6 6',
  next: 'M15 6l-6 6 6 6',
  box: 'M4 8l8-4 8 4v8l-8 4-8-4V8Zm0 0l8 4 8-4M12 12v8',
  return: 'M9 14l-4-4 4-4M5 10h9a5 5 0 0 1 0 10h-3',
  list: 'M8 7h12M8 12h12M8 17h12M4 7h.01M4 12h.01M4 17h.01',
  help: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18Zm-2.5-11.5a2.5 2.5 0 1 1 3.5 2.3c-.6.3-1 .8-1 1.5V14m0 3h.01',
  card: 'M3 6h18v12H3V6Zm0 4h18',
  pin: 'M12 21s-6-5.5-6-11a6 6 0 0 1 12 0c0 5.5-6 11-6 11Zm0-9a2 2 0 1 0 0-4 2 2 0 0 0 0 4Z',
  logout: 'M15 4h4v16h-4M10 8l-4 4 4 4M6 12h10',
  truck: 'M3 7h11v9H3V7Zm11 3h4l3 3v3h-7v-6ZM7 19a2 2 0 1 0 0-4 2 2 0 0 0 0 4Zm10 0a2 2 0 1 0 0-4 2 2 0 0 0 0 4Z',
  mail: 'M3 6h18v12H3V6Zm0 0l9 7 9-7',
  store: 'M4 10h16v10H4V10Zm-1-5h18l-1 5H4L3 5Zm7 9h4v6h-4v-6Z',
  calendar: 'M4 6h16v14H4V6Zm0 4h16M8 3v4M16 3v4',
  camera: 'M4 8h4l2-3h4l2 3h4v11H4V8Zm8 9a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7Z',
  check: 'M5 12l4 4 10-10',
  close: 'M6 6l12 12M18 6L6 18',
  lock: 'M6 11h12v9H6v-9Zm2 0V8a4 4 0 0 1 8 0v3',
  search: 'M11 18a7 7 0 1 0 0-14 7 7 0 0 0 0 14Zm5-2l4 4',
};
export const Icon = ({ name, size = 24 }) => (
  <svg className="icon" width={size} height={size} viewBox="0 0 24 24" aria-hidden="true">
    <path d={PATHS[name]} fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
);

export const Logo = ({ onClick }) => (
  <button className="logo" onClick={onClick} aria-label="DonkFashion, לדף הבית">DF</button>
);

// Header on every inner screen: back on the right (RTL), title, logo home on the left, crumbs below.
export function Header({ title, onBack, onHome, crumbs, at = crumbs?.length - 1 }) {
  return (
    <header className="header">
      <div className="header-row">
        <button className="icon-btn" onClick={onBack} aria-label="חזרה"><Icon name="back" /></button>
        <h1 className="header-title">{title}</h1>
        <Logo onClick={onHome} />
      </div>
      {crumbs && (
        <nav className="crumbs" aria-label="מיקום">
          {crumbs.map((c, i) => (
            <span key={c} className={'crumb' + (i === at ? ' now' : i > at ? ' later' : '')} aria-current={i === at ? 'step' : undefined}>
              {c}{i < crumbs.length - 1 && <span className="crumb-sep" aria-hidden="true">›</span>}
            </span>
          ))}
        </nav>
      )}
    </header>
  );
}

export const Img = ({ src, alt = '', className = '' }) => <img className={`img ${className}`} src={asset(src)} alt={alt} />;

export function Sheet({ title, onClose, children }) {
  return (
    <div className="sheet-backdrop" onClick={onClose}>
      <div className="sheet" role="dialog" aria-modal="true" aria-label={title} onClick={e => e.stopPropagation()}>
        <div className="sheet-head">
          <h2>{title}</h2>
          <button className="icon-btn" onClick={onClose} aria-label="סגירה"><Icon name="close" /></button>
        </div>
        {children}
      </div>
    </div>
  );
}

const WEEK = ['א׳', 'ב׳', 'ג׳', 'ד׳', 'ה׳', 'ו׳', 'ש׳'];
const same = (a, b) => a && b && a.toDateString() === b.toDateString();

// Range picker over the days a courier can come. First tap = from, second tap = to.
export function RangeCalendar({ today, value, onDone }) {
  const allowed = pickupDays(today);
  const [from, setFrom] = useState(value?.[0] ?? null);
  const [to, setTo] = useState(value?.[1] ?? null);
  const first = new Date(today); first.setDate(first.getDate() - first.getDay());
  const cells = Array.from({ length: 21 }, (_, i) => new Date(first.getFullYear(), first.getMonth(), first.getDate() + i));
  const pick = d => {
    if (!from || to || d < from) { setFrom(d); setTo(null); } else setTo(d);
  };
  const inRange = d => from && to && d >= from && d <= to;
  return (
    <div className="calendar">
      <p className="muted">אפשר לבחור טווח של כמה ימים. השליח יגיע באחד מהם, בין 9:00 ל-17:00.</p>
      <div className="cal-grid" role="grid">
        {WEEK.map(w => <div key={w} className="cal-head">{w}</div>)}
        {cells.map(d => {
          const ok = allowed.some(a => same(a, d));
          const cls = ['cal-day', same(d, from) || same(d, to) ? 'edge' : '', inRange(d) ? 'in' : ''].join(' ');
          return (
            <button key={d.toISOString()} className={cls} disabled={!ok} onClick={() => pick(d)}
              aria-label={d.toLocaleDateString('he-IL', { weekday: 'long', day: 'numeric', month: 'long' }) + (ok ? '' : ', לא זמין')}>
              <span>{d.getDate()}</span>
              {d.getDate() === 1 || d === cells[0] ? <small>{d.toLocaleDateString('he-IL', { month: 'short' })}</small> : null}
            </button>
          );
        })}
      </div>
      <p className="cal-pick" aria-live="polite">
        {!from ? 'בחירת היום הראשון' : !to ? `מ-${dateHe(from)} · עכשיו בוחרים את היום האחרון` : `${dateHe(from)} עד ${dateHe(to)}`}
      </p>
      <button className="btn primary block" disabled={!from} onClick={() => onDone([from, to ?? from])}>
        {from && to ? `שמירת מועד: ${dateHe(from)}–${dateHe(to)}` : from ? `שמירת מועד: ${dateHe(from)}` : 'שמירת מועד'}
      </button>
    </div>
  );
}

export function Toast({ text }) {
  return text ? <div className="toast" role="status">{text}</div> : null;
}
