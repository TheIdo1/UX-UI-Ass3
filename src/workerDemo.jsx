import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { CORRECTION_REASONS, DELAY_REASONS, ISSUES, issueText, POLICY, STATION } from './data.js';
import {
  addBusinessDays, canRefund, correctionRoom, correctionTotal, groupItems, isApproved, isOverdue, isStoreFault,
  reasonLabel, settle,
} from './rules.js';
import { stages } from './returnStatus.jsx';
import { Icon, Img, Sheet, count, dateHe, ils, timeHe } from './ui.jsx';

const FILTERS = [
  { id: 'all', label: 'הכל', test: () => true },
  { id: 'handoff', label: 'ממתין למסירה', test: r => !r.cancelled && r.step === 0 },
  { id: 'intake', label: 'לקליטה', test: r => !r.cancelled && r.step === 1 },
  { id: 'inspect', label: 'לבדיקה', test: r => !r.cancelled && r.step === 2 },
  { id: 'refund', label: 'לאישור זיכוי', test: r => !r.cancelled && r.step === 3 },
  { id: 'delayed', label: 'מתעכב', test: r => !r.cancelled && !!r.delay },
  { id: 'done', label: 'הושלם', test: r => !r.cancelled && r.step === 4 },
  { id: 'cancelled', label: 'בוטל', test: r => !!r.cancelled },
];

// Queue groups, in workflow order. Inside a group, the newest request is first.
const GROUPS = FILTERS.filter(f => ['handoff', 'intake', 'inspect', 'refund', 'done', 'cancelled'].includes(f.id));

// Keyboard shortcuts for daily users. Keys are matched by physical position (event.code), so they also work
// with the Hebrew layout. Buttons opt in with data-shortcut; the handler clicks them, so validation still runs.
const SHORTCUTS = [
  { keys: ['/'], text: 'מעבר לשדה הסריקה וההקלדה' },
  { keys: ['S'], text: 'סמלץ קריאת ברקוד' },
  { keys: ['↓', '↑'], text: 'הבקשה הבאה או הקודמת בתור' },
  { keys: ['1–8'], text: 'סינון התור לפי שלב, לפי סדר הכפתורים' },
  { keys: ['Enter'], text: 'הפעולה הראשית של השלב. נפתחת חלונית אישור, ו־Enter נוסף מאשר. בחלונית ביצוע זיכוי, Enter חוזר לסיכום' },
  { keys: ['A'], text: 'סימון הכל כהתקבל, בשלב הקליטה' },
  { keys: ['D'], text: 'סימון עיכוב, או חזרה לטיפול רגיל' },
  { keys: ['B'], text: 'חזרה לשלב קודם' },
  { keys: ['Ctrl+Z'], text: 'חזרה למקום הקודם: לשלב שהושלם לפני כן (בחלונית אישור), או לבקשה או למסך הראשי שמהם הגעתם' },
  { keys: ['Esc'], text: 'סגירת חלונית. בלי חלונית פתוחה: יציאה משדה, ואז חזרה למסך הראשי (כמו לחיצה על DF)' },
  { keys: ['?'], text: 'הצגת רשימת הקיצורים' },
];
const CODE_TO_SHORTCUT = { KeyS: 's', KeyA: 'a', KeyD: 'd', KeyB: 'b' };

const names = items => items.map(item => item.name).join(', ');
const sumNet = rows => rows.reduce((sum, row) => sum + Math.round(row.net * 100), 0) / 100;
const methodText = ret => ret.method === 'courier' ? 'איסוף בשליח' : 'מסירה בחנות';
const fullName = ret => `${ret.customer.first} ${ret.customer.last}`;
const shortDate = d => d.toLocaleDateString('he-IL', { day: 'numeric', month: 'numeric' });
const daysAgo = (date, today) => {
  const days = Math.round((today - new Date(date).setHours(0, 0, 0, 0)) / 86_400_000);
  return ['היום', 'אתמול', 'לפני יומיים'][days] ?? `לפני ${days} ימים`;
};
// One line per payment card. When the request spans several cards, each line names the orders it paid for.
const payments = ret => {
  const cards = {};
  for (const [orderId, lines] of groupItems(ret.items)) (cards[lines[0].card] ??= []).push(orderId);
  const several = Object.keys(cards).length > 1;
  return Object.entries(cards).map(([card, orders]) => (
    <li key={card}><Icon name="card" size={18} />
      <span>שולמה בכרטיס שמסתיים ב־<bdi>{card}</bdi>{several && <> · הזמנה <bdi>{orders.join(', ')}</bdi></>}</span>
    </li>
  ));
};
// A stage reports whether it holds marks that were not saved yet, so switching to another request can ask first.
const useUnsaved = (markDirty, dirty) => useEffect(() => {
  markDirty(dirty);
  return () => markDirty(false);
}, [dirty]);
const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));
// The worker's task at each step. Going back to step N means redoing this task.
const taskName = (ret, step) => [ret.method === 'courier' ? 'אישור האיסוף' : 'מסירה בקופה', 'קליטת הפריטים', 'בדיקת הפריטים', 'בדיקה לפני הזיכוי'][step];

// Operational wording for the worker (queue and case chips).
function workLabel(ret) {
  if (ret.cancelled) return 'בוטלה באפליקציה';
  return [
    ret.method === 'courier' ? 'ממתין לאיסוף שליח' : 'ממתין למסירה בחנות',
    'ממתין לקליטה', 'ממתין לבדיקה',
    settle(ret).length ? 'ממתין לאישור זיכוי' : 'ממתין לסגירה',
    'הטיפול הסתיים',
  ][ret.step];
}

const tone = ret => ret.cancelled ? 'cancelled' : isOverdue(ret) ? 'alert' : ret.delay ? 'warn' : ret.step === 4 ? 'done' : '';

function timing(ret) {
  if (ret.cancelled) return `בוטלה ${timeHe(ret.cancelledAt)}`;
  if (isOverdue(ret)) return 'מעל 24 שעות מהקליטה';
  if (ret.delay) return `מתעכב · צפי ${dateHe(ret.delay.until)}`;
  if (ret.step === 0) return ret.method === 'courier' ? `איסוף ${dateHe(ret.pickup.day)} · ${ret.pickup.window}` : 'הלקוח יגיע לקופה';
  if (ret.step === 4) return ret.refundedAt ? `זוכה ${dateHe(ret.refundedAt)}` : 'נסגרה';
  if (ret.eta) return `צפי זיכוי ${dateHe(ret.eta)}`;
  return ret.handedAt ? `${ret.method === 'courier' ? 'נאסף' : 'נמסר'} ${timeHe(ret.handedAt)}` : '';
}

// What a scanner can read right now: the barcode on the phone of a customer at the counter (store, before
// handoff), or the return label on a package waiting for intake. Prefer one that is not already open.
function scanTarget(returns, selected) {
  const ready = returns.filter(r => !r.cancelled && ((r.step === 0 && r.method === 'store') || r.step === 1))
    .sort((a, b) => a.step - b.step || b.created - a.created);
  return ready.find(r => r.id !== selected) ?? ready[0];
}

const STATION_SIZE = { width: 1440, height: 900 };
// The station is a fixed 1440×900 screen. Scale it down to the room next to the phone (or the window).
function useFitScale(ref) {
  const [scale, setScale] = useState(1);
  useLayoutEffect(() => {
    const layout = ref.current.parentElement;
    const phone = layout.querySelector('.phone');
    // Measure against the window, not the layout: the layout itself grows with the station.
    function measure() {
      const page = getComputedStyle(layout.parentElement);
      const stacked = matchMedia('(max-width: 850px)').matches;
      const side = phone.hidden || stacked ? 0 : phone.offsetWidth + (parseFloat(getComputedStyle(layout).columnGap) || 0);
      const width = document.documentElement.clientWidth - parseFloat(page.paddingLeft) - parseFloat(page.paddingRight) - side;
      // The page is centered vertically, so take the nav's height inside the page, not the layout's position on screen.
      const above = layout.getBoundingClientRect().top - layout.parentElement.getBoundingClientRect().top;
      const height = stacked ? Infinity : window.innerHeight - above - parseFloat(page.paddingBottom);
      setScale(Math.min(1, width / STATION_SIZE.width, height / STATION_SIZE.height));
    }
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(phone);
    window.addEventListener('resize', measure);
    return () => { observer.disconnect(); window.removeEventListener('resize', measure); };
  }, [ref]);
  return scale;
}

export function WorkerDemo({ returns, onAction, today }) {
  const [query, setQuery] = useState('');
  const [miss, setMiss] = useState('');
  const [scan, setScan] = useState({ state: 'idle' });
  const [selected, setSelected] = useState(null);
  const [filter, setFilter] = useState('all');
  const fit = useRef(null);
  const scale = useFitScale(fit);
  const ret = returns.find(entry => entry.id === selected);
  const active = FILTERS.find(f => f.id === filter);
  const groups = GROUPS.map(group => ({
    ...group, entries: returns.filter(r => active.test(r) && group.test(r)).sort((a, b) => b.created - a.created),
  })).filter(group => group.entries.length);
  const queue = groups.flatMap(group => group.entries);
  const station = useRef(null);
  const scanField = useRef(null);
  const [showKeys, setShowKeys] = useState(false);
  const [leaving, setLeaving] = useState(false);
  // Unsaved marks in the open request; switching to another request asks before dropping them.
  const [dirty, setDirty] = useState(false);
  const [switchTo, setSwitchTo] = useState(null);

  // Ctrl+Z trail: where the worker came from. { id } is a request (null = station home); { id, step } is a stage
  // completed in that request. Moving records the place left; stepping back with Ctrl+Z takes it off instead.
  const trail = useRef([]);
  const [undoTo, setUndoTo] = useState(null);
  const record = undo => (undo ? trail.current.pop() : trail.current.push({ id: selected }));
  const seen = useRef({ id: null, step: null });
  useEffect(() => {
    const { id, step } = seen.current;
    if (ret && ret.id === id && ret.step > step) trail.current.push({ id, step });
    // Going back a stage (by Ctrl+Z or the button) uses up the stages after it.
    if (ret && ret.id === id && ret.step < step) trail.current = trail.current.filter(e => !(e.id === id && e.step >= ret.step));
    seen.current = { id: ret?.id ?? null, step: ret?.step ?? null };
  }, [ret?.id, ret?.step]);

  function select(id, undo = false) {
    if (id !== selected) record(undo);
    setSwitchTo(null);
    setSelected(id);
    setMiss('');
  }
  const requestSelect = (id, undo = false) => (dirty && id !== selected ? setSwitchTo({ id, undo }) : select(id, undo));

  // The station's main screen: no open request, full queue, clean search. Reached by DF, Esc or ✕.
  function goHome(undo = false) {
    if (selected !== null) record(undo);
    setLeaving(false);
    setSelected(null);
    setFilter('all');
    setQuery('');
    setMiss('');
    setScan({ state: 'idle' });
  }
  // Ask only when the open request holds marks that were not saved yet, like switching requests.
  const requestHome = (undo = false) => (dirty ? setLeaving({ undo }) : goHome(undo));

  // Ctrl+Z: back to the stage completed last (through the usual back-stage popup), or else to the request or home
  // screen the worker came from. A stage that can no longer be reopened (refund made, request cancelled) is skipped.
  function undo() {
    const list = trail.current;
    while (list.length) {
      const last = list[list.length - 1];
      if (last.step === undefined) return last.id === null ? requestHome(true) : requestSelect(last.id, true);
      if (ret?.id === last.id && !ret.cancelled && !ret.refunded && last.step < ret.step) return setUndoTo(last.step);
      list.pop();
    }
  }

  // Always read the latest state from the listener without re-subscribing every render.
  const onKey = useRef(null);
  onKey.current = event => {
    const root = station.current;
    if (event.defaultPrevented || event.altKey) return;
    if (event.target.closest?.('.phone') || document.querySelector('dialog[open]')) return;
    const typing = event.target.closest?.('input, select, textarea');
    if (typing) {
      if (event.key === 'Escape') typing.blur();
      return; // in a field, Ctrl+Z keeps undoing the typing
    }
    if (event.ctrlKey || event.metaKey) {
      if (event.code === 'KeyZ' && !event.shiftKey) {
        event.preventDefault();
        undo();
      }
      return;
    }
    const press = name => root.querySelector(`[data-shortcut="${name}"]:not(:disabled)`)?.click();
    const index = queue.findIndex(entry => entry.id === selected);
    let handled = true;
    if ((event.code === 'Slash' && event.shiftKey) || event.key === '?') setShowKeys(true);
    else if (event.code === 'Slash') scanField.current.focus();
    else if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      const next = queue[index === -1 ? 0 : Math.min(queue.length - 1, Math.max(0, index + (event.key === 'ArrowDown' ? 1 : -1)))];
      if (next) requestSelect(next.id);
    } else if (/^Digit[1-8]$/.test(event.code)) setFilter(FILTERS[Number(event.code.slice(5)) - 1].id);
    else if (event.key === 'Enter') {
      // A focused button (other than a queue row) keeps its native Enter.
      if (event.target.closest?.('button, a, summary, label') && !event.target.closest('.queue-row')) return;
      press('enter');
    } else if (event.key === 'Escape') requestHome();
    else if (CODE_TO_SHORTCUT[event.code] && !event.shiftKey) press(CODE_TO_SHORTCUT[event.code]);
    else handled = false;
    if (handled) event.preventDefault();
  };
  useEffect(() => {
    const listener = event => onKey.current(event);
    window.addEventListener('keydown', listener);
    return () => window.removeEventListener('keydown', listener);
  }, []);

  function open(found) {
    setQuery('');
    scanField.current.blur(); // hand the keyboard to the case, so Enter runs the stage action
    if (!active.test(found)) setFilter('all');
    requestSelect(found.id);
  }
  // A keyboard-style scanner types the ID and presses Enter. Accept R-5101, r5101 or just 5101.
  function find(event) {
    event.preventDefault();
    const typed = query.trim();
    if (!typed) return;
    const digits = typed.toUpperCase().replace(/\s/g, '').match(/^R?-?(\d+)$/);
    const found = digits && returns.find(entry => entry.id === `R-${digits[1]}`);
    setScan({ state: 'idle' });
    if (!found) {
      setMiss(typed);
      return;
    }
    open(found);
  }
  // Demo stand-in for the hardware scanner: it "reads" the next barcode in the workflow and types it, like the real one.
  async function simulateScan() {
    const target = scanTarget(returns, selected);
    setMiss('');
    if (!target) {
      setScan({ state: 'none' });
      return;
    }
    setScan({ state: 'reading' });
    for (let i = 1; i <= target.id.length; i++) {
      setQuery(target.id.slice(0, i));
      await sleep(45);
    }
    setScan({ state: 'read', id: target.id, source: target.step === 0 ? 'מהטלפון של הלקוח' : 'מתווית החבילה' });
    open(target);
  }

  const help = miss ? <>לא נמצאה החזרה <bdi>{miss}</bdi>. הקלידו את המספר שמתחת לברקוד בטלפון של הלקוח (לדוגמה 5101), או בחרו מהתור.</>
    : scan.state === 'none' ? 'אין כרגע ברקוד לסריקה: אין לקוח שממתין בקופה ואין חבילה שממתינה לקליטה.'
    : scan.state === 'read' ? <>נסרק ברקוד <bdi>{scan.id}</bdi> {scan.source}. הבקשה נפתחה.</>
    : 'הברקוד לא נקרא? הקלידו את הספרות שמתחת לברקוד ולחצו Enter.';

  return (
    <div className="worker-fit" ref={fit} style={{ width: STATION_SIZE.width * scale, height: STATION_SIZE.height * scale }}>
    <section className="worker" ref={station} aria-label="מרכז ההחזרות" dir="rtl" style={{ transform: `scale(${scale})` }}>
      <header className="worker-header">
        <div className="worker-brand">
          <button className="logo" onClick={() => requestHome()} aria-label="DF, חזרה למסך הראשי של העמדה" aria-keyshortcuts="Escape" title="למסך הראשי (Esc)">DF</button>
          <div><h1>מרכז ההחזרות</h1><span>{STATION.name} · {STATION.worker}</span></div>
        </div>
        <form className="worker-search" onSubmit={find} role="search">
          <label htmlFor="worker-scan">סריקה או הקלדה של מספר החזרה</label>
          <div className="worker-search-row">
            <input id="worker-scan" ref={scanField} autoFocus value={query} placeholder={'לדוגמה ⁦R-4167⁩ או ⁦4167⁩'} autoComplete="off"
              aria-describedby="scan-help" aria-invalid={!!miss} readOnly={scan.state === 'reading'}
              onChange={e => { setQuery(e.target.value); setMiss(''); setScan({ state: 'idle' }); }} />
            <button className="btn primary" disabled={!query.trim() || scan.state === 'reading'}><Icon name="search" size={20} />איתור</button>
            <button type="button" className="btn scan-sim" onClick={simulateScan} disabled={scan.state === 'reading'}
              data-shortcut="s" aria-keyshortcuts="S" title="קיצור: S">
              <Icon name="scan" size={20} />{scan.state === 'reading' ? 'קורא ברקוד…' : 'סמלץ קריאת ברקוד'}
            </button>
          </div>
          <p id="scan-help" className={miss || scan.state === 'none' ? 'scan-miss' : 'scan-help'}
            role={miss || scan.state === 'none' ? 'alert' : 'status'}>{help}</p>
        </form>
        <button className="icon-btn keys-btn" onClick={() => setShowKeys(true)} aria-label="קיצורי מקלדת" aria-keyshortcuts="Shift+/" title="קיצורי מקלדת (?)">
          <Icon name="info" />
        </button>
      </header>
      {leaving && ret && <Sheet className="desk" title={`לצאת מהבקשה ${ret.id}?`} onClose={() => setLeaving(false)}>
        <p>יש שינויים שלא נשמרו בבקשה <bdi>{ret.id}</bdi>{ret.step < 4 && <> בשלב ״{taskName(ret, ret.step)}״</>}. אם תצאו למסך הראשי, השינויים יימחקו.</p>
        <p className="muted">מה שכבר אושר נשמר, והבקשה נשארת בתור להמשך טיפול.</p>
        <div className="stage-actions">
          <button className="btn secondary" onClick={() => goHome(leaving.undo)}>יציאה למסך הראשי</button>
          <button className="btn primary" data-autofocus onClick={() => setLeaving(false)}>המשך בטיפול</button>
        </div>
      </Sheet>}
      {switchTo && ret && <Sheet className="desk" title={`לעבור לבקשה ${switchTo.id}?`} onClose={() => setSwitchTo(null)}>
        <p>יש שינויים שלא נשמרו בבקשה <bdi>{ret.id}</bdi>{ret.step < 4 && <> בשלב ״{taskName(ret, ret.step)}״</>}. אם תעברו לבקשה <bdi>{switchTo.id}</bdi>, השינויים יימחקו.</p>
        <p className="muted">כדי לשמור אותם, הישארו בבקשה ולחצו על הכפתור הראשי של השלב.</p>
        <div className="stage-actions">
          <button className="btn secondary" onClick={() => select(switchTo.id, switchTo.undo)}>מעבר בלי לשמור</button>
          <button className="btn primary" data-autofocus onClick={() => { setSwitchTo(null); setScan({ state: 'idle' }); }}>המשך בבקשה {ret.id}</button>
        </div>
      </Sheet>}
      {undoTo !== null && ret && <BackSheet ret={ret} initial={undoTo} onClose={() => setUndoTo(null)}
        act={(patch, text, event) => onAction(ret.id, ret.step, patch, text, event)} />}
      {showKeys && <Sheet className="desk" title="קיצורי מקלדת" onClose={() => setShowKeys(false)}>
        <p className="muted">הקיצורים פועלים כשהמיקוד אינו בשדה הקלדה. אחרי סריקה או איתור, המיקוד עובר לבקשה.</p>
        <table className="keys-table">
          <tbody>{SHORTCUTS.map(row => (
            <tr key={row.text}><th>{row.keys.map((key, i) => <span key={key}>{i > 0 && ' / '}<kbd>{key}</kbd></span>)}</th><td>{row.text}</td></tr>
          ))}</tbody>
        </table>
        <div className="stage-actions"><button className="btn primary" data-autofocus onClick={() => setShowKeys(false)}>הבנתי</button></div>
      </Sheet>}
      <div className="worker-layout">
        <aside className="worker-queue" aria-label="תור החזרות">
          <h2>תור החזרות <span className="queue-sort">לפי שלב, ובכל שלב לפי תאריך פתיחה (החדשה למעלה)</span></h2>
          <div className="filters" role="group" aria-label="סינון לפי שלב">
            {FILTERS.map(f => (
              <button key={f.id} className="filter" aria-pressed={filter === f.id} onClick={() => setFilter(f.id)}>
                {f.label}<span className="count">{returns.filter(f.test).length}</span>
              </button>
            ))}
          </div>
          {groups.length ? groups.map(group => (
            <section key={group.id} className="queue-group" aria-labelledby={`group-${group.id}`}>
              <h3 id={`group-${group.id}`}>{group.label}<span className="count">{group.entries.length}</span></h3>
              <ul className="queue-list">
            {group.entries.map(entry => (
              <li key={entry.id}>
                <button className="queue-row" aria-current={entry.id === selected ? 'true' : undefined}
                  onClick={() => requestSelect(entry.id)}>
                  <span className="queue-top">
                    <span><strong><bdi>{entry.id}</bdi></strong> <span className="queue-date">נפתחה {shortDate(entry.created)}</span></span>
                    <span className={`stage-chip ${tone(entry)}`}>{workLabel(entry)}</span>
                  </span>
                  <span className="queue-mid">
                    {fullName(entry)} · <Icon name={entry.method === 'courier' ? 'truck' : 'store'} size={16} />{methodText(entry)} · {count(entry.items.length)}
                  </span>
                  <span className={`queue-time ${isOverdue(entry) ? 'alert' : entry.delay && !entry.cancelled ? 'warn' : ''}`}>{timing(entry)}</span>
                </button>
              </li>
            ))}
              </ul>
            </section>
          )) : <p className="muted queue-empty">אין בקשות בסינון ״{active.label}״.</p>}
        </aside>
        {ret ? <Case key={ret.id} ret={ret} onAction={onAction} today={today} onClose={() => requestHome()} markDirty={setDirty} /> : (
          <div className="worker-card case-empty">
            <Icon name="box" size={40} />
            <h2>אין בקשה פתוחה</h2>
            <p>סרקו את הברקוד מהטלפון של הלקוח או מתווית החבילה, או בחרו בקשה מהתור.</p>
            <p className="muted">בתור: בקשות שנקלטו לפני יותר מ־24 שעות ולא נבדקו מסומנות באדום, ובקשות מתעכבות בכתום.</p>
          </div>
        )}
      </div>
    </section>
    </div>
  );
}

function Case({ ret, onAction, today, onClose, markDirty }) {
  // `event` posts a notification to the customer's phone (see returnState.js).
  const act = (patch, text, event) => onAction(ret.id, ret.step, patch, text, event);
  // One confirmation dialog for every move to the next stage (H5): { title, body, ok, run }.
  const [ask, setAsk] = useState(null);
  const [sheet, setSheet] = useState(null);
  const live = !ret.cancelled;
  const canDelay = live && ret.step > 0 && ret.step < 4;
  const canBack = live && ret.step > 0 && !ret.refunded;
  const back = target => setSheet({ type: 'back', target });
  const stage = { ret, act, ask: setAsk, today, markDirty };
  return (
    <article className="worker-card" aria-labelledby="case-title">
      <header className="case-head">
        <div className="case-title-row">
          <h2 id="case-title">החזרה <bdi>{ret.id}</bdi> <span className={`stage-chip ${tone(ret)}`}>{workLabel(ret)}</span></h2>
          {canDelay && (ret.delay
            ? <button className="btn secondary small" data-shortcut="d" aria-keyshortcuts="D" title="קיצור: D" onClick={() => act(r => r.delay && { delay: null }, 'הבקשה חזרה לטיפול רגיל', 'resumed')}>חזרה לטיפול רגיל</button>
            : <button className="btn secondary small" data-shortcut="d" aria-keyshortcuts="D" title="קיצור: D" onClick={() => setSheet({ type: 'delay' })}><Icon name="clock" size={18} />סימון עיכוב ועדכון צפי</button>)}
          <button className="icon-btn case-close" onClick={onClose} aria-label="סגירת הבקשה וחזרה למסך הראשי"><Icon name="close" /></button>
        </div>
        <div className="case-info">
          <section className="info-card" aria-labelledby="info-personal">
            <h3 id="info-personal">פרטים אישיים</h3>
            <ul>
              <li><Icon name="user" size={18} /><span className="sr">שם: </span>{fullName(ret)}</li>
              <li><Icon name="phone" size={18} /><span className="sr">טלפון: </span><bdi>{ret.customer.phone}</bdi></li>
              <li><Icon name="mail" size={18} /><span className="sr">אימייל: </span><bdi>{ret.customer.email}</bdi></li>
            </ul>
          </section>
          <div className="info-side">
            <div className="case-method">
              <Icon name={ret.method === 'courier' ? 'truck' : 'store'} />
              <span><strong>{methodText(ret)}</strong>
                <span className="muted block">{ret.method === 'courier' ? <>{dateHe(ret.pickup.day)} · <bdi>{ret.pickup.window}</bdi></> : POLICY.store.name}</span>
              </span>
            </div>
            <section className="info-card" aria-labelledby="info-return">
              <h3 id="info-return">פרטי ההחזרה</h3>
              <ul>
                <li><Icon name="return" size={18} />מספר החזרה <bdi>{ret.id}</bdi></li>
                <li><Icon name="calendar" size={18} />נפתחה {timeHe(ret.created)} · {daysAgo(ret.created, today)}</li>
                {payments(ret)}
              </ul>
            </section>
          </div>
        </div>
      </header>
      {ret.cancelled ? <>
        <div className="notice cancelled" role="status">
          <strong>הבקשה בוטלה באפליקציה {timeHe(ret.cancelledAt)}</strong>
          <span>אין לקלוט או לזכות את הבקשה. אם הפריטים הגיעו בכל זאת, החזירו אותם ללקוח.</span>
        </div>
        <Items items={ret.items} render={item => <ItemRow key={item.key} item={item} />} />
      </> : <>
        <div className="stepper-bar">
          {canBack && <button className="btn secondary small" onClick={() => back(ret.step - 1)}
            data-shortcut="b" aria-keyshortcuts="B" title="קיצור: B"><Icon name="back" size={18} />חזרה לשלב קודם</button>}
          <Stepper ret={ret} />
        </div>
        <DelayStatus ret={ret} />
        {ret.step === 0 && <Handoff {...stage} />}
        {ret.step === 1 && <Intake {...stage} />}
        {ret.step === 2 && <Inspection {...stage} />}
        {ret.step === 3 && <Review {...stage} />}
        {ret.step === 4 && <Done {...stage} />}
      </>}
      <details className="case-log">
        <summary>היסטוריית טיפול ({ret.log?.length ?? 0})</summary>
        <ol>{[...(ret.log ?? [])].reverse().map((entry, i) => <li key={i}><time>{timeHe(entry.at)}</time>{entry.text}</li>)}</ol>
      </details>
      {ask && <Sheet className="desk" title={ask.title} onClose={() => setAsk(null)}>
        {ask.body}
        <div className="stage-actions">
          <button className="btn secondary" onClick={() => setAsk(null)}>חזרה</button>
          <button className="btn primary" data-autofocus onClick={() => { setAsk(null); ask.run(); }}>{ask.ok}</button>
        </div>
      </Sheet>}
      {sheet?.type === 'delay' && <DelaySheet ret={ret} act={act} today={today} onClose={() => setSheet(null)} />}
      {sheet?.type === 'back' && <BackSheet ret={ret} act={act} initial={sheet.target} onClose={() => setSheet(null)} />}
    </article>
  );
}

// Any earlier stage can be reopened until money has moved (H3). Marks already made stay as defaults.
function BackSheet({ ret, act, initial, onClose }) {
  const [target, setTarget] = useState(initial);
  const steps = [...Array(ret.step).keys()];
  function confirm() {
    onClose();
    act(r => !r.refunded && r.step > target && {
      step: target, refundedAt: null,
      ...(target < 2 && { receivedAt: null, eta: null }),
      ...(target < 1 && { handedAt: null }),
    }, `הבקשה הוחזרה לשלב ״${taskName(ret, target)}״`);
  }
  return (
    <Sheet className="desk" title="חזרה לשלב קודם" onClose={onClose}>
      <p>עוד לא בוצע זיכוי, ולכן אפשר לחזור לשלב קודם ולתקן. הסימונים שכבר נעשו נשמרים, ואפשר לשנות אותם.</p>
      <fieldset className="choices">
        <legend>לאיזה שלב לחזור?</legend>
        {steps.map(step => (
          <label key={step} className="radio">
            <input type="radio" name="back-step" checked={target === step} onChange={() => setTarget(step)} />{taskName(ret, step)}
          </label>
        ))}
      </fieldset>
      {target === 0 && <p className="notice">{ret.method === 'courier' ? 'אישור האיסוף יבוטל' : 'אישור המסירה בקופה יבוטל'}, והבקשה תחזור ל״{workLabel({ ...ret, step: 0 })}״. הלקוח יוכל שוב לבטל אותה באפליקציה.</p>}
      <div className="stage-actions">
        <button className="btn secondary" onClick={onClose}>ביטול</button>
        <button className="btn primary" data-autofocus onClick={confirm}>חזרה לשלב קודם</button>
      </div>
    </Sheet>
  );
}

// A reached stage reads in the past tense, as on the phone timeline. A stage still ahead says what it waits for.
// The phone's first stage (״אושרה״) is left out: the station only ever sees requests the customer already confirmed.
const pendingStages = ret => [
  ret.method === 'courier' ? 'ממתין לאישור שליח' : 'ממתין למסירה בחנות',
  'ממתין לקליטה', 'ממתין לבדיקה',
  ret.items.some(item => item.outcome === 'refund') ? 'ממתין לזיכוי' : 'ממתין לסגירה',
];

function Stepper({ ret }) {
  const pending = pendingStages(ret);
  return (
    <ol className="stepper" aria-label="שלבי הבקשה">
      {stages(ret).slice(1).map((done, i) => {
        // Station stage i is reached once ret.step is past it (step 1 = handed over, … step 4 = finished).
        const state = i < ret.step ? 'done' : i === ret.step ? 'now' : 'later';
        const stage = state === 'done' ? done : pending[i];
        return <li key={stage} className={state} aria-current={state === 'now' ? 'step' : undefined}>
          <span className="dot" aria-hidden="true">{state === 'done' ? <Icon name="check" size={14} /> : i + 1}</span>{stage}
        </li>;
      })}
    </ol>
  );
}

const Items = ({ items, render }) => groupItems(items).map(([orderId, lines]) => (
  <section key={orderId} className="case-order">
    <h3>הזמנה <bdi>{orderId}</bdi></h3>
    <ul className="case-items">{lines.map(render)}</ul>
  </section>
));

function ItemRow({ item, children, note }) {
  return (
    <li className="case-item">
      <Img src={item.img} className="case-img" />
      <div className="case-item-text">
        <strong>{item.name}</strong>
        <span className="muted">{item.variant} · {ils(item.price)}</span>
        <span>סיבת הלקוח: {reasonLabel(item)}{isStoreFault([item]) && <span className="tag">באחריות החנות</span>}</span>
        <span>מבוקש: <b>{item.outcome === 'exchange' ? `החלפה למידה ${item.size}` : 'זיכוי כספי'}</b></span>
        {note}
      </div>
      {children && <div className="case-item-action">{children}</div>}
    </li>
  );
}

function Stage({ title, help, children, actions, error }) {
  return (
    <section className="stage">
      <h3 className="stage-title">{title}</h3>
      {help && <p className="stage-help"><Icon name="info" size={18} />{help}</p>}
      {children}
      {error && <p className="field-error" role="alert">{error}</p>}
      <div className="stage-actions">{actions}</div>
    </section>
  );
}

function Handoff({ ret, act, ask, markDirty }) {
  const courier = ret.method === 'courier';
  const exchanges = ret.items.filter(item => item.outcome === 'exchange');
  const [given, setGiven] = useState([]);
  useUnsaved(markDirty, given.length > 0);
  const [error, setError] = useState('');
  function confirm() {
    const left = exchanges.filter(item => !given.includes(item.key));
    if (left.length) {
      setError(`סמנו שהמידה החלופית נמסרה ללקוח עבור: ${names(left)}`);
      return;
    }
    ask({
      title: courier ? 'לאשר שהשליח אסף את הפריטים?' : 'לאשר את המסירה בקופה?',
      body: <>
        <p>{count(ret.items.length)} של {fullName(ret)}: {names(ret.items)}.</p>
        {exchanges.length > 0 && <p>מידה חלופית נמסרה: {exchanges.map(item => `${item.name} (מידה ${item.size})`).join(', ')}.</p>}
        <p className="muted">הבקשה תעבור לקליטה. הלקוח יקבל הודעה, ולא יוכל עוד לבטל את הבקשה באפליקציה.</p>
      </>,
      ok: courier ? 'אישור שהשליח אסף' : 'אישור מסירה בקופה',
      run: () => act({ step: 1, handedAt: new Date(), delay: null },
        (courier ? 'השליח אסף את הפריטים' : 'הפריטים נמסרו בקופה') + (exchanges.length ? ` · נמסרה מידה חלופית: ${names(exchanges)}` : ''),
        courier ? 'collected' : 'droppedOff'),
    });
  }
  return (
    <Stage title={courier ? 'אישור איסוף בשליח' : 'מסירה בקופה'} error={error}
      help={courier ? 'בדרך כלל השליח מאשר את האיסוף באפליקציה שלו. באב־הטיפוס מאשרים אותו כאן.'
        : <>ודאו שהמספר שמתחת לברקוד בטלפון של הלקוח הוא <bdi>{ret.id}</bdi> ושכל הפריטים ברשימה נמסרו.</>}
      actions={<button className="btn primary" data-shortcut="enter" aria-keyshortcuts="Enter" onClick={confirm}>{courier ? 'אישור שהשליח אסף' : 'אישור מסירה בקופה'}</button>}>
      <Items items={ret.items} render={item => (
        <ItemRow key={item.key} item={item}>
          {item.outcome === 'exchange' && <label className="radio">
            <input type="checkbox" checked={given.includes(item.key)}
              onChange={e => { setError(''); setGiven(g => e.target.checked ? [...g, item.key] : g.filter(k => k !== item.key)); }} />
            מסרתי מידה {item.size}
          </label>}
        </ItemRow>
      )} />
    </Stage>
  );
}

function Choice({ name, value, options, onChange, legend }) {
  return (
    <fieldset className="seg">
      <legend className="sr">{legend}</legend>
      {options.map(option => (
        <label key={option.label} className={option.bad ? 'bad' : ''}>
          <input type="radio" name={name} checked={value === option.value} onChange={() => onChange(option.value)} />
          {option.label}
        </label>
      ))}
    </fieldset>
  );
}

function Intake({ ret, act, today, ask, markDirty }) {
  const [marks, setMarks] = useState(() => Object.fromEntries(ret.items.map(item => [item.key, item.received ?? null])));
  useUnsaved(markDirty, ret.items.some(item => marks[item.key] !== (item.received ?? null)));
  const [error, setError] = useState('');
  const mark = (key, value) => { setMarks(m => ({ ...m, [key]: value })); setError(''); };
  function confirm() {
    const open = ret.items.filter(item => marks[item.key] === null);
    if (open.length) {
      setError(`סמנו ״התקבל״ או ״חסר״ עבור: ${names(open)}`);
      return;
    }
    const items = ret.items.map(item => ({ ...item, received: marks[item.key] }));
    const refundable = items.some(item => item.received && item.outcome !== 'exchange');
    const missing = items.filter(item => !item.received);
    ask({
      title: 'לסיים את הקליטה?',
      body: <>
        <p>נקלטו {items.length - missing.length} מתוך {count(items.length)}.</p>
        {missing.length > 0 && <p className="warn-text">חסר: {names(missing)}. לא ייכלל בזיכוי, והלקוח יקבל הודעה שהפריט לא התקבל.</p>}
        <p className="muted">קליטת החבילה תסתיים, והסטטוס יעבור ל״בדיקה״. לאחר העברה לסטטוס זה, יש 24 שעות בלבד לסיום בדיקת תקינות הפריטים.</p>
      </>,
      ok: 'סיום קליטת חבילה',
      run: () => act({ step: 2, items, receivedAt: new Date(), delay: null, eta: refundable ? addBusinessDays(today, POLICY.refundBusinessDays) : null },
        `נקלטו ${items.length - missing.length} מתוך ${items.length} פריטים`,
        missing.length ? 'receivedPartial' : 'received'),
    });
  }
  return (
    <Stage title="קליטת הפריטים" error={error}
      help="פתחו את החבילה וסמנו לכל פריט אם הוא נמצא בה. פריט חסר לא ייכלל בזיכוי, והלקוח יראה שהפריט לא התקבל."
      actions={<>
        <button className="btn secondary" data-shortcut="a" aria-keyshortcuts="A" title="קיצור: A" onClick={() => setMarks(Object.fromEntries(ret.items.map(item => [item.key, true])))}>סימון הכל כהתקבל</button>
        <button className="btn primary" data-shortcut="enter" aria-keyshortcuts="Enter" onClick={confirm}>סיום קליטת חבילה</button>
      </>}>
      <Items items={ret.items} render={item => (
        <ItemRow key={item.key} item={item}
          note={marks[item.key] === false && <span className="warn-text">לא ייכלל בזיכוי. הלקוח יקבל הודעה שהפריט לא התקבל.</span>}>
          <Choice name={`rcv-${item.key}`} legend={`קליטת ${item.name}`} value={marks[item.key]} onChange={v => mark(item.key, v)}
            options={[{ label: 'התקבל', value: true }, { label: 'חסר', value: false, bad: true }]} />
        </ItemRow>
      )} />
    </Stage>
  );
}

function Inspection({ ret, act, ask, markDirty }) {
  const got = ret.items.filter(item => item.received);
  const [checks, setChecks] = useState(() => Object.fromEntries(got.map(item => [item.key, item.check ?? null])));
  useUnsaved(markDirty, got.some(item => JSON.stringify(checks[item.key]) !== JSON.stringify(item.check ?? null)));
  const [error, setError] = useState('');
  const set = (key, value) => { setChecks(c => ({ ...c, [key]: value })); setError(''); };
  function confirm() {
    const open = got.filter(item => !checks[item.key]);
    const unexplained = got.filter(item => checks[item.key]?.ok === false && !checks[item.key].issue);
    const undescribed = got.filter(item => checks[item.key]?.issue === 'other' && !checks[item.key].detail?.trim());
    if (open.length || unexplained.length || undescribed.length) {
      setError([
        open.length && `סמנו תוצאת בדיקה עבור: ${names(open)}`,
        unexplained.length && `בחרו מה נמצא בבדיקה עבור: ${names(unexplained)}`,
        undescribed.length && `פרטו מה נמצא בבדיקה עבור: ${names(undescribed)}`,
      ].filter(Boolean).join('. '));
      return;
    }
    const items = ret.items.map(item => checks[item.key] ? { ...item, check: checks[item.key] } : item);
    const failedItems = got.filter(item => !checks[item.key].ok);
    const failed = failedItems.length;
    ask({
      title: 'לשמור את תוצאות הבדיקה?',
      body: <>
        <p>תקינים: {got.length - failed} מתוך {count(got.length)}.</p>
        {failed > 0 && <ul className="warn-text">{failedItems.map(item => <li key={item.key}>{item.name}: {issueText(checks[item.key])}</li>)}</ul>}
        <p className="muted">הבקשה תעבור לבדיקה לפני הזיכוי הכספי. עד ביצוע הזיכוי אפשר לחזור ולתקן.</p>
      </>,
      ok: 'שמירת תוצאות הבדיקה',
      run: () => act({ step: 3, items, delay: null }, failed ? `הבדיקה הושלמה · ${failed === 1 ? 'פריט אחד לא אושר' : `${failed} פריטים לא אושרו`}` : 'הבדיקה הושלמה · כל הפריטים תקינים',
        failed ? 'inspectedIssue' : 'inspected'),
    });
  }
  return (
    <Stage title="בדיקת הפריטים" error={error}
      help="בודקים תוויות מקוריות, סימני שימוש או כביסה, פגמים, והתאמה לפריט ולמידה שבהזמנה. כשהסיבה היא פגם, אמתו שהפגם קיים."
      actions={<>
        <button className="btn primary" data-shortcut="enter" aria-keyshortcuts="Enter" onClick={confirm}>שמירת תוצאות הבדיקה</button>
      </>}>
      <Items items={ret.items} render={item => {
        if (!item.received) return <ItemRow key={item.key} item={item} note={<span className="warn-text">לא התקבל בקליטה · לא ייכלל בזיכוי</span>} />;
        const check = checks[item.key];
        return (
          <ItemRow key={item.key} item={item} note={check?.ok === false && <div className="issue-fields">
            <label className="field">מה נמצא?
              <select value={check.issue ?? ''} aria-invalid={!!error && !check.issue} onChange={e => set(item.key, { ...check, issue: e.target.value })}>
                <option value="">בחרו ממצא</option>
                {ISSUES.map(issue => <option key={issue.id} value={issue.id}>{issue.label}</option>)}
              </select>
            </label>
            {check.issue === 'other' && <label className="field">פירוט הממצא (הלקוח יראה את הטקסט באפליקציה)
              <input value={check.detail ?? ''} aria-invalid={!!error && !check.detail?.trim()} onChange={e => set(item.key, { ...check, detail: e.target.value })} />
            </label>}
            <label className="field">הערה פנימית (לא חובה)
              <input value={check.note ?? ''} onChange={e => set(item.key, { ...check, note: e.target.value })} />
            </label>
            <span className="warn-text">{item.outcome === 'exchange' ? 'המידה החלופית כבר נמסרה. הלקוח יקבל הודעה שנציג ייצור קשר.' : 'הפריט לא ייכלל בזיכוי ויוחזר ללקוח.'}</span>
          </div>}>
            <Choice name={`chk-${item.key}`} legend={`בדיקת ${item.name}`} value={check?.ok} onChange={ok => set(item.key, ok ? { ok } : { ok, issue: '' })}
              options={[{ label: 'תקין', value: true }, { label: 'נמצאה בעיה', value: false, bad: true }]} />
          </ItemRow>
        );
      }} />
    </Stage>
  );
}

function MoneyTable({ rows, ret }) {
  return (
    <table className="money-table">
      <thead><tr><th>הזמנה</th><th>יעד הזיכוי</th><th>סכום הפריטים</th><th>ניכוי דמי שליח</th><th>זיכוי נטו</th></tr></thead>
      <tbody>{rows.map(row => (
        <tr key={row.orderId}>
          <td><bdi>{row.orderId}</bdi></td><td>כרטיס שמסתיים ב־<bdi>{row.card}</bdi></td><td>{ils(row.gross)}</td>
          <td>{row.deduction ? `−${ils(row.deduction)}` : '—'}</td><td><strong>{ils(row.net)}</strong></td>
        </tr>
      ))}</tbody>
      <tfoot><tr><th colSpan="4">סה״כ זיכוי</th><td><strong>{ils(sumNet(rows))}</strong></td></tr>
        {ret && correctionTotal(ret) > 0 && <tr><th colSpan="4">כולל תיקונים מקושרים</th><td><strong>{ils(sumNet(rows) + correctionTotal(ret))}</strong></td></tr>}
      </tfoot>
    </table>
  );
}

// What happened to each item, for the review and the closed case (H6). Collapsible to keep the money in view.
function itemResult(item) {
  if (item.received === false) return <span className="warn-text">לא התקבל בקליטה · לא נכלל בזיכוי</span>;
  if (!isApproved(item)) return <span className="warn-text">לא אושר: {issueText(item.check)}</span>;
  return <b>{item.outcome === 'exchange' ? `הוחלף למידה ${item.size}` : 'אושר לזיכוי'}</b>;
}

function AllItems({ ret, open }) {
  return (
    <details className="case-items-details" open={open}>
      <summary>כל הפריטים בבקשה ({ret.items.length})</summary>
      <Items items={ret.items} render={item => <ItemRow key={item.key} item={item} note={<span>תוצאה: {itemResult(item)}</span>} />} />
    </details>
  );
}

function Summary({ ret }) {
  const excluded = ret.items.filter(item => !isApproved(item));
  const exchanges = ret.items.filter(item => item.outcome === 'exchange' && isApproved(item));
  return <>
    {exchanges.length > 0 && <p className="exchange-note"><Icon name="check" size={18} />
      החלפה: {exchanges.map(item => `${item.name} למידה ${item.size}`).join(', ')}. המידה החלופית נמסרה {timeHe(ret.handedAt)}, ללא זיכוי כספי.</p>}
    {excluded.length > 0 && <div className="excluded">
      <strong>לא נכללים בזיכוי</strong>
      <ul>{excluded.map(item => <li key={item.key}>{item.name} (<bdi>{item.orderId}</bdi>): {item.received === false ? 'לא התקבל בקליטה' : issueText(item.check)}</li>)}</ul>
    </div>}
  </>;
}

function Review({ ret, act }) {
  const [ask, setAsk] = useState(false);
  const rows = settle(ret);
  const total = sumNet(rows);
  const okText = rows.length ? `ביצוע זיכוי ${ils(total)}` : 'סגירת הטיפול';
  const deductionNote = ret.cost > 0 ? (rows.length > 1 ? `דמי שליח ${ils(ret.cost)} חולקו בין ההזמנות לפי שווי הפריטים שזוכו.` : `דמי שליח ${ils(ret.cost)} נוכו מהזיכוי.`)
    : ret.method === 'courier' ? 'איסוף ללא עלות: סיבת ההחזרה באחריות החנות.' : 'מסירה בחנות, ללא ניכוי.';
  function approve() {
    setAsk(false);
    act(r => canRefund(r) && { step: 4, refunded: rows.length > 0, refundedAt: new Date(), refunds: settle(r), refund: sumNet(settle(r)), delay: null },
      rows.length ? `בוצע זיכוי ${ils(total)}` : 'הטיפול נסגר ללא זיכוי כספי',
      rows.length ? 'refunded' : ret.items.every(item => item.outcome === 'exchange') ? 'exchanged' : 'closed');
  }
  return (
    <Stage title="בדיקה לפני ביצוע הזיכוי"
      help="בדקו שהלקוח, ההזמנות והכרטיסים נכונים. אי אפשר לבטל זיכוי אחרי ביצוע."
      actions={<>
        <button className="btn primary" data-shortcut="enter" aria-keyshortcuts="Enter" onClick={() => setAsk(true)}>{okText}</button>
      </>}>
      <div className="review-box">
        <dl className="review-who">
          <div><dt>לקוח</dt><dd>{fullName(ret)}</dd></div>
          <div><dt>מספר החזרה</dt><dd><bdi>{ret.id}</bdi></dd></div>
          <div><dt>דרך מסירה</dt><dd>{methodText(ret)}</dd></div>
        </dl>
        {rows.length ? <MoneyTable rows={rows} /> : <p>אין זיכוי כספי בבקשה זו.</p>}
        <p className="muted">{deductionNote}</p>
        <Summary ret={ret} />
      </div>
      <AllItems ret={ret} open />
      {ask && <Sheet className="desk" title={rows.length ? 'לבצע את הזיכוי?' : 'לסגור את הטיפול?'} onClose={() => setAsk(false)}>
        {rows.length ? <>
          <div className="irreversible">
            <Icon name="warning" size={28} />
            <p><strong>פעולה בלתי הפיכה</strong>
              אחרי ביצוע הזיכוי אי אפשר לבטל אותו. אם תתגלה טעות, אפשר רק להוסיף זיכוי משלים מקושר.</p>
          </div>
          <p>יבוצע זיכוי של <strong>{ils(total)}</strong> ל{fullName(ret)}:</p>
          <ul>{rows.map(row => <li key={row.orderId}>{ils(row.net)} לכרטיס שמסתיים ב־<bdi>{row.card}</bdi> (הזמנה <bdi>{row.orderId}</bdi>)</li>)}</ul>
        </> : <p>אין זיכוי כספי. הלקוח יראה שהטיפול בבקשה הסתיים.</p>}
        <div className="stage-actions">
          {/* Money cannot be taken back, so Enter on an open refund popup goes back; executing needs a deliberate click. */}
          <button className="btn secondary" data-autofocus={rows.length ? true : undefined} onClick={() => setAsk(false)}>חזרה לסיכום</button>
          <button className="btn primary" data-autofocus={rows.length ? undefined : true} onClick={approve}>{okText}</button>
        </div>
      </Sheet>}
    </Stage>
  );
}

function Done({ ret, act, markDirty }) {
  const approved = ret.items.filter(isApproved);
  const feeError = ret.method === 'courier' && ret.cost > 0 && isStoreFault(approved) && correctionTotal(ret) < ret.cost;
  return (
    <Stage title="הטיפול הסתיים">
      <p className="success" role="status"><Icon name="check" />
        {ret.refunded ? `בוצע זיכוי ${ils(ret.refund)} · ${timeHe(ret.refundedAt)}` : 'הבקשה נסגרה ללא זיכוי כספי'}
      </p>
      {ret.refunds.length > 0 && <MoneyTable rows={ret.refunds} ret={ret} />}
      <Summary ret={ret} />
      <AllItems ret={ret} />
      {(ret.corrections ?? []).length > 0 && <div className="corrections">
        <strong>תיקונים מקושרים לזיכוי</strong>
        <ul>{ret.corrections.map(c => <li key={c.id}><bdi>{c.id}</bdi> · זיכוי משלים {ils(c.amount)} לכרטיס שמסתיים ב־<bdi>{c.card}</bdi> (הזמנה <bdi>{c.orderId}</bdi>) · {c.reason} · {timeHe(c.at)}</li>)}</ul>
      </div>}
      {feeError && <div className="notice" role="status">
        <strong>בדיקה שנייה: נוכו דמי שליח {ils(ret.cost)}</strong>
        <span>סיבת ההחזרה ({approved.map(reasonLabel).join(', ')}) באחריות החנות, ולכן האיסוף היה אמור להיות ללא עלות.</span>
      </div>}
      {ret.refunded && <Correction ret={ret} act={act} markDirty={markDirty} />}
    </Stage>
  );
}

function Correction({ ret, act, markDirty }) {
  const [open, setOpen] = useState(false);
  const [orderId, setOrderId] = useState(ret.refunds[0].orderId);
  const [amount, setAmount] = useState('');
  const [reason, setReason] = useState('');
  const [error, setError] = useState('');
  const [ask, setAsk] = useState(false);
  useUnsaved(markDirty, open && (amount !== '' || reason !== ''));
  const row = ret.refunds.find(r => r.orderId === orderId);
  const room = correctionRoom(ret, row);
  const value = Math.round(Number(amount) * 100) / 100;
  const id = `${ret.id}-T${(ret.corrections?.length ?? 0) + 1}`;
  if (ret.refunds.every(r => correctionRoom(ret, r) <= 0)) return null;
  if (!open) return <div className="stage-actions"><button className="btn secondary" onClick={() => setOpen(true)}>פתיחת תיקון זיכוי</button></div>;

  function review(event) {
    event.preventDefault();
    const problems = [];
    if (!(value > 0)) problems.push('הזינו סכום גדול מ־0');
    else if (value > room) problems.push(`בהזמנה זו אפשר להשלים עד ${ils(room)}`);
    if (!reason) problems.push('בחרו סיבת תיקון');
    setError(problems.join('. '));
    if (!problems.length) setAsk(true);
  }
  function confirm() {
    setAsk(false);
    setOpen(false);
    act(r => correctionRoom(r, row) >= value && {
      corrections: [...(r.corrections ?? []), { id, orderId, card: row.card, amount: value, reason, at: new Date() }],
    }, `תיקון ${id}: זיכוי משלים ${ils(value)} להזמנה ${orderId} · ${reason}`, 'corrected');
  }
  return <>
    <form className="correction-form" onSubmit={review} noValidate>
      <h4>תיקון זיכוי מקושר ל־<bdi>{ret.id}</bdi></h4>
      <p className="muted">הזיכוי המקורי נשאר כפי שהוא. התיקון הוא זיכוי משלים, והלקוח יראה אותו באותה בקשה.</p>
      <div className="correction-fields">
        <label className="field">הזמנה
          <select value={orderId} onChange={e => { setOrderId(e.target.value); setError(''); }}>
            {ret.refunds.map(r => <option key={r.orderId} value={r.orderId}>{r.orderId} · כרטיס שמסתיים ב־{r.card}</option>)}
          </select>
        </label>
        <label className="field">סכום להשלמה (עד {ils(room)})
          <input type="number" dir="ltr" inputMode="decimal" min="0" step="1" max={room} value={amount}
            aria-invalid={!!error && !(value > 0 && value <= room)} onChange={e => { setAmount(e.target.value); setError(''); }} />
        </label>
        <label className="field">סיבה
          <select value={reason} aria-invalid={!!error && !reason} onChange={e => { setReason(e.target.value); setError(''); }}>
            <option value="">בחרו סיבה</option>
            {CORRECTION_REASONS.map(r => <option key={r}>{r}</option>)}
          </select>
        </label>
      </div>
      {error && <p className="field-error" role="alert">{error}</p>}
      <div className="stage-actions">
        <button type="button" className="btn secondary" onClick={() => setOpen(false)}>ביטול</button>
        <button className="btn primary">ביצוע זיכוי משלים</button>
      </div>
    </form>
    {ask && <Sheet className="desk" title="לבצע זיכוי משלים?" onClose={() => setAsk(false)}>
        <p><strong>{ils(value)}</strong> לכרטיס שמסתיים ב־<bdi>{row.card}</bdi>, הזמנה <bdi>{orderId}</bdi>.</p>
        <p>מקושר לזיכוי <bdi>{ret.id}</bdi> כתיקון <bdi>{id}</bdi> · {reason}</p>
        <p className="muted">הלקוח יראה באפליקציה: ״זיכוי משלים {ils(value)}״.</p>
        <div className="stage-actions">
          <button className="btn secondary" onClick={() => setAsk(false)}>חזרה</button>
          <button className="btn primary" data-autofocus onClick={confirm}>ביצוע זיכוי משלים</button>
        </div>
      </Sheet>}
  </>;
}

function DelayStatus({ ret }) {
  return <>
    {isOverdue(ret) && <div className="notice overdue-box" role="alert">
      <strong>נקלטה לפני {Math.floor((Date.now() - ret.receivedAt) / 3_600_000)} שעות ועדיין לא נבדקה</strong>
      <span>בדקו אותה עכשיו, או סמנו עיכוב בכותרת הבקשה כדי שהלקוח יקבל צפי מעודכן.</span>
    </div>}
    {ret.delay && ret.step < 4 && <div className="notice delay-box" role="status">
      <strong>מסומנת כמתעכבת: {ret.delay.reason}</strong>
      <span>הלקוח רואה באפליקציה צפי מעודכן עד {dateHe(ret.delay.until)}.</span>
    </div>}
  </>;
}

function DelaySheet({ ret, act, today, onClose }) {
  const [reason, setReason] = useState(DELAY_REASONS[0]);
  const [days, setDays] = useState(1);
  function save(event) {
    event.preventDefault();
    const until = addBusinessDays(today, days);
    onClose();
    act(r => !r.delay && { delay: { reason, until }, eta: r.eta && until > r.eta ? until : r.eta }, `סומן עיכוב: ${reason} · צפי ${dateHe(until)}`, 'delayed');
  }
  return (
    <Sheet className="desk" title={`סימון עיכוב · ${ret.id}`} onClose={onClose}>
      <form className="delay-form" onSubmit={save}>
        <label className="field">סיבת העיכוב
          <select value={reason} onChange={e => setReason(e.target.value)}>{DELAY_REASONS.map(r => <option key={r}>{r}</option>)}</select>
        </label>
        <label className="field">צפי מעודכן
          <select value={days} onChange={e => setDays(Number(e.target.value))}>
            {[1, 2, 3].map(d => <option key={d} value={d}>{dateHe(addBusinessDays(today, d))} ({d === 1 ? 'יום עסקים אחד' : `${d} ימי עסקים`})</option>)}
          </select>
        </label>
        <p className="muted">הלקוח יקבל הודעה ויראה: ״הטיפול מתעכב · {reason}״</p>
        <div className="stage-actions">
          <button type="button" className="btn secondary" onClick={onClose}>ביטול</button>
          <button className="btn primary">סימון עיכוב ועדכון צפי</button>
        </div>
      </form>
    </Sheet>
  );
}
