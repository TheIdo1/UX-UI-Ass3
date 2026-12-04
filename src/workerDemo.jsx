import { useState } from 'react';
import { CORRECTION_REASONS, DELAY_REASONS, ISSUES, POLICY, STATION } from './data.js';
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

const names = items => items.map(item => item.name).join(', ');
const sumNet = rows => rows.reduce((sum, row) => sum + Math.round(row.net * 100), 0) / 100;
const issueOf = item => ISSUES.find(issue => issue.id === item.check?.issue);
const methodText = ret => ret.method === 'courier' ? 'איסוף בשליח' : 'מסירה בחנות';
const fullName = ret => `${ret.customer.first} ${ret.customer.last}`;

// Operational wording for the worker; the stepper uses the customer's stage names (H2, H4).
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
const rank = ret => ret.cancelled ? 5 : ret.step === 4 ? 4 : isOverdue(ret) ? 0 : ret.delay ? 1 : 2;

function timing(ret) {
  if (ret.cancelled) return `בוטלה ${timeHe(ret.cancelledAt)}`;
  if (isOverdue(ret)) return 'מעל 24 שעות מהקליטה';
  if (ret.delay) return `מתעכב · צפי ${dateHe(ret.delay.until)}`;
  if (ret.step === 0) return ret.method === 'courier' ? `איסוף ${dateHe(ret.pickup.day)} · ${ret.pickup.window}` : `נפתחה ${dateHe(ret.created)}`;
  if (ret.step === 4) return ret.refundedAt ? `זוכה ${dateHe(ret.refundedAt)}` : 'נסגרה';
  if (ret.eta) return `צפי זיכוי ${dateHe(ret.eta)}`;
  return ret.handedAt ? `${ret.method === 'courier' ? 'נאסף' : 'נמסר'} ${timeHe(ret.handedAt)}` : '';
}

export function WorkerDemo({ returns, onAction, today }) {
  const [query, setQuery] = useState('');
  const [miss, setMiss] = useState('');
  const [selected, setSelected] = useState(null);
  const [filter, setFilter] = useState('all');
  const ret = returns.find(entry => entry.id === selected);
  const active = FILTERS.find(f => f.id === filter);
  const queue = returns.filter(active.test).sort((a, b) => rank(a) - rank(b) || a.created - b.created);

  // A keyboard-style scanner types the ID and presses Enter. Accept R-5101, r5101 or just 5101.
  function find(event) {
    event.preventDefault();
    const typed = query.trim();
    const digits = typed.toUpperCase().replace(/\s/g, '').match(/^R?-?(\d+)$/);
    const found = digits && returns.find(entry => entry.id === `R-${digits[1]}`);
    if (!found) {
      setMiss(typed);
      return;
    }
    setMiss('');
    setQuery('');
    setSelected(found.id);
    if (!active.test(found)) setFilter('all');
  }

  return (
    <section className="worker" aria-label="מרכז ההחזרות" dir="rtl">
      <header className="worker-header">
        <div className="worker-brand">
          <span className="logo" aria-hidden="true">DF</span>
          <div><h1>מרכז ההחזרות</h1><span>{STATION.name} · {STATION.worker}</span></div>
        </div>
        <form className="worker-search" onSubmit={find} role="search">
          <label htmlFor="worker-scan">סריקה או הקלדה של מספר החזרה</label>
          <div className="worker-search-row">
            <input id="worker-scan" dir="ltr" autoFocus value={query} placeholder="R-5101 או 5101" autoComplete="off"
              aria-describedby="scan-help" aria-invalid={!!miss}
              onChange={e => { setQuery(e.target.value); setMiss(''); }} />
            <button className="btn primary" disabled={!query.trim()}><Icon name="search" size={20} />איתור</button>
          </div>
          <p id="scan-help" className={miss ? 'scan-miss' : 'scan-help'} role={miss ? 'alert' : undefined}>
            {miss ? <>לא נמצאה החזרה <bdi>{miss}</bdi>. הקלידו את המספר שמתחת לברקוד בטלפון של הלקוח (לדוגמה 5101), או בחרו מהתור.</>
              : 'הברקוד לא נקרא? הקלידו את הספרות שמתחת לברקוד ולחצו Enter.'}
          </p>
        </form>
      </header>
      <div className="worker-layout">
        <aside className="worker-queue" aria-label="תור החזרות">
          <h2>תור החזרות</h2>
          <div className="filters" role="group" aria-label="סינון לפי שלב">
            {FILTERS.map(f => (
              <button key={f.id} className="filter" aria-pressed={filter === f.id} onClick={() => setFilter(f.id)}>
                {f.label}<span className="count">{returns.filter(f.test).length}</span>
              </button>
            ))}
          </div>
          {queue.length ? <ul className="queue-list">
            {queue.map(entry => (
              <li key={entry.id}>
                <button className="queue-row" aria-current={entry.id === selected ? 'true' : undefined}
                  onClick={() => { setSelected(entry.id); setMiss(''); }}>
                  <span className="queue-top"><strong><bdi>{entry.id}</bdi></strong><span className={`stage-chip ${tone(entry)}`}>{workLabel(entry)}</span></span>
                  <span className="queue-mid">
                    {fullName(entry)} · <Icon name={entry.method === 'courier' ? 'truck' : 'store'} size={16} />{methodText(entry)} · {count(entry.items.length)}
                  </span>
                  <span className={`queue-time ${isOverdue(entry) ? 'alert' : entry.delay && !entry.cancelled ? 'warn' : ''}`}>{timing(entry)}</span>
                </button>
              </li>
            ))}
          </ul> : <p className="muted queue-empty">אין בקשות בסינון ״{active.label}״.</p>}
        </aside>
        {ret ? <Case key={ret.id} ret={ret} onAction={onAction} today={today} /> : (
          <div className="worker-card case-empty">
            <Icon name="box" size={40} />
            <h2>אין בקשה פתוחה</h2>
            <p>סרקו את הברקוד מהטלפון של הלקוח, או בחרו בקשה מהתור.</p>
            <p className="muted">בראש התור: בקשות שנקלטו לפני יותר מ־24 שעות ולא נבדקו (באדום) ובקשות מתעכבות (בכתום).</p>
          </div>
        )}
      </div>
    </section>
  );
}

function Case({ ret, onAction, today }) {
  // `event` posts a notification to the customer's phone (see returnState.js).
  const act = (patch, text, event) => onAction(ret.id, ret.step, patch, text, event);
  return (
    <article className="worker-card" aria-labelledby="case-title">
      <header className="case-head">
        <div>
          <h2 id="case-title">החזרה <bdi>{ret.id}</bdi> <span className={`stage-chip ${tone(ret)}`}>{workLabel(ret)}</span></h2>
          <p className="muted">{fullName(ret)} · <bdi>{ret.customer.email}</bdi> · נפתחה {timeHe(ret.created)}</p>
        </div>
        <div className="case-method">
          <Icon name={ret.method === 'courier' ? 'truck' : 'store'} />
          <span><strong>{methodText(ret)}</strong>
            <span className="muted block">{ret.method === 'courier' ? <>{dateHe(ret.pickup.day)} · <bdi>{ret.pickup.window}</bdi></> : POLICY.store.name}</span>
          </span>
        </div>
      </header>
      {ret.cancelled ? <>
        <div className="notice cancelled" role="status">
          <strong>הבקשה בוטלה באפליקציה {timeHe(ret.cancelledAt)}</strong>
          <span>אין לקלוט או לזכות את הבקשה. אם הפריטים הגיעו בכל זאת, החזירו אותם ללקוח.</span>
        </div>
        <Items items={ret.items} render={item => <ItemRow key={item.key} item={item} />} />
      </> : <>
        <Stepper ret={ret} />
        <DelayControl ret={ret} act={act} today={today} />
        {ret.step === 0 && <Handoff ret={ret} act={act} />}
        {ret.step === 1 && <Intake ret={ret} act={act} today={today} />}
        {ret.step === 2 && <Inspection ret={ret} act={act} />}
        {ret.step === 3 && <Review ret={ret} act={act} />}
        {ret.step === 4 && <Done ret={ret} act={act} />}
      </>}
      <details className="case-log">
        <summary>היסטוריית טיפול ({ret.log?.length ?? 0})</summary>
        <ol>{[...(ret.log ?? [])].reverse().map((entry, i) => <li key={i}><time>{timeHe(entry.at)}</time>{entry.text}</li>)}</ol>
      </details>
    </article>
  );
}

function Stepper({ ret }) {
  return (
    <ol className="stepper" aria-label="שלבי הבקשה, כפי שהלקוח רואה אותם באפליקציה">
      {stages(ret).map((stage, i) => {
        const state = i < ret.step ? 'done' : i === ret.step ? 'now' : 'later';
        return <li key={stage} className={state} aria-current={state === 'now' ? 'step' : undefined}>
          <span className="dot" aria-hidden="true">{state === 'done' ? <Icon name="check" size={14} /> : i + 1}</span>{stage}
        </li>;
      })}
    </ol>
  );
}

const Items = ({ items, render }) => groupItems(items).map(([orderId, lines]) => (
  <section key={orderId} className="case-order">
    <h3>הזמנה <bdi>{orderId}</bdi> <span className="muted">· שולמה בכרטיס שמסתיים ב־<bdi>{lines[0].card}</bdi></span></h3>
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

function Handoff({ ret, act }) {
  const courier = ret.method === 'courier';
  const exchanges = ret.items.filter(item => item.outcome === 'exchange');
  const [given, setGiven] = useState([]);
  const [error, setError] = useState('');
  function confirm() {
    const left = exchanges.filter(item => !given.includes(item.key));
    if (left.length) {
      setError(`סמנו שהמידה החלופית נמסרה ללקוח עבור: ${names(left)}`);
      return;
    }
    act({ step: 1, handedAt: new Date(), delay: null },
      (courier ? 'השליח אסף את הפריטים' : 'הפריטים נמסרו בקופה') + (exchanges.length ? ` · נמסרה מידה חלופית: ${names(exchanges)}` : ''),
      courier ? 'collected' : 'droppedOff');
  }
  return (
    <Stage title={courier ? 'אישור איסוף בשליח' : 'מסירה בקופה'} error={error}
      help={courier ? 'בדרך כלל השליח מאשר את האיסוף באפליקציה שלו. באב־הטיפוס מאשרים אותו כאן.'
        : <>ודאו שהמספר שמתחת לברקוד בטלפון של הלקוח הוא <bdi>{ret.id}</bdi> ושכל הפריטים ברשימה נמסרו.</>}
      actions={<button className="btn primary" onClick={confirm}>{courier ? 'אישור שהשליח אסף' : 'אישור מסירה בקופה'}</button>}>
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

function Intake({ ret, act, today }) {
  const [marks, setMarks] = useState(() => Object.fromEntries(ret.items.map(item => [item.key, item.received ?? null])));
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
    act({ step: 2, items, receivedAt: new Date(), delay: null, eta: refundable ? addBusinessDays(today, POLICY.refundBusinessDays) : null },
      `נקלטו ${items.filter(item => item.received).length} מתוך ${items.length} פריטים`,
      items.every(item => item.received) ? 'received' : 'receivedPartial');
  }
  return (
    <Stage title="קליטת הפריטים" error={error}
      help="פתחו את החבילה וסמנו לכל פריט אם הוא נמצא בה. פריט חסר לא ייכלל בזיכוי, והלקוח יראה שהפריט לא התקבל."
      actions={<>
        <button className="btn secondary" onClick={() => setMarks(Object.fromEntries(ret.items.map(item => [item.key, true])))}>סימון הכל כהתקבל</button>
        <button className="btn primary" onClick={confirm}>סיום קליטה</button>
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

function Inspection({ ret, act }) {
  const got = ret.items.filter(item => item.received);
  const [checks, setChecks] = useState(() => Object.fromEntries(got.map(item => [item.key, item.check ?? null])));
  const [error, setError] = useState('');
  const set = (key, value) => { setChecks(c => ({ ...c, [key]: value })); setError(''); };
  function confirm() {
    const open = got.filter(item => !checks[item.key]);
    const unexplained = got.filter(item => checks[item.key]?.ok === false && !checks[item.key].issue);
    if (open.length || unexplained.length) {
      setError([
        open.length && `סמנו תוצאת בדיקה עבור: ${names(open)}`,
        unexplained.length && `בחרו מה נמצא בבדיקה עבור: ${names(unexplained)}`,
      ].filter(Boolean).join('. '));
      return;
    }
    const items = ret.items.map(item => checks[item.key] ? { ...item, check: checks[item.key] } : item);
    const failed = got.filter(item => !checks[item.key].ok).length;
    act({ step: 3, items, delay: null }, failed ? `הבדיקה הושלמה · ${failed === 1 ? 'פריט אחד לא אושר' : `${failed} פריטים לא אושרו`}` : 'הבדיקה הושלמה · כל הפריטים תקינים',
      failed ? 'inspectedIssue' : 'inspected');
  }
  return (
    <Stage title="בדיקת הפריטים" error={error}
      help="בודקים תוויות מקוריות, סימני שימוש או כביסה, פגמים, והתאמה לפריט ולמידה שבהזמנה. כשהסיבה היא פגם, אמתו שהפגם קיים."
      actions={<>
        <button className="btn secondary" onClick={() => act({ step: 1 }, 'הקליטה נפתחה מחדש לתיקון')}>חזרה לקליטה</button>
        <button className="btn primary" onClick={confirm}>שמירת תוצאות הבדיקה</button>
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

function Summary({ ret }) {
  const excluded = ret.items.filter(item => !isApproved(item));
  const exchanges = ret.items.filter(item => item.outcome === 'exchange' && isApproved(item));
  return <>
    {exchanges.length > 0 && <p className="exchange-note"><Icon name="check" size={18} />
      החלפה: {exchanges.map(item => `${item.name} למידה ${item.size}`).join(', ')}. המידה החלופית נמסרה {timeHe(ret.handedAt)}, ללא זיכוי כספי.</p>}
    {excluded.length > 0 && <div className="excluded">
      <strong>לא נכללים בזיכוי</strong>
      <ul>{excluded.map(item => <li key={item.key}>{item.name} (<bdi>{item.orderId}</bdi>): {item.received === false ? 'לא התקבל בקליטה' : issueOf(item)?.label}</li>)}</ul>
    </div>}
  </>;
}

function Review({ ret, act }) {
  const [ask, setAsk] = useState(false);
  const rows = settle(ret);
  const total = sumNet(rows);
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
      help="בדקו שהלקוח, ההזמנות והכרטיסים נכונים. אי אפשר לבטל זיכוי אחרי ביצוע, אפשר רק לפתוח תיקון מקושר."
      actions={<>
        <button className="btn secondary" onClick={() => act({ step: 2 }, 'הבקשה הוחזרה לבדיקה לפני הזיכוי')}>חזרה לבדיקה</button>
        <button className="btn primary" onClick={() => setAsk(true)}>{rows.length ? `ביצוע זיכוי ${ils(total)}` : 'סגירת הטיפול'}</button>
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
      {ask && <Sheet className="desk" title={rows.length ? 'לבצע את הזיכוי?' : 'לסגור את הטיפול?'} onClose={() => setAsk(false)}>
        {rows.length ? <>
          <p>יבוצע זיכוי של <strong>{ils(total)}</strong> ל{fullName(ret)}:</p>
          <ul>{rows.map(row => <li key={row.orderId}>{ils(row.net)} לכרטיס שמסתיים ב־<bdi>{row.card}</bdi> (הזמנה <bdi>{row.orderId}</bdi>)</li>)}</ul>
          <p className="muted">אחרי הביצוע אפשר לתקן רק בזיכוי משלים מקושר.</p>
        </> : <p>אין זיכוי כספי. הלקוח יראה שהטיפול בבקשה הסתיים.</p>}
        <div className="stage-actions">
          <button className="btn secondary" onClick={() => setAsk(false)}>חזרה לסיכום</button>
          <button className="btn primary" onClick={approve}>{rows.length ? 'אישור וביצוע הזיכוי' : 'אישור סגירה'}</button>
        </div>
      </Sheet>}
    </Stage>
  );
}

function Done({ ret, act }) {
  const approved = ret.items.filter(isApproved);
  const feeError = ret.method === 'courier' && ret.cost > 0 && isStoreFault(approved) && correctionTotal(ret) < ret.cost;
  return (
    <Stage title="הטיפול הסתיים">
      <p className="success" role="status"><Icon name="check" />
        {ret.refunded ? `בוצע זיכוי ${ils(ret.refund)} · ${timeHe(ret.refundedAt)}` : 'הבקשה נסגרה ללא זיכוי כספי'}
      </p>
      {ret.refunds.length > 0 && <MoneyTable rows={ret.refunds} ret={ret} />}
      <Summary ret={ret} />
      {(ret.corrections ?? []).length > 0 && <div className="corrections">
        <strong>תיקונים מקושרים לזיכוי</strong>
        <ul>{ret.corrections.map(c => <li key={c.id}><bdi>{c.id}</bdi> · זיכוי משלים {ils(c.amount)} לכרטיס שמסתיים ב־<bdi>{c.card}</bdi> (הזמנה <bdi>{c.orderId}</bdi>) · {c.reason} · {timeHe(c.at)}</li>)}</ul>
      </div>}
      {feeError && <div className="notice" role="status">
        <strong>בדיקה שנייה: נוכו דמי שליח {ils(ret.cost)}</strong>
        <span>סיבת ההחזרה ({approved.map(reasonLabel).join(', ')}) באחריות החנות, ולכן האיסוף היה אמור להיות ללא עלות.</span>
      </div>}
      {ret.refunded && <Correction ret={ret} act={act} />}
    </Stage>
  );
}

function Correction({ ret, act }) {
  const [open, setOpen] = useState(false);
  const [orderId, setOrderId] = useState(ret.refunds[0].orderId);
  const [amount, setAmount] = useState('');
  const [reason, setReason] = useState('');
  const [error, setError] = useState('');
  const [ask, setAsk] = useState(false);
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
          <input type="number" dir="ltr" inputMode="decimal" min="0.01" step="0.01" max={room} value={amount}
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
        <button className="btn primary">המשך לאישור התיקון</button>
      </div>
    </form>
    {ask && <Sheet className="desk" title="לבצע זיכוי משלים?" onClose={() => setAsk(false)}>
        <p><strong>{ils(value)}</strong> לכרטיס שמסתיים ב־<bdi>{row.card}</bdi>, הזמנה <bdi>{orderId}</bdi>.</p>
        <p>מקושר לזיכוי <bdi>{ret.id}</bdi> כתיקון <bdi>{id}</bdi> · {reason}</p>
        <p className="muted">הלקוח יראה באפליקציה: ״זיכוי משלים {ils(value)}״.</p>
        <div className="stage-actions">
          <button className="btn secondary" onClick={() => setAsk(false)}>חזרה</button>
          <button className="btn primary" onClick={confirm}>אישור הזיכוי המשלים</button>
        </div>
      </Sheet>}
  </>;
}

function DelayControl({ ret, act, today }) {
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState(DELAY_REASONS[0]);
  const [days, setDays] = useState(1);
  if (ret.step === 0 || ret.step === 4) return null;
  if (ret.delay) return (
    <div className="notice delay-box" role="status">
      <div><strong>מסומנת כמתעכבת: {ret.delay.reason}</strong>
        <span className="block">הלקוח רואה באפליקציה צפי מעודכן עד {dateHe(ret.delay.until)}.</span></div>
      <button className="btn secondary" onClick={() => act(r => r.delay && { delay: null }, 'הבקשה חזרה לטיפול רגיל', 'resumed')}>חזרה לטיפול רגיל</button>
    </div>
  );
  function save(event) {
    event.preventDefault();
    const until = addBusinessDays(today, days);
    act(r => !r.delay && { delay: { reason, until }, eta: r.eta && until > r.eta ? until : r.eta }, `סומן עיכוב: ${reason} · צפי ${dateHe(until)}`, 'delayed');
    setOpen(false);
  }
  return <>
    {isOverdue(ret) && <div className="notice overdue-box" role="alert">
      <strong>נקלטה לפני {Math.floor((Date.now() - ret.receivedAt) / 3_600_000)} שעות ועדיין לא נבדקה</strong>
      <span>בדקו אותה עכשיו, או סמנו עיכוב כדי שהלקוח יקבל צפי מעודכן.</span>
    </div>}
    {open ? <form className="delay-form" onSubmit={save}>
      <label className="field">סיבת העיכוב
        <select value={reason} onChange={e => setReason(e.target.value)}>{DELAY_REASONS.map(r => <option key={r}>{r}</option>)}</select>
      </label>
      <label className="field">צפי מעודכן
        <select value={days} onChange={e => setDays(Number(e.target.value))}>
          {[1, 2, 3].map(d => <option key={d} value={d}>{dateHe(addBusinessDays(today, d))} ({d === 1 ? 'יום עסקים אחד' : `${d} ימי עסקים`})</option>)}
        </select>
      </label>
      <p className="muted">הלקוח יראה: ״הטיפול מתעכב · {reason}״</p>
      <div className="stage-actions">
        <button type="button" className="btn secondary" onClick={() => setOpen(false)}>ביטול</button>
        <button className="btn primary">שמירה ועדכון הלקוח</button>
      </div>
    </form> : <button className="btn secondary delay-btn" onClick={() => setOpen(true)}>סימון עיכוב ועדכון צפי ללקוח</button>}
  </>;
}
