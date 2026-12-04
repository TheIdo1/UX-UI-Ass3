import { useState } from 'react';
import { ISSUES, POLICY } from './data.js';
import { ReturnBarcode } from './returnBarcode.jsx';
import { canCancel, canChangePickup, correctionTotal, groupItems } from './rules.js';
import { Refunds } from './returnFlow.jsx';
import { Header, Icon, Img, PickupPicker, Sheet, count, dateHe, ils } from './ui.jsx';

export const stages = ret => [
  'אושרה',
  ret.method === 'courier' ? 'נאספה' : 'נמסרה בחנות',
  'התקבלה', 'נבדקה', 'הטיפול הסתיים',
];

export const statusLabel = ret => {
  if (ret.cancelled) return 'בוטלה';
  return ret.delay ? 'הטיפול מתעכב' : stages(ret)[ret.step];
};

function CancelReturn({ ret, cancel }) {
  const [ask, setAsk] = useState(false);
  if (!canCancel(ret)) return null;
  return (
    <>
      <button className="btn danger block" onClick={() => setAsk(true)}>ביטול ההחזרה</button>
      {ask && <Sheet title="לבטל את בקשת ההחזרה?" onClose={() => setAsk(false)}>
        <p>בקשה <bdi>{ret.id}</bdi> תבוטל. כדי להחזיר את הפריטים בהמשך, יהיה עליכם לפתוח בקשה חדשה בתוך חלון ההחזרה.</p>
        {ret.method === 'courier' && <p>גם האיסוף המתואם יבוטל.</p>}
        <button className="btn primary block" onClick={() => setAsk(false)}>השארת הבקשה פעילה</button>
        <button className="btn danger block" onClick={() => { setAsk(false); cancel(ret.id); }}>אישור ביטול ההחזרה</button>
      </Sheet>}
    </>
  );
}

function CarrierDetails({ ret, changePickup, today }) {
  const [picker, setPicker] = useState(false);
  const exchanges = ret.items.some(item => item.outcome === 'exchange');
  if (!canCancel(ret)) return null;

  if (ret.method === 'courier') {
    const allowed = canChangePickup(ret, today);
    return (
      <section className="card task">
        <h2><Icon name="truck" />איסוף בשליח</h2>
        <p>{dateHe(ret.pickup.day)} · <bdi>{ret.pickup.window}</bdi></p>
        <p className="muted">{exchanges ? 'הכינו את הפריטים. באותו ביקור תקבלו את המידה החלופית.' : 'הכינו את הפריטים הארוזים למסירה לשליח.'}</p>
        <button className="btn secondary" disabled={!allowed} onClick={() => setPicker(true)}>שינוי מועד האיסוף</button>
        <p className="muted pickup-note">{allowed ? 'אפשר לשנות את המועד עד תחילת היום שלפני האיסוף.' : 'שינוי המועד נסגר יום לפני האיסוף.'}</p>
        {picker && allowed && <Sheet title="שינוי מועד איסוף" onClose={() => setPicker(false)}>
          <PickupPicker today={today} value={ret.pickup} onDone={pickup => {
            changePickup(pickup);
            setPicker(false);
          }} />
        </Sheet>}
      </section>
    );
  }

  return (
    <section className="card task">
      <h2><Icon name="store" />מסירה בחנות</h2>
      <p>{POLICY.store.name} · {POLICY.store.address}<span className="muted block">{POLICY.store.hours}</span></p>
      <ReturnBarcode value={ret.id} />
      <p className="muted center">{exchanges ? 'המידה החלופית שמורה בחנות. הציגו את הברקוד בקופה כדי למסור את הפריטים ולקבל אותה.' : 'הציגו את הברקוד בקופה בעת מסירת הפריטים.'}</p>
    </section>
  );
}

// Customer wording for what the returns center recorded on each item.
function itemStatus(item, ret) {
  if (item.received === false) return { bad: true, text: 'הפריט לא התקבל במרכז ההחזרות', next: 'אם מסרת אותו, פנו לשירות הלקוחות עם מספר ההחזרה.' };
  if (item.check?.ok === false) {
    const issue = ISSUES.find(entry => entry.id === item.check.issue)?.customer;
    return item.outcome === 'exchange'
      ? { bad: true, text: `נמצאה בעיה בבדיקה: ${issue}`, next: 'נציג ייצור איתך קשר תוך יום עסקים.' }
      : { bad: true, text: `לא אושר לזיכוי: ${issue}`, next: 'הפריט יישלח אליך בחזרה ללא עלות.' };
  }
  if (item.outcome === 'refund') {
    if (ret.refunded) return { text: 'הזיכוי אושר' };
    return { text: item.check?.ok ? 'הפריט נבדק ואושר · הזיכוי בטיפול' : 'הזיכוי ממתין לטיפול' };
  }
  if (ret.step > 0) return { text: 'המידה החלופית נמסרה' };
  return { text: ret.method === 'store' ? 'המידה החלופית שמורה בחנות' : 'המידה החלופית תימסר באיסוף' };
}

const ItemStatus = ({ text, bad, next }) => <>
  <span className={bad ? 'item-problem' : 'ok'}>{text}</span>
  {next && <span className="muted">{next}</span>}
</>;

function Corrections({ ret }) {
  if (!ret.corrections?.length) return null;
  return (
    <section className="card money">
      <h2>תיקון לזיכוי</h2>
      {ret.corrections.map(c => <div className="money-order" key={c.id}>
        <strong>זיכוי משלים {ils(c.amount)}</strong>
        <span className="muted">הזמנה <bdi>{c.orderId}</bdi> · כרטיס שמסתיים ב־<bdi>{c.card}</bdi> · {c.reason}</span>
      </div>)}
      <p className="money-order"><strong>סה״כ זוכה: {ils(ret.refund + correctionTotal(ret))}</strong></p>
    </section>
  );
}

function Timeline({ ret }) {
  return (
    <ol className="timeline" aria-label="שלבי ההחזרה">
      {stages(ret).map((stage, i) => {
        const state = i < ret.step ? 'done' : i === ret.step ? 'now' : 'later';
        return (
          <li key={stage} aria-current={state === 'now' ? 'step' : undefined} className={state}>
            <span className="dot" aria-hidden="true">{state === 'done' && <Icon name="check" size={14} />}</span>
            <span>{stage}</span>
            <span className="stage-note">{state === 'done' ? 'הושלם' : state === 'now' ? 'שלב נוכחי' : 'בהמשך'}</span>
          </li>
        );
      })}
    </ol>
  );
}

export function Status({ nav, ret, changePickup, cancel, fresh, today }) {
  return (
    <div className="screen">
      <Header title={<>החזרה <bdi>{ret.id}</bdi></>} onBack={nav.back} onHome={nav.home} />
      <div className="scroll pad">
        {ret.cancelled ? <div className="notice cancelled" role="status">
          <strong>בקשת ההחזרה בוטלה</strong>
          <span>אין צורך למסור את הפריטים.</span>
          {ret.dueNow > 0 && <span>חיוב השליח המדומה בוטל.</span>}
        </div> : <>
          {ret.delay ? <div className="notice" role="status"><strong>הטיפול מתעכב</strong><span>{ret.delay.reason}</span><span>צפי מעודכן עד {dateHe(ret.delay.until)}</span></div>
            : fresh && ret.step === 0 && <div className="success" role="status"><Icon name="check" />בקשת ההחזרה אושרה</div>}
          <Timeline ret={ret} />
          {ret.refunds.length > 0 && !ret.refunded && !ret.delay && <p className="eta">
            {ret.eta ? `צפי לזיכוי עד ${dateHe(ret.eta)}` : `צפי לזיכוי בתוך ${POLICY.refundBusinessDays} ימי עסקים מהקליטה`}
            <span className="block muted">עדכון יישלח במייל המשויך לחשבון.</span>
          </p>}
          <CarrierDetails ret={ret} changePickup={changePickup} today={today} />
        </>}
        <h2 className="section-title">הפריטים בבקשה</h2>
        {groupItems(ret.items).map(([orderId, lines]) => (
          <section key={orderId} className="card money">
            <h2>הזמנה <bdi>{orderId}</bdi></h2>
            {lines.map(item => <div key={item.key} className="line">
              <Img src={item.img} className="thumb" />
              <span className="item-text">
                <strong>{item.name}</strong>
                <span className="muted">{item.outcome === 'exchange' ? `החלפה למידה ${item.size}` : 'זיכוי כספי'}</span>
                {!ret.cancelled && <ItemStatus {...itemStatus(item, ret)} />}
              </span>
            </div>)}
          </section>
        ))}
        {!ret.cancelled && <>
          <Refunds rows={ret.refunds} final={ret.refunded} />
          <Corrections ret={ret} />
          {ret.dueNow > 0 && <p className="card">תשלום שבוצע עבור השליח <strong>{ils(ret.dueNow)}</strong></p>}
        </>}
        <CancelReturn ret={ret} cancel={cancel} />
        {fresh && <button className="btn secondary block" onClick={() => nav.reset('returns')}>לכל ההחזרות שלי</button>}
      </div>
    </div>
  );
}

function ReturnPolicy({ onClose }) {
  return (
    <Sheet title="מדיניות החזרות וביטולים" onClose={onClose}>
      <div className="return-policy">
        <section>
          <h3>זכאות ועלות החזרה</h3>
          <p>אפשר לפתוח בקשת החזרה עד סוף היום ה־{POLICY.windowDays} ממסירת כל פריט. במסך בחירת הפריטים מופיעים המועד האחרון או הסיבה שפריט אינו זמין להחזרה.</p>
          <p>מסירה בחנות ללא עלות. שליח עולה {ils(POLICY.courierFee)} לבקשה, והאיסוף חינם כאשר סיבת החזרה היא באחריות החנות.</p>
          <p>הזיכוי צפוי בתוך {POLICY.refundBusinessDays} ימי עסקים מקליטת הפריטים, לאמצעי התשלום המקורי.</p>
        </section>
        <section>
          <h3>עד מתי אפשר לבטל?</h3>
          <ul>
            <li><strong>שליח:</strong> אפשר לבטל עד איסוף הפריטים.</li>
            <li><strong>מסירה בחנות:</strong> אפשר לבטל עד מסירת הפריטים בקופה.</li>
          </ul>
          <p>כדי לבטל, לחצו על ״ביטול ההחזרה״ ברשימה או בפרטי הבקשה. לאחר ביטול אפשר לפתוח בקשה חדשה כל עוד מועד ההחזרה של הפריט בתוקף.</p>
        </section>
        <section>
          <h3>עד מתי אפשר לשנות מועד איסוף?</h3>
          <p>שינוי המועד נסגר בתחילת היום שלפני האיסוף. לדוגמה, לאיסוף ביום חמישי אפשר לשנות את המועד עד סוף יום שלישי.</p>
        </section>
      </div>
    </Sheet>
  );
}

export function Returns({ nav, returns, startReturn, cancel }) {
  const [showPolicy, setShowPolicy] = useState(false);
  return (
    <div className="screen">
      <Header title="ההחזרות שלי" onBack={nav.back} onHome={nav.home} action={
        <button className="icon-btn policy-trigger" aria-label="מידע על מדיניות החזרות וביטולים"
          aria-haspopup="dialog" onClick={() => setShowPolicy(true)}>
          <Icon name="info" />
        </button>
      } />
      <div className="scroll pad">
        {!returns.length && <p className="lead">עדיין אין בקשות החזרה.</p>}
        {returns.map(ret => (
          <article key={ret.id} className="card order">
            <button className="linkcard return-link" onClick={() => nav.go('status', { id: ret.id })}>
              <div className="order-head">
                <div><strong>החזרה <bdi>{ret.id}</bdi></strong><span className="muted">נפתחה {dateHe(ret.created)} · {count(ret.items.length)}</span></div>
                <span className={ret.cancelled ? 'chip cancelled' : 'chip'}>{statusLabel(ret)}</span>
                <Icon name="next" size={20} />
              </div>
              <div className="thumbs">{ret.items.map(item => <Img key={item.key} src={item.img} alt={item.name} className="thumb" />)}</div>
              {!ret.cancelled && <span className="muted">{ret.refunds.length > 0 ? `זיכוי ${ils(ret.refund + correctionTotal(ret))}` : 'החלפת מידה'}</span>}
            </button>
            <CancelReturn ret={ret} cancel={cancel} />
          </article>
        ))}
      </div>
      <footer className="bottom new-return-bar">
        <button className="btn primary block" onClick={() => startReturn()}>
          <Icon name="plus" size={20} />
          יצירת החזרה חדשה
        </button>
      </footer>
      {showPolicy && <ReturnPolicy onClose={() => setShowPolicy(false)} />}
    </div>
  );
}
