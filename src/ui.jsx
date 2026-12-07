import { useEffect, useRef, useState } from 'react';
import { PICKUP_WINDOWS } from './data.js';
import { addDays, pickupDays } from './rules.js';

export const ils = n => `${n} ₪`;
export const count = n => n === 1 ? 'פריט אחד' : `${n} פריטים`;
export const timeHe = d => d.toLocaleString('he-IL', { weekday: 'short', day: 'numeric', month: 'numeric', hour: '2-digit', minute: '2-digit' });
export const dateHe = d => d.toLocaleDateString('he-IL', { weekday: 'short', day: 'numeric', month: 'numeric' });
export const asset = p => import.meta.env.BASE_URL + p;

const PATHS = {
  menu: 'M4 7h16M4 12h16M4 17h16',
  user: 'M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8Zm-7 8a7 7 0 0 1 14 0',
  bell: 'M18 8a6 6 0 0 0-12 0c0 6-2 6-2 8h16c0-2-2-2-2-8m-8 11a2 2 0 0 0 4 0',
  bag: 'M6 8h12l-1 12H7L6 8Zm3 0a3 3 0 0 1 6 0',
  heart: 'M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.6-7 10-7 10Z',
  back: 'M9 6l6 6-6 6',
  next: 'M15 6l-6 6 6 6',
  down: 'M6 9l6 6 6-6',
  plus: 'M12 5v14M5 12h14',
  info: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18ZM12 11v5m0-8h.01',
  box: 'M4 8l8-4 8 4v8l-8 4-8-4V8Zm0 0l8 4 8-4M12 12v8',
  clock: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18Zm0-13v4l3 2',
  scan: 'M4 8V5h3m10 0h3v3M4 16v3h3m10 0h3v-3M8 9v6m3-6v6m3-6v6m3-6v6',
  return: 'M9 14l-4-4 4-4M5 10h9a5 5 0 0 1 0 10h-3',
  list: 'M8 7h12M8 12h12M8 17h12M4 7h.01M4 12h.01M4 17h.01',
  help: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18Zm-2.5-11.5a2.5 2.5 0 1 1 3.5 2.3c-.6.3-1 .8-1 1.5V14m0 3h.01',
  card: 'M3 6h18v12H3V6Zm0 4h18',
  pin: 'M12 21s-6-5.5-6-11a6 6 0 0 1 12 0c0 5.5-6 11-6 11Zm0-9a2 2 0 1 0 0-4 2 2 0 0 0 0 4Z',
  logout: 'M15 4h4v16h-4M10 8l-4 4 4 4M6 12h10',
  truck: 'M3 7h11v9H3V7Zm11 3h4l3 3v3h-7v-6ZM7 19a2 2 0 1 0 0-4 2 2 0 0 0 0 4Zm10 0a2 2 0 1 0 0-4 2 2 0 0 0 0 4Z',
  store: 'M4 10h16v10H4V10Zm-1-5h18l-1 5H4L3 5Zm7 9h4v6h-4v-6Z',
  calendar: 'M4 6h16v14H4V6Zm0 4h16M8 3v4M16 3v4',
  phone: 'M5 4h4l2 5-2.5 1.5a11 11 0 0 0 5 5L15 13l5 2v4a2 2 0 0 1-2 2A16 16 0 0 1 3 6a2 2 0 0 1 2-2Z',
  mail: 'M3 6h18v12H3V6Zm0 0l9 7 9-7',
  check: 'M5 12l4 4 10-10',
  warning: 'M12 4 2.5 20h19L12 4Zm0 6v4.5m0 3h.01',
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
export function Header({ title, onBack, onHome, crumbs, at = crumbs?.length - 1, action }) {
  return (
    <header className="header">
      <div className="header-row">
        <button className="icon-btn" onClick={onBack} aria-label="חזרה"><Icon name="back" /></button>
        <h1 className="header-title">{title}</h1>
        {action}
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

export function Sheet({ title, onClose, children, className = '' }) {
  const dialog = useRef(null);
  useEffect(() => {
    const element = dialog.current;
    // A modal dialog is laid out against the viewport. Cover only the interface it belongs to
    // (the phone or the station), so in #both it opens over the right side.
    const frame = element.parentElement.closest('.phone, .worker');
    const place = () => {
      if (!frame) return;
      const r = frame.getBoundingClientRect();
      Object.assign(element.style, { left: `${r.left}px`, top: `${r.top}px`, width: `${r.width}px`, height: `${r.height}px` });
    };
    place();
    element.showModal();
    // A confirm sheet can mark its main button, so Enter confirms (keyboard flow at the station).
    element.querySelector('[data-autofocus]')?.focus();
    window.addEventListener('resize', place);
    window.addEventListener('scroll', place, true);
    return () => {
      window.removeEventListener('resize', place);
      window.removeEventListener('scroll', place, true);
      if (element.open) element.close();
    };
  }, []);

  return (
    <dialog ref={dialog} className={`sheet ${className}`} aria-labelledby="sheet-title"
      onCancel={event => { event.preventDefault(); onClose(); }}
      onClick={event => { if (event.target === event.currentTarget) onClose(); }}>
      <div className="sheet-panel">
        <div className="sheet-head">
          <h2 id="sheet-title">{title}</h2>
          <button className="icon-btn" onClick={onClose} aria-label="סגירה"><Icon name="close" /></button>
        </div>
        {children}
      </div>
    </dialog>
  );
}

const WEEK = ['א׳', 'ב׳', 'ג׳', 'ד׳', 'ה׳', 'ו׳', 'ש׳'];

export function PickupPicker({ today, value, onDone }) {
  const allowed = pickupDays(today).map(day => day.getTime());
  const [day, setDay] = useState(() => allowed.includes(value?.day.getTime()) ? value.day : null);
  const [window, setWindow] = useState(() => day ? value.window : null);
  const first = addDays(today, -today.getDay());
  const cells = Array.from({ length: 21 }, (_, i) => addDays(first, i));
  return (
    <div>
      <p className="muted">בחרו יום זמין ואת שעות האיסוף שמתאימות לכם.</p>
      <div className="cal-grid" role="group" aria-label="יום איסוף">
        {WEEK.map(w => <div key={w} className="cal-head" aria-hidden="true">{w}</div>)}
        {cells.map(date => {
          const selected = date.getTime() === day?.getTime();
          return (
            <button key={date.getTime()} className={selected ? 'cal-day edge' : 'cal-day'}
              disabled={!allowed.includes(date.getTime())} aria-pressed={selected}
              aria-label={dateHe(date)} onClick={() => { if (!selected) { setDay(date); setWindow(null); } }}>
              {date.getDate()}
              {(date.getDate() === 1 || date === cells[0]) && <small>{date.toLocaleDateString('he-IL', { month: 'short' })}</small>}
            </button>
          );
        })}
      </div>
      {day && <fieldset className="choices"><legend>חלון שעות ליום {dateHe(day)}</legend>
        {PICKUP_WINDOWS.map(slot => <label key={slot} className="radio">
          <input type="radio" name="pickup-window" checked={window === slot} onChange={() => setWindow(slot)} /><bdi>{slot}</bdi>
        </label>)}
      </fieldset>}
      <button className="btn primary block" disabled={!day || !window} onClick={() => onDone({ day, window })}>שמירת מועד איסוף</button>
    </div>
  );
}

export function Toast({ text }) {
  return text ? <div className="toast" role="status">{text}</div> : null;
}
