import { useState } from 'react';
import { CUSTOMER } from './data.js';
import { Refunds } from './returnFlow.jsx';
import { statusLabel } from './returnStatus.jsx';
import { ils } from './ui.jsx';

const handoff = { courier: 'אישור איסוף', store: 'אישור מסירה בחנות' };

function WorkerCard({ ret, onAction }) {
  const [verified, setVerified] = useState(false);
  const advance = () => onAction('advance', ret.id, ret.step);
  if (ret.cancelled) return (
    <article className="worker-card">
      <h2>החזרה <bdi>{ret.id}</bdi></h2>
      <p className="notice cancelled">הבקשה בוטלה על ידי הלקוחה.</p>
    </article>
  );
  return (
    <article className="worker-card">
      <h2>החזרה <bdi>{ret.id}</bdi></h2>
      <p className="muted">{CUSTOMER.first} {CUSTOMER.last} · {statusLabel(ret)}</p>
      <ul className="worker-items">
        {ret.items.map(item => (
          <li key={item.key}>{item.name} · <bdi>{item.orderId}</bdi> · {item.outcome === 'exchange' ? `החלפה למידה ${item.size}` : `זיכוי ${ils(item.price)}`}</li>
        ))}
      </ul>
      {ret.step === 0 && <button className="btn primary" onClick={advance}>{handoff[ret.method]}</button>}
      {ret.step === 1 && <button className="btn primary" onClick={advance}>קליטת הפריטים</button>}
      {ret.step === 2 && <>
        <label className="radio"><input type="checkbox" checked={verified} onChange={e => setVerified(e.target.checked)} />בדקתי את כל הפריטים שהתקבלו</label>
        <button className="btn primary" disabled={!verified} onClick={advance}>אישור בדיקה</button>
      </>}
      {ret.step === 3 && <>
        <Refunds rows={ret.refunds} />
        <button className="btn primary" onClick={advance}>
          {ret.refunds.length ? 'אישור זיכוי' : 'סיום טיפול בהחלפה'}
        </button>
      </>}
      {ret.step > 0 && ret.step < 4 && !ret.delay && <button className="btn secondary worker-delay" onClick={() => onAction('delay', ret.id, ret.step)}>סימון עיכוב ועדכון צפי</button>}
      {ret.step === 4 && <Refunds rows={ret.refunds} final />}
    </article>
  );
}

export function WorkerDemo({ returns, onAction }) {
  const [query, setQuery] = useState('');
  const [selected, setSelected] = useState(null);
  const [missing, setMissing] = useState(false);
  const ret = returns.find(entry => entry.id === selected);
  const queue = returns.filter(entry => !entry.cancelled).sort((a, b) => Number(Boolean(b.delay)) - Number(Boolean(a.delay)));

  function findReturn(event) {
    event.preventDefault();
    const code = query.trim().toUpperCase();
    const id = /^\d+$/.test(code) ? `R-${code}` : code;
    const found = returns.find(entry => entry.id === id);
    setMissing(!found);
    setSelected(found?.id ?? null);
  }

  return (
    <section className="worker" aria-label="מרכז ההחזרות">
      <header className="worker-header"><h1>מרכז ההחזרות</h1><span>עמדת עובד להדגמה</span></header>
      <div className="worker-layout">
        <aside className="worker-queue">
          <h2>תור החזרות</h2>
          <form onSubmit={findReturn}>
            <label className="field">מספר החזרה<input dir="ltr" value={query} placeholder="סריקה או הקלדה" autoComplete="off" onChange={e => { setQuery(e.target.value); setMissing(false); }} /></label>
            <button className="btn primary" disabled={!query.trim()}>חיפוש</button>
          </form>
          {missing && <p className="blocked" role="status">לא נמצאה החזרה עם המספר הזה.</p>}
          {!queue.length && <p className="muted">בקשות שייפתחו בצד הלקוחה יופיעו כאן.</p>}
          {queue.map(entry => <button key={entry.id} className="row" aria-pressed={entry.id === selected}
            onClick={() => { setSelected(entry.id); setMissing(false); }}>
            <strong><bdi>{entry.id}</bdi></strong><span>{statusLabel(entry)}</span>
          </button>)}
        </aside>
        {ret ? <WorkerCard key={ret.id} ret={ret} onAction={onAction} /> : <p className="worker-card muted">בחרו בקשה מהתור כדי לטפל בה.</p>}
      </div>
    </section>
  );
}
