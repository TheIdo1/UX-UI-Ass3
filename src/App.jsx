import { useEffect, useReducer, useRef, useState } from 'react';
import { currentDay, CUSTOMER, ORDERS } from './data.js';
import { SEED_RETURNS } from './seed.js';
import { blockReason, canChangePickup, exchangeOptions, itemKey, quote, validPickup } from './rules.js';
import { Home, Menu, Profile } from './screens.jsx';
import { Orders, ReturnDelivery, ReturnDetails, ReturnReview, SelectItems, selectedItems } from './returnFlow.jsx';
import { createReturnState, returnReducer } from './returnState.js';
import { Returns, Status } from './returnStatus.jsx';
import { WorkerDemo } from './workerDemo.jsx';
import { Sheet, Toast } from './ui.jsx';

const DRAFT_SCREENS = new Set(['select', 'details', 'delivery', 'review', 'editItems']);
const EMPTY = { id: null, selected: [], details: {}, method: null, pickup: null };
const modeFromHash = () => window.location.hash.slice(1);

export default function App() {
  const [stack, setStack] = useState([{ name: 'home' }]);
  const [draft, setDraft] = useState(EMPTY);
  const [{ returns, notifications }, dispatch] = useReducer(returnReducer, undefined, () => createReturnState(Date.now(), SEED_RETURNS));
  const [menu, setMenu] = useState(false);
  const [toast, setToast] = useState('');
  const [issue, setIssue] = useState('');
  const [exit, setExit] = useState(null);
  const [today, setToday] = useState(currentDay);
  const [mode, setMode] = useState(modeFromHash);
  const timer = useRef();
  const confirming = useRef(false);
  const nextReturnNumber = useRef(5101);
  const top = stack[stack.length - 1];

  useEffect(() => {
    const onHashChange = () => setMode(modeFromHash());
    const checkDay = () => {
      const day = currentDay();
      setToday(previous => previous.getTime() === day.getTime() ? previous : day);
    };
    const clock = window.setInterval(checkDay, 60_000);
    window.addEventListener('focus', checkDay);
    window.addEventListener('hashchange', onHashChange);
    return () => {
      clearTimeout(timer.current);
      window.clearInterval(clock);
      window.removeEventListener('focus', checkDay);
      window.removeEventListener('hashchange', onHashChange);
    };
  }, []);

  function returnTo(name) {
    setStack(current => current.slice(0, current.findIndex(screen => screen.name === name) + 1));
  }
  const goHome = () => setStack([{ name: 'home' }]);
  const goBack = () => setStack(current => current.length > 1 ? current.slice(0, -1) : current);
  const nav = {
    go: (name, params = {}) => {
      setIssue('');
      setStack(current => [...current, { name, ...params }]);
    },
    back: () => {
      if (top.name === 'select') {
        setExit('back');
        return;
      }
      if (top.name === 'editItems') setDraft(top.snapshot);
      setIssue('');
      goBack();
    },
    home: () => {
      if (DRAFT_SCREENS.has(top.name)) setExit('home');
      else goHome();
    },
    reset: name => setStack([{ name: 'home' }, { name: 'profile' }, { name }]),
    showAllOrders: () => setStack(current => [...current.slice(0, -1), { ...top, showAll: true }]),
    editItems: () => nav.go('editItems', { snapshot: draft }),
    saveItems: () => {
      const items = selectedItems(draft);
      const detailsReady = quote(items, draft, today).detailsReady;
      setStack(current => {
        const end = detailsReady ? current.length - 1 : current.findIndex(screen => screen.name === 'details') + 1;
        return current.slice(0, end).map(screen => screen.name === 'select' && screen.firstOrder &&
          items.some(item => item.orderId !== screen.firstOrder) ? { ...screen, showAll: true } : screen);
      });
    },
  };
  function discardDraft() {
    setDraft(EMPTY);
    setIssue('');
    if (exit === 'home') goHome();
    else goBack();
    setExit(null);
  }
  function notify(message) {
    setToast(message);
    clearTimeout(timer.current);
    timer.current = setTimeout(() => setToast(''), 2500);
  }
  function startReturn(firstOrder) {
    confirming.current = false;
    const id = `R-${nextReturnNumber.current++}`;
    setDraft({ ...EMPTY, id });
    nav.go('select', { firstOrder });
  }
  function confirm(paid) {
    if (confirming.current) return;
    const date = currentDay();
    setToday(date);
    const items = selectedItems(draft);
    const unavailable = ORDERS.flatMap(order => order.items.filter(item =>
      draft.selected.includes(itemKey(order.id, item.id)) && blockReason(item, order, date, returns)
    ).map(item => ({ key: itemKey(order.id, item.id), name: item.name })));
    if (unavailable.length) {
      const keys = new Set(unavailable.map(item => item.key));
      setDraft(current => ({
        ...current,
        selected: current.selected.filter(key => !keys.has(key)),
        details: Object.fromEntries(Object.entries(current.details).filter(([key]) => !keys.has(key))),
      }));
      setIssue(`הזכאות השתנתה עבור ${unavailable.map(item => item.name).join(', ')}. שאר הבחירות נשמרו.`);
      returnTo('select');
      return;
    }
    const missingSize = items.find(item => item.outcome === 'exchange' &&
      !exchangeOptions(item).some(size => size.available && size.label === item.size));
    if (missingSize) {
      setIssue(`המידה שנבחרה עבור ${missingSize.name} אינה זמינה. בחרו מידה אחרת או זיכוי.`);
      returnTo('details');
      return;
    }
    const q = quote(items, draft, date);
    if (!q.ready || (q.dueNow > 0 && !paid)) {
      notify('בדקו את הסיכום והשלימו את הפרטים המעודכנים.');
      return;
    }
    confirming.current = true;
    const { id } = draft;
    const { method, pickup, cost, refund, refunds, eta, dueNow } = q;
    dispatch({ type: 'create', request: {
      id, customer: CUSTOMER, items, method, pickup, cost, refund, refunds, eta, dueNow, created: new Date(), step: 0,
      log: [{ at: new Date(), text: 'הבקשה נפתחה באפליקציה' }],
    } });
    setDraft(EMPTY);
    setStack([{ name: 'home' }, { name: 'profile' }, { name: 'returns' }, { name: 'status', id, fresh: true }]);
  }
  const cancel = id => dispatch({ type: 'cancel', id, createdAt: Date.now() });
  // `expectedStep` is the step the worker saw; a stale double click is ignored in the reducer.
  const updateFromWorker = (id, expectedStep, patch, text, event) =>
    dispatch({ type: 'worker', id, expectedStep, patch, text, event, createdAt: Date.now() });
  const mine = returns.filter(ret => ret.customer === CUSTOMER);
  function changePickup(id, pickup) {
    const date = currentDay();
    setToday(date);
    const ret = returns.find(entry => entry.id === id);
    if (!canChangePickup(ret, date) || !validPickup(pickup, date)) {
      notify('לא ניתן לשנות למועד האיסוף שנבחר.');
      return;
    }
    dispatch({ type: 'reschedule', id, pickup, today: date });
  }
  const props = { nav, today, draft, setDraft, issue, startReturn, returns: mine, cancel, notYet: () => notify('לא חלק מאב־הטיפוס') };
  let screen;
  switch (top.name) {
    case 'profile': screen = <Profile {...props} />; break;
    case 'orders': screen = <Orders {...props} />; break;
    case 'select': screen = <SelectItems {...props} firstOrder={top.firstOrder} showAll={top.showAll} />; break;
    case 'editItems': screen = <SelectItems {...props} editing />; break;
    case 'details': screen = <ReturnDetails {...props} />; break;
    case 'delivery': screen = <ReturnDelivery {...props} />; break;
    case 'review': screen = <ReturnReview {...props} confirm={confirm} />; break;
    case 'returns': screen = <Returns {...props} />; break;
    case 'status': {
      const ret = returns.find(r => r.id === top.id);
      screen = <Status key={ret.id} {...props} ret={ret} changePickup={pickup => changePickup(ret.id, pickup)} fresh={top.fresh} />;
      break;
    }
    default:
      screen = <Home {...props}
        openMenu={() => setMenu(true)}
        notifications={notifications}
        onRead={id => dispatch({ type: 'read', id })}
        onReadAll={() => dispatch({ type: 'readAll' })}
        onOpenReturn={id => nav.go('status', { id })} />;
  }
  return (
    <main className="demo" dir="rtl" lang="he">
      {mode !== 'customer' && <nav className="demo-nav" aria-label="תצוגות אב הטיפוס">
        <a href="#" aria-current={mode !== 'worker' && mode !== 'both' ? 'page' : undefined}>לקוחה</a>
        <a href="#worker" aria-current={mode === 'worker' ? 'page' : undefined}>מרכז החזרות</a>
        <a href="#both" aria-current={mode === 'both' ? 'page' : undefined}>שני הממשקים</a>
      </nav>}
      <div className="demo-layout">
        <div className="phone" hidden={mode === 'worker'}>
          {screen}
          {menu && <Menu nav={nav} startReturn={startReturn} close={() => setMenu(false)} />}
          {exit && <Sheet title="לצאת מתהליך ההחזרה?" onClose={() => setExit(null)}>
            <p>הטיוטה הנוכחית והבחירות בה יימחקו אם תצאו עכשיו.</p>
            <button className="btn primary block" onClick={() => setExit(null)}>המשך בהחזרה</button>
            <button className="btn danger block" onClick={discardDraft}>יציאה וביטול הטיוטה</button>
          </Sheet>}
          <Toast text={toast} />
        </div>
        {(mode === 'worker' || mode === 'both') && <WorkerDemo returns={returns} onAction={updateFromWorker} today={today} />}
      </div>
    </main>
  );
}
