import { useEffect, useRef, useState } from 'react';
import { ORDERS, POLICY, REASONS } from './data.js';
import { blockReason, deadline, exchangeOptions, itemKey, quote, validPickup } from './rules.js';
import { Header, Icon, Img, PickupPicker, Sheet, dateHe, ils } from './ui.jsx';

export const FLOW = ['פריטים', 'סיבת החזרה', 'מסירה', 'סיכום'];
const shortDate = date => date.toLocaleDateString('he-IL', { day: 'numeric', month: 'numeric', year: 'numeric' });
const METHODS = {
  courier: { icon: 'truck', label: 'שליח עד הבית' },
  store: { icon: 'store', label: 'מסירה בחנות' },
};

export function Orders({ nav, startReturn, returns, today }) {
  return (
    <div className="screen">
      <Header title="ההזמנות שלי" onBack={nav.back} onHome={nav.home} />
      <div className="scroll pad">
        {ORDERS.map(order => {
          const eligible = order.items.filter(item => !blockReason(item, order, today, returns));
          return (
            <article key={order.id} className="card order">
              <div className="order-head">
                <div><strong>הזמנה <bdi>{order.id}</bdi></strong><span className="muted">נמסרה {shortDate(order.delivered)}{order.items.some(i => i.delivered) && ' · חלק מהפריטים הגיעו בנפרד'}</span></div>
                <span className="chip">{eligible.length ? `${eligible.length} זמינים להחזרה` : 'אין פריטים זמינים'}</span>
              </div>
              <div className="thumbs">{order.items.map(i => <Img key={i.id} src={i.img} alt={i.name} className="thumb" />)}</div>
              <button className="btn secondary block" onClick={() => startReturn(order.id)}>החזרת פריטים מההזמנה</button>
            </article>
          );
        })}
      </div>
    </div>
  );
}

export const selectedItems = draft => ORDERS.flatMap(order => order.items.flatMap(item => {
  const key = itemKey(order.id, item.id);
  if (!draft.selected.includes(key)) return [];
  return [{ ...item, ...draft.details[key], key, orderId: order.id, card: order.card }];
}));

export function SelectItems({ nav, draft, setDraft, returns, today, firstOrder, showAll, editing, issue }) {
  const scoped = firstOrder && !showAll && !editing;
  const orders = scoped ? ORDERS.filter(order => order.id === firstOrder)
    : [...ORDERS].sort((a, b) => Number(b.id === firstOrder) - Number(a.id === firstOrder));
  const items = selectedItems(draft);
  const count = items.length;
  const q = quote(items, draft, today);
  function toggle(key) {
    setDraft(current => ({
      ...current,
      selected: current.selected.includes(key) ? current.selected.filter(id => id !== key) : [...current.selected, key],
    }));
  }
  return (
    <div className="screen">
      <Header title={editing ? "עריכת פריטים" : "בחירת פריטים להחזרה"} onBack={nav.back} onHome={nav.home} crumbs={FLOW} at={0} />
      <div className="scroll pad">
        {issue && <p className="notice" role="alert">{issue}</p>}
        <p className="lead">{!scoped && "אפשר לבחור פריטים מכמה הזמנות. "}ניתן לפתוח החזרה עד {POLICY.windowDays} יום ממועד המסירה.</p>
        {orders.map(order => (
          <section key={order.id}>
            <h2 className="section-title">הזמנה <bdi>{order.id}</bdi></h2>
            {scoped && <p className="lead muted">ההזמנה נמסרה ב־{shortDate(order.delivered)}.</p>}
            {order.items.map(item => {
              const why = blockReason(item, order, today, returns);
              const key = itemKey(order.id, item.id);
              const on = draft.selected.includes(key);
              return (
                <label key={key} className={`item${why ? ' disabled' : ''}${on ? ' on' : ''}`}>
                  <input type="checkbox" checked={on && !why} disabled={!!why} onChange={() => toggle(key)} />
                  <Img src={item.img} className="item-img" />
                  <span className="item-text">
                    <strong>{item.name}</strong>
                    <span className="muted">{item.variant}</span>
                    <b>{ils(item.price)}</b>
                    {why ? <span className="blocked"><Icon name="lock" size={16} />{why}</span>
                      : <span className="ok">אפשר להחזיר עד {shortDate(deadline(item, order))}</span>}
                  </span>
                </label>
              );
            })}
          </section>
        ))}
        {scoped && <button className="btn secondary block" onClick={nav.showAllOrders}>הוספת פריטים מהזמנות נוספות</button>}
      </div>
      <footer className="bottom">
        <ReturnTotals quote={q} />
        <p className="hint" aria-live="polite">{count ? `נבחרו ${count} פריטים` : 'יש לבחור לפחות פריט אחד'}</p>
        <button className="btn primary block" disabled={!count} onClick={editing ? nav.saveItems : () => nav.go('details')}>
          {editing ? 'שמירת פריטים' : 'המשך לבחירת סיבת החזרה'}
        </button>
      </footer>
    </div>
  );
}

const complete = item => !!item.reason && (item.outcome === 'refund' || (item.outcome === 'exchange' && !!item.size));

export function ReturnDetails({ nav, draft, setDraft, today, issue }) {
  const items = selectedItems(draft);
  const q = quote(items, draft, today);
  const [open, setOpen] = useState(() => items.find(item => !item.reason)?.key ?? items[0]?.key);
  const [applied, setApplied] = useState('');
  // When an item becomes complete, fold it and open the next item that still needs a reason or a choice.
  function save(key, patch) {
    setDraft(current => ({ ...current, details: { ...current.details, [key]: { ...current.details[key], ...patch } } }));
    const index = items.findIndex(item => item.key === key);
    if (complete(items[index]) || !complete({ ...items[index], ...patch })) return;
    const rest = [...items.slice(index + 1), ...items.slice(0, index)];
    setOpen(rest.find(item => !complete(item))?.key ?? null);
  }
  function applyReason(reason, compatible) {
    setDraft(current => ({
      ...current,
      details: {
        ...current.details,
        ...Object.fromEntries(compatible.map(item => [item.key, { ...current.details[item.key], reason }])),
      },
    }));
    setApplied(`הסיבה הוחלה על ${compatible.length === 1 ? 'פריט נוסף' : `${compatible.length} פריטים נוספים`}.`);
  }
  return (
    <div className="screen">
      <Header title="סיבת החזרה" onBack={nav.back} onHome={nav.home} crumbs={FLOW} at={1} />
      <div className="scroll pad">
        {issue && <p className="notice" role="alert">{issue}</p>}
        <p className="lead">בחרו למה מחזירים כל פריט ומה תרצו לקבל.</p>
        {items.map(item => {
          const sizes = exchangeOptions(item);
          const reason = REASONS[item.category].find(option => option.id === item.reason);
          const outcomeLabel = item.outcome === 'exchange'
            ? item.size ? `החלפה למידה ${item.size}` : 'חסרה מידה'
            : item.outcome === 'refund' ? 'זיכוי כספי' : 'יש לבחור סוג החזרה';
          const compatible = reason ? items.filter(other => !other.reason && REASONS[other.category].some(option => option.id === reason.id)) : [];
          return (
            <section className="card acc" key={item.key}>
              <button className="acc-head" aria-expanded={open === item.key} onClick={() => setOpen(open === item.key ? null : item.key)}>
                <Img src={item.img} className="acc-img" />
                <span className="item-text"><strong>{item.name}</strong><span className="muted">הזמנה <bdi>{item.orderId}</bdi> · {ils(item.price)}</span><span className={reason && item.outcome ? 'ok' : 'muted'}>
                  {reason ? `${reason.label} · ${outcomeLabel}` : 'יש לבחור סיבה'}
                </span></span>
                <Icon name={open === item.key ? 'down' : 'next'} size={18} />
              </button>
              {open === item.key && <div className="detail-fields">
                <label className="field">סיבת החזרה · {item.name}
                  <select value={item.reason ?? ''} onChange={e => {
                    const nextReason = e.target.value;
                    const invalidExchange = item.outcome === 'exchange' && !exchangeOptions({ ...item, reason: nextReason }).length;
                    save(item.key, invalidExchange ? { reason: nextReason, outcome: null, size: null } : { reason: nextReason });
                  }}>
                    <option value="" disabled>בחירת סיבה</option>
                    {REASONS[item.category].map(option => <option key={option.id} value={option.id}>{option.label}</option>)}
                  </select>
                </label>
                {compatible.length > 0 && <button className="link apply-reason" onClick={() => applyReason(reason.id, compatible)}>
                  החלת אותה סיבה גם על {compatible.length === 1 ? 'פריט מתאים נוסף' : `${compatible.length} פריטים מתאימים`}
                </button>}
                {reason && <fieldset className="choices"><legend>מה תרצו לקבל?</legend>
                  <label className="radio"><input type="radio" name={`outcome-${item.key}`} checked={item.outcome === 'refund'} onChange={() => save(item.key, { outcome: 'refund', size: null })} />זיכוי כספי</label>
                  {sizes.length > 0 && <label className="radio"><input type="radio" name={`outcome-${item.key}`} checked={item.outcome === 'exchange'} disabled={!sizes.some(size => size.available)} onChange={() => save(item.key, { outcome: 'exchange' })} />החלפת מידה</label>}
                  {!!sizes.length && !sizes.some(size => size.available) && <p className="muted">אין מידות חלופיות במלאי כרגע.</p>}
                </fieldset>}
                {item.outcome === 'exchange' && <label className="field">מידה חלופית · {item.variant}
                  <select value={item.size ?? ''} onChange={e => save(item.key, { size: e.target.value })}>
                    <option value="" disabled>בחירת מידה זמינה</option>
                    {sizes.map(size => <option key={size.label} value={size.label} disabled={!size.available}>{size.label}{size.available ? '' : ' — אזלה'}</option>)}
                  </select>
                </label>}
              </div>}
            </section>
          );
        })}
      </div>
      <footer className="bottom">
        <ReturnTotals quote={q} />
        <span className="sr" role="status">{applied}</span>
        {!q.detailsReady && <p className="hint">יש לבחור סיבה וסוג החזרה לכל פריט.</p>}
        <button className="btn primary block" disabled={!q.detailsReady} onClick={() => nav.go('delivery')}>המשך לדרך מסירה</button>
      </footer>
    </div>
  );
}

export function Refunds({ rows, final = false }) {
  if (!rows.length) return null;
  return (
    <section className="card money">
      <h2>{final ? 'פירוט הזיכוי' : 'זיכוי צפוי לפי הזמנה'}</h2>
      {rows.map(row => (
        <div className="money-order" key={row.orderId}>
          <strong>הזמנה <bdi>{row.orderId}</bdi></strong>
          <span className="muted">כרטיס שמסתיים ב־<bdi>{row.card}</bdi></span>
          <dl>
            <div><dt>סכום הפריטים</dt><dd>{ils(row.gross)}</dd></div>
            {row.deduction > 0 && <div><dt>ניכוי דמי שליח</dt><dd>{ils(row.deduction)}</dd></div>}
            <div><dt>זיכוי נטו</dt><dd><strong>{ils(row.net)}</strong></dd></div>
          </dl>
        </div>
      ))}
    </section>
  );
}

function ReturnedItems({ items, onEdit }) {
  return (
    <section className="card money">
      <div className="order-head">
        <h2>מה מוחזר?</h2>
        {onEdit && <button className="link edit" onClick={onEdit}>עריכת פריטים</button>}
      </div>
      {items.map(item => (
        <div key={item.key} className="line return-line">
          <Img src={item.img} className="acc-img" />
          <span className="item-text">
            <strong>{item.name}</strong>
            <span className="muted">הזמנה <bdi>{item.orderId}</bdi> · {ils(item.price)}</span>
            {onEdit ? null : <span className="muted">{REASONS[item.category].find(reason => reason.id === item.reason)?.label}</span>}
            <span>{item.outcome === 'exchange' ? `החלפה למידה ${item.size}` : 'זיכוי כספי'}</span>
          </span>
        </div>
      ))}
    </section>
  );
}

function RefundEstimate({ eta }) {
  return <p className="lead muted">
    {eta ? `צפי לזיכוי עד ${dateHe(eta)}, בהנחה שהפריטים ייקלטו ביום האיסוף.` : `צפי לזיכוי בתוך ${POLICY.refundBusinessDays} ימי עסקים מהקליטה.`}
    <span className="block">עדכון יישלח במייל המשויך לחשבון.</span>
  </p>;
}

function ReturnTotals({ quote: q, showDelivery = false }) {
  return <div className="sum-row return-totals" role="status">
    <div><span className="muted">סכום הזיכוי הצפוי</span><b>{ils(q.refund)}</b></div>
    {showDelivery && q.method && <>
      <div><span className="muted">עלות מסירה</span><b>{ils(q.cost)}</b></div>
      {q.dueNow > 0 && <div><span className="muted">לתשלום עכשיו</span><b>{ils(q.dueNow)}</b></div>}
    </>}
  </div>;
}

export function ReturnDelivery({ nav, draft, setDraft, today }) {
  const items = selectedItems(draft);
  const q = quote(items, draft, today);
  const exchange = items.some(item => item.outcome === 'exchange');
  const [picker, setPicker] = useState(false);
  const notes = {
    courier: exchange ? 'איסוף ומסירת המידה החלופית באותו ביקור' : 'איסוף מהבית ביום ובחלון שעות שתבחרו',
    store: exchange ? 'מוסרים את הפריט ומקבלים את המידה בחנות' : POLICY.store.address,
  };
  function choose(method) {
    setDraft(current => ({ ...current, method }));
    if (method === 'courier' && !validPickup(draft.pickup, today)) setPicker(true);
  }
  return (
    <div className="screen">
      <Header title="בחירת דרך מסירה" onBack={nav.back} onHome={nav.home} crumbs={FLOW} at={2} />
      <div className="scroll pad">
        <h2 className="section-title">איך מחזירים?</h2>
        <div className="card methods" role="radiogroup" aria-label="דרך מסירה">
          {Object.entries(METHODS).map(([method, info]) => {
            const { cost } = q.methods[method];
            const price = cost ? ils(cost) : method === 'courier' ? 'ללא עלות בגלל סיבה באחריות החנות' : 'ללא עלות';
            return <label className="method" key={method}>
              <input type="radio" name="method" checked={q.method === method} onChange={() => choose(method)} />
              <Icon name={info.icon} />
              <span className="item-text"><strong>{info.label}</strong><span className="muted">{notes[method]}</span>
                <span className="price-note">{price}</span>
              </span>
            </label>;
          })}
        </div>
        {q.method === 'courier' && <button className="slot" onClick={() => setPicker(true)}>
          <Icon name="calendar" /><span>{q.pickup ? <>{dateHe(q.pickup.day)} · <bdi>{q.pickup.window}</bdi></> : 'בחירת יום וחלון שעות'}</span>
          <span className="link">{q.pickup ? 'שינוי' : 'בחירה'}</span>
        </button>}
        <ReturnedItems items={items} onEdit={nav.editItems} />
      </div>
      <footer className="bottom">
        <ReturnTotals quote={q} showDelivery />
        {!q.ready && <p className="hint">נדרש להשלים {q.missing.join(' · ')}</p>}
        <button className="btn primary block" disabled={!q.ready} onClick={() => nav.go('review')}>לבדיקה בסיכום ההחזרה</button>
      </footer>
      {picker && <Sheet title="תיאום איסוף" onClose={() => setPicker(false)}>
        <PickupPicker today={today} value={q.pickup} onDone={pickup => { setDraft(current => ({ ...current, pickup })); setPicker(false); }} />
      </Sheet>}
    </div>
  );
}

export function ReturnReview({ nav, draft, today, confirm }) {
  const items = selectedItems(draft);
  const q = quote(items, draft, today);
  const [ask, setAsk] = useState(false);
  const reviewHeading = useRef(null);

  useEffect(() => {
    reviewHeading.current.focus();
  }, []);

  return (
    <div className="screen review-screen">
      <Header title="סיכום ההחזרה" onBack={nav.back} onHome={nav.home} crumbs={FLOW} at={3} />
      <div className="scroll pad">
        <section className="review-banner" aria-labelledby="review-heading">
          <span className="review-icon"><Icon name="list" /></span>
          <div>
            <h2 id="review-heading" ref={reviewHeading} tabIndex={-1}>בדיקה לפני פתיחת הבקשה</h2>
            <p>בדקו את פרטי ההחזרה. הבקשה תיפתח לאחר האישור.</p>
          </div>
        </section>
        <div className="review-receipt">
          {q.method && <section className="card task">
            <h2>דרך המסירה שבחרתם</h2>
            <p className="review-method"><Icon name={METHODS[q.method].icon} /><strong>{METHODS[q.method].label}</strong></p>
            {q.pickup && <p className="muted">{dateHe(q.pickup.day)} · <bdi>{q.pickup.window}</bdi></p>}
            {q.method === 'store' && <>
              <p className="muted">{POLICY.store.name} · {POLICY.store.address}</p>
              <p className="muted">ברקוד למסירה בקופה ייווצר אחרי אישור הבקשה, ויופיע במסך המעקב.</p>
            </>}
          </section>}
          <ReturnedItems items={items} />
          <Refunds rows={q.refunds} />
          {q.refunds.length > 0 && <RefundEstimate eta={q.eta} />}
        </div>
      </div>
      <footer className="bottom">
        <ReturnTotals quote={q} showDelivery />
        {!q.ready && <p className="hint">נדרש להשלים {q.missing.join(' · ')}</p>}
        <button className="btn primary block" disabled={!q.ready} onClick={() => setAsk(true)}>אישור החזרה</button>
        <button className="btn secondary block" onClick={nav.back}>חזרה לעריכת פרטי ההחזרה</button>
      </footer>
      {ask && <Sheet title="אישור בקשת החזרה" onClose={() => setAsk(false)}>
        <p>לפתוח את בקשת ההחזרה?
          {q.dueNow > 0 && <> האישור ידמה תשלום של <strong>{ils(q.dueNow)}</strong> לשליח.</>}
        </p>
        <button className="btn primary block" onClick={() => { setAsk(false); confirm(q.dueNow > 0); }}>אישור</button>
        <button className="btn secondary block" onClick={nav.back}>חזרה לעריכת פרטי ההחזרה</button>
      </Sheet>}
    </div>
  );
}
