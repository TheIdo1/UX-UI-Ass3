import { useState } from 'react';
import { CUSTOMER, HOME_PRODUCTS, IMG, ORDERS, POLICY, REASONS, TODAY } from './data.js';
import { blockReason, quote } from './rules.js';
import { Header, Icon, Img, Logo, RangeCalendar, Sheet, dateHe, ils } from './ui.jsx';

const FLOW = ['הזמנה', 'מוצרים', 'פרטי החזרה', 'סטטוס'];
const dateLong = d => d.toLocaleDateString('he-IL', { day: 'numeric', month: 'numeric', year: 'numeric' });
const orderById = id => ORDERS.find(o => o.id === id);
const returnableItems = (o, returns) => o.items.filter(i => !blockReason(i, o, TODAY, returns));

// 1 · Home
export function Home({ nav, notYet, openMenu }) {
  const [tab, setTab] = useState('נשים');
  return (
    <div className="screen">
      <header className="home-bar">
        <button className="icon-btn" onClick={openMenu} aria-label="תפריט"><Icon name="menu" /></button>
        <button className="icon-btn" onClick={notYet} aria-label="חיפוש"><Icon name="search" /></button>
        <Logo onClick={() => {}} />
        <button className="icon-btn" onClick={() => nav.go('profile')} aria-label="הפרופיל שלי"><Icon name="user" /></button>
        <button className="icon-btn" onClick={notYet} aria-label="סל הקניות"><Icon name="bag" /></button>
      </header>
      <div className="strip">משלוח חינם בהזמנה מעל 249 ₪ · החזרה עד 14 יום</div>
      <div className="tabs" role="tablist">
        {['נשים', 'גברים', 'ילדים', 'BEAUTY'].map(t => (
          <button key={t} role="tab" aria-selected={tab === t} className={tab === t ? 'tab on' : 'tab'} onClick={() => setTab(t)}>{t}</button>
        ))}
      </div>
      <div className="scroll">
        <div className="banner">
          <Img src={IMG.banner} />
          <div className="banner-text">
            <span className="banner-kicker">קולקציית קיץ</span>
            <strong>עד 40% הנחה</strong>
            <button className="btn light" onClick={notYet}>לקולקציה</button>
          </div>
        </div>
        <h2 className="section-title">חדש ב-DF</h2>
        <div className="grid">
          {HOME_PRODUCTS.map(p => (
            <button key={p.name} className="tile" onClick={notYet}>
              <Img src={p.img} />
              <span>{p.name}</span>
              <b>{ils(p.price)}</b>
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}

// Side menu reachable from home
export function Menu({ nav, close }) {
  const to = (...a) => { close(); nav.go(...a); };
  return (
    <div className="sheet-backdrop" onClick={close}>
      <nav className="drawer" aria-label="תפריט ראשי" onClick={e => e.stopPropagation()}>
        <div className="sheet-head"><Logo onClick={close} /><button className="icon-btn" onClick={close} aria-label="סגירה"><Icon name="close" /></button></div>
        <button className="row" onClick={() => to('profile')}><Icon name="user" />הפרופיל שלי</button>
        <button className="row" onClick={() => to('orders')}><Icon name="box" />ההזמנות שלי</button>
        <button className="row" onClick={() => to('orders', { returnMode: true })}><Icon name="return" />החזרת מוצרים</button>
        <button className="row" onClick={() => to('returns')}><Icon name="list" />ההחזרות שלי</button>
      </nav>
    </div>
  );
}

// 2 · Profile
export function Profile({ nav, notYet }) {
  const Row = ({ icon, label, onClick, muted }) => (
    <button className={muted ? 'row muted-row' : 'row'} onClick={onClick ?? notYet}>
      <Icon name={icon} /><span>{label}</span><Icon name="next" size={18} />
    </button>
  );
  return (
    <div className="screen">
      <Header title="החשבון שלי" onBack={nav.back} onHome={nav.home} />
      <div className="scroll pad">
        <div className="hello">
          <div className="avatar" aria-hidden="true">{CUSTOMER.first[0]}{CUSTOMER.last[0]}</div>
          <div><span className="muted">שלום,</span><strong>{CUSTOMER.first} {CUSTOMER.last}</strong></div>
        </div>
        <div className="group">
          <Row icon="box" label="ההזמנות שלי" onClick={() => nav.go('orders')} />
          <Row icon="return" label="החזרת מוצרים" onClick={() => nav.go('orders', { returnMode: true })} />
          <Row icon="list" label="ההחזרות שלי" onClick={() => nav.go('returns')} />
          <Row icon="help" label="צריך עזרה?" />
        </div>
        <div className="group">
          <Row icon="user" label="הפרטים שלי" muted />
          <Row icon="pin" label="כתובות" muted />
          <Row icon="card" label="אמצעי תשלום" muted />
        </div>
        <div className="group"><Row icon="logout" label="התנתקות" muted /></div>
      </div>
    </div>
  );
}

// 3 · Orders (returnMode = the "החזרת מוצרים" entry point)
export function Orders({ nav, returnMode, startReturn, returns }) {
  const orders = returnMode ? ORDERS.filter(o => returnableItems(o, returns).length) : ORDERS;
  return (
    <div className="screen">
      <Header title={returnMode ? 'החזרת מוצרים' : 'ההזמנות שלי'} onBack={nav.back} onHome={nav.home} crumbs={returnMode ? FLOW : null} at={0} />
      <div className="scroll pad">
        {returnMode && <p className="lead">מאיזו הזמנה מחזירים? מוצגות רק הזמנות שעדיין אפשר להחזיר מהן.</p>}
        {orders.map(o => {
          const left = POLICY.windowDays - Math.round((TODAY - o.delivered) / 864e5);
          const can = returnableItems(o, returns).length > 0;
          return (
            <article key={o.id} className="card order">
              <div className="order-head">
                <div><strong>הזמנה {o.id}</strong><span className="muted">נמסרה {dateLong(o.delivered)}</span></div>
                <span className="chip">נמסרה</span>
              </div>
              <div className="thumbs">{o.items.map(i => <Img key={i.id} src={i.img} alt={i.name} className="thumb" />)}</div>
              {can ? (
                <div className="order-foot">
                  <span className="muted">אפשר להחזיר עוד {left} ימים</span>
                  <button className="btn primary" onClick={() => startReturn(o.id)}>החזרת מוצרים</button>
                </div>
              ) : (
                <p className="blocked"><Icon name="lock" size={18} />{(whys => (whys.length === 1 ? `לא ניתן להחזיר: ${whys[0]}` : 'כל המוצרים כבר בהחזרה או לא ניתנים להחזרה'))([...new Set(o.items.map(i => blockReason(i, o, TODAY, returns)))])}</p>
              )}
            </article>
          );
        })}
      </div>
    </div>
  );
}

// 4 · Choose items
export function SelectItems({ nav, draft, setDraft, returns }) {
  const order = orderById(draft.orderId);
  const toggle = id => setDraft(d => ({ ...d, selected: d.selected.includes(id) ? d.selected.filter(x => x !== id) : [...d.selected, id] }));
  const n = draft.selected.length;
  return (
    <div className="screen">
      <Header title="אילו מוצרים מחזירים?" onBack={nav.back} onHome={nav.home} crumbs={FLOW} at={1} />
      <div className="scroll pad">
        <p className="lead">הזמנה {order.id} · אפשר לבחור כמה מוצרים, הם יישלחו יחד.</p>
        {order.items.map(i => {
          const why = blockReason(i, order, TODAY, returns);
          const on = draft.selected.includes(i.id);
          return (
            <label key={i.id} className={'item' + (why ? ' disabled' : '') + (on ? ' on' : '')}>
              <input type="checkbox" checked={on} disabled={!!why} onChange={() => toggle(i.id)} />
              <Img src={i.img} alt="" className="item-img" />
              <span className="item-text">
                <strong>{i.name}</strong>
                <span className="muted">{i.variant}</span>
                <b>{ils(i.price)}</b>
                {why && <span className="blocked"><Icon name="lock" size={16} />{why}</span>}
              </span>
            </label>
          );
        })}
      </div>
      <footer className="bottom">
        {!n && <p className="hint">יש לבחור לפחות מוצר אחד</p>}
        <button className="btn primary block" disabled={!n} onClick={() => nav.go('card')}>
          {n ? `המשך עם ${n === 1 ? 'מוצר אחד' : `${n} מוצרים`}` : 'המשך'}
        </button>
      </footer>
    </div>
  );
}

const METHOD_INFO = {
  courier: { icon: 'truck', label: 'שליח עד הבית', note: 'השליח אוסף מהדלת בטווח הימים שבוחרים' },
  post: { icon: 'mail', label: 'דואר ישראל', note: 'תווית משולמת מראש. שולחים מכל סניף דואר' },
  store: { icon: 'store', label: 'מסירה בחנות', note: `${POLICY.store.name} · ${POLICY.store.address}` },
};

// 5 · The return card (concept B): everything on one screen, live summary at the bottom
export function ReturnCard({ nav, draft, setDraft, confirm }) {
  const order = orderById(draft.orderId);
  const items = order.items.filter(i => draft.selected.includes(i.id)).map(i => ({ ...i, reason: draft.reasons[i.id] }));
  const q = quote(items, draft, TODAY);
  const [open, setOpen] = useState(() => items.find(i => !i.reason)?.id ?? null);
  const [cal, setCal] = useState(false);
  const setReason = (id, reason) => {
    setDraft(d => ({ ...d, reasons: { ...d.reasons, [id]: reason } }));
    setOpen(items.find(i => i.id !== id && !draft.reasons[i.id])?.id ?? null);
  };
  const pickMethod = m => { setDraft(d => ({ ...d, method: m })); if (m === 'courier' && !draft.range) setCal(true); };
  const costText = m => {
    if (!q.methods[m].cost) return 'ללא עלות';
    if (items.some(i => !i.reason)) return `${ils(q.methods[m].cost)}, או ללא עלות אם המוצר הגיע פגום או שגוי`;
    return `${ils(q.methods[m].cost)} · הסיבה שנבחרה באחריות הלקוח`;
  };

  return (
    <div className="screen">
      <Header title="פרטי ההחזרה" onBack={nav.back} onHome={nav.home} crumbs={FLOW} at={2} />
      <div className="scroll pad with-summary">
        <h2 className="section-title">למה מחזירים?</h2>
        {items.map(i => {
          const reasons = REASONS[i.category];
          const chosen = reasons.find(r => r.id === i.reason);
          const isOpen = open === i.id;
          return (
            <section key={i.id} className={'card acc' + (chosen ? '' : ' need')}>
              <button className="acc-head" aria-expanded={isOpen} onClick={() => setOpen(isOpen ? null : i.id)}>
                <Img src={i.img} alt="" className="acc-img" />
                <span className="item-text"><strong>{i.name}</strong><span className={chosen ? 'ok' : 'muted'}>{chosen ? chosen.label : 'יש לבחור סיבה'}</span></span>
                <b>{ils(i.price)}</b>
                <Icon name={isOpen ? 'next' : 'back'} size={18} />
              </button>
              {isOpen && (
                <div className="radios" role="radiogroup" aria-label={`סיבת ההחזרה של ${i.name}`}>
                  {reasons.map(r => (
                    <label key={r.id} className="radio">
                      <input type="radio" name={i.id} checked={i.reason === r.id} onChange={() => setReason(i.id, r.id)} />
                      <span>{r.label}</span>
                    </label>
                  ))}
                </div>
              )}
            </section>
          );
        })}

        <h2 className="section-title">איך מחזירים?</h2>
        <div className="card methods" role="radiogroup" aria-label="דרך ההחזרה">
          {Object.entries(METHOD_INFO).map(([m, info]) => {
            const opt = q.methods[m];
            return (
              <label key={m} className={'method' + (opt.ok ? '' : ' disabled') + (q.method === m ? ' on' : '')}>
                <input type="radio" name="method" checked={q.method === m} disabled={!opt.ok} onChange={() => pickMethod(m)} />
                <Icon name={info.icon} />
                <span className="item-text">
                  <strong>{info.label}</strong>
                  <span className="muted">{info.note}</span>
                  {opt.ok ? <span className="price-note">{costText(m)}</span> : <span className="blocked"><Icon name="lock" size={16} />{opt.why}</span>}
                </span>
              </label>
            );
          })}
          {q.method === 'courier' && (
            <button className="slot" onClick={() => setCal(true)}>
              <Icon name="calendar" />
              <span>{draft.range ? `איסוף: ${dateHe(draft.range[0])}${draft.range[1] > draft.range[0] ? ` עד ${dateHe(draft.range[1])}` : ''}` : 'בחירת מועד איסוף'}</span>
              <span className="link">{draft.range ? 'שינוי' : 'בחירה'}</span>
            </button>
          )}
        </div>

        <h2 className="section-title">לאן יוחזר הכסף?</h2>
        <div className="card refund-to"><Icon name="card" /><span>לכרטיס האשראי שמסתיים ב-{CUSTOMER.card}<span className="muted block">אותו אמצעי תשלום שבו שילמת</span></span></div>

        {q.storeFault && q.method === 'courier' && (
          <p className="terms">אם בבדיקה יימצא שהמוצר תקין ותואם להזמנה, ינוכו {ils(POLICY.courierFee)} דמי משלוח מהזיכוי. נעדכן לפני כל ניכוי.</p>
        )}
      </div>

      <footer className="bottom summary" aria-live="polite">
        <div className="sum-row">
          <div><span className="muted">זיכוי</span><b>{ils(q.refund)}</b></div>
          <div><span className="muted">עלות</span><b>{q.cost === null ? '—' : q.cost ? ils(q.cost) : 'ללא'}</b></div>
          <div><span className="muted">צפי לזיכוי</span><b>{q.eta ? `עד ${dateHe(q.eta)}` : q.method ? `${POLICY.refundBusinessDays} ימי עסקים` : '—'}</b></div>
        </div>
        {q.method && q.method !== 'courier' && <p className="hint">הזיכוי עד {POLICY.refundBusinessDays} ימי עסקים מרגע שהחבילה מגיעה אלינו</p>}
        {!q.ready && <p className="hint">חסר: {q.missing.join(' · ')}</p>}
        <button className="btn primary block" disabled={!q.ready} onClick={() => confirm(items, q)}>
          {q.cost ? `אשר ושלם ${ils(q.cost)} — זיכוי ${ils(q.refund)}` : `אשר החזרה — זיכוי ${ils(q.refund)}`}
        </button>
      </footer>

      {cal && (
        <Sheet title="מתי השליח יכול להגיע?" onClose={() => setCal(false)}>
          <RangeCalendar today={TODAY} value={draft.range} onDone={range => { setDraft(d => ({ ...d, range })); setCal(false); }} />
        </Sheet>
      )}
    </div>
  );
}

// 6 · Status of one return (shared status from product decision 2)
export const STEPS = method => ['נפתחה', 'אושרה', method === 'store' ? 'נמסרה בחנות' : method === 'post' ? 'נשלחה בדואר' : 'נאספה', 'התקבלה', 'נבדקה', 'זוכתה'];
const POST_ID = /^[A-Z]{2}\d{9}[A-Z]{2}$/;

export function Status({ nav, ret, update, fresh }) {
  const steps = STEPS(ret.method);
  const [tracking, setTracking] = useState(ret.post?.tracking ?? '');
  const [touched, setTouched] = useState(false);
  const [photo, setPhoto] = useState(ret.post?.photo ?? null);
  const [cal, setCal] = useState(false);
  const validId = POST_ID.test(tracking);

  return (
    <div className="screen">
      <Header title={`החזרה ${ret.id}`} onBack={nav.back} onHome={nav.home} crumbs={fresh ? FLOW : null} at={3} />
      <div className="scroll pad">
        {fresh && <div className="success"><Icon name="check" />ההחזרה נפתחה ואושרה. שלחנו אישור גם למייל.</div>}

        <ol className="timeline" aria-label="שלבי ההחזרה">
          {steps.map((s, i) => (
            <li key={s} className={i < ret.step ? 'done' : i === ret.step ? 'now' : ''}>
              <span className="dot" aria-hidden="true">{i < ret.step ? <Icon name="check" size={14} /> : null}</span>
              <span>{s}{i === ret.step && <span className="sr"> (השלב הנוכחי)</span>}</span>
            </li>
          ))}
        </ol>
        <p className="eta">זיכוי של <b>{ils(ret.refund)}</b> לכרטיס שמסתיים ב-{CUSTOMER.card} · {ret.eta ? `צפי: עד ${dateHe(ret.eta)}` : `עד ${POLICY.refundBusinessDays} ימי עסקים מרגע שהחבילה מגיעה אלינו`}</p>

        {ret.method === 'courier' && (
          <section className="card task">
            <h2><Icon name="truck" />איסוף בשליח</h2>
            <p>השליח יגיע באחד הימים {dateHe(ret.range[0])}{ret.range[1] > ret.range[0] ? ` עד ${dateHe(ret.range[1])}` : ''}, בשעות 9:00–17:00. נשלח הודעה בבוקר יום האיסוף.</p>
            <button className="btn secondary" onClick={() => setCal(true)}>שינוי מועד האיסוף</button>
          </section>
        )}

        {ret.method === 'post' && ret.step < 2 && (
          <section className="card task">
            <h2><Icon name="mail" />שלחת בדואר? נשאר עוד צעד</h2>
            <p className="muted">מספר האסמכתא מופיע על הקבלה מהדואר. בעזרתו נוכל לעקוב אחרי החבילה.</p>
            <label className="field">
              <span>מספר אסמכתא</span>
              <input dir="ltr" inputMode="text" placeholder="RR123456789IL" value={tracking} maxLength={13}
                onChange={e => setTracking(e.target.value.toUpperCase().replace(/\s/g, ''))} onBlur={() => setTouched(true)}
                aria-invalid={touched && !validId} aria-describedby="trk-err" />
            </label>
            {touched && tracking && !validId && <p id="trk-err" className="error">המספר צריך להיות 13 תווים: 2 אותיות, 9 ספרות ו-2 אותיות, למשל RR123456789IL</p>}
            <label className="field photo">
              <span>תמונה של החבילה</span>
              <input type="file" accept="image/*" capture="environment" onChange={e => e.target.files[0] && setPhoto(URL.createObjectURL(e.target.files[0]))} />
              {photo ? <img className="photo-preview" src={photo} alt="החבילה שצולמה" /> : <span className="photo-drop"><Icon name="camera" />צילום או בחירה מהגלריה</span>}
            </label>
            <button className="btn primary block" disabled={!validId || !photo} onClick={() => update({ step: 2, post: { tracking, photo } })}>
              {!validId ? 'יש להזין מספר אסמכתא' : !photo ? 'יש לצרף תמונה של החבילה' : 'שמירה ועדכון שנשלחה'}
            </button>
          </section>
        )}
        {ret.method === 'post' && ret.step >= 2 && (
          <section className="card task">
            <h2><Icon name="mail" />נשלחה בדואר</h2>
            <p>אסמכתא <span dir="ltr">{ret.post.tracking}</span>. נעדכן כשהחבילה תגיע אלינו.</p>
            <img className="photo-preview" src={ret.post.photo} alt="החבילה שצולמה" />
          </section>
        )}

        {ret.method === 'store' && (
          <section className="card task">
            <h2><Icon name="store" />מסירה בחנות</h2>
            <p>{POLICY.store.name} · {POLICY.store.address}<span className="muted block">{POLICY.store.hours}</span></p>
            <Barcode value={ret.id} />
            <p className="muted center">מציגים את הברקוד בקופה, ומקבלים אישור מסירה במקום.</p>
          </section>
        )}

        <h2 className="section-title">מה מוחזר</h2>
        <div className="card">
          {ret.items.map(i => (
            <div key={i.id} className="line">
              <Img src={i.img} alt="" className="thumb" />
              <span className="item-text"><strong>{i.name}</strong><span className="muted">{REASONS[i.category].find(r => r.id === i.reason).label}</span></span>
              <b>{ils(i.price)}</b>
            </div>
          ))}
          {ret.cost > 0 && <div className="line"><span className="item-text muted">שולם עבור שליח</span><b>{ils(ret.cost)}</b></div>}
        </div>
        {fresh && <button className="btn secondary block" onClick={() => nav.reset('returns')}>לכל ההחזרות שלי</button>}
      </div>

      {cal && (
        <Sheet title="מועד איסוף חדש" onClose={() => setCal(false)}>
          <RangeCalendar today={TODAY} value={ret.range} onDone={range => { update({ range, eta: quote(ret.items, { method: 'courier', range }, TODAY).eta }); setCal(false); }} />
        </Sheet>
      )}
    </div>
  );
}

function Barcode({ value }) {
  const bars = [...value].flatMap(c => c.charCodeAt(0).toString(2).split('').map(Number));
  return (
    <svg className="barcode" viewBox={`0 0 ${bars.length * 3} 60`} role="img" aria-label={`ברקוד ${value}`}>
      {bars.map((b, i) => <rect key={i} x={i * 3} width={b ? 2 : 1} height="60" />)}
    </svg>
  );
}

// 7 · My returns
export function Returns({ nav, returns }) {
  return (
    <div className="screen">
      <Header title="ההחזרות שלי" onBack={nav.back} onHome={nav.home} />
      <div className="scroll pad">
        {!returns.length && <p className="lead">אין החזרות פתוחות. אפשר לפתוח החזרה מתוך "ההזמנות שלי".</p>}
        {returns.map(r => (
          <button key={r.id} className="card order linkcard" onClick={() => nav.go('status', { id: r.id })}>
            <div className="order-head">
              <div><strong>החזרה {r.id}</strong><span className="muted">מהזמנה {r.orderId} · נפתחה {dateLong(r.created)}</span></div>
              <span className="chip">{STEPS(r.method)[r.step]}</span>
            </div>
            <div className="thumbs">{r.items.map(i => <Img key={i.id} src={i.img} alt={i.name} className="thumb" />)}</div>
            <span className="muted">זיכוי {ils(r.refund)}</span>
          </button>
        ))}
        {!!returns.length && <button className="btn secondary block" onClick={() => nav.go('orders', { returnMode: true })}>פתיחת החזרה נוספת</button>}
      </div>
    </div>
  );
}
