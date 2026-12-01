import { useRef, useState } from 'react';
import { TODAY } from './data.js';
import { Home, Menu, Orders, Profile, ReturnCard, Returns, SelectItems, Status } from './screens.jsx';
import { Toast } from './ui.jsx';

const EMPTY = { orderId: null, selected: [], reasons: {}, method: null, range: null };

export default function App() {
  // A stack of screens, so "back" always returns to where the user came from.
  const [stack, setStack] = useState([{ name: 'home' }]);
  const [draft, setDraft] = useState(EMPTY);
  const [returns, setReturns] = useState([]);
  const [menu, setMenu] = useState(false);
  const [toast, setToast] = useState('');
  const timer = useRef();

  const nav = {
    go: (name, params = {}) => setStack(s => [...s, { name, ...params }]),
    back: () => setStack(s => (s.length > 1 ? s.slice(0, -1) : s)),
    home: () => setStack([{ name: 'home' }]),
    reset: (name, params = {}) => setStack([{ name: 'home' }, { name: 'profile' }, { name, ...params }]),
  };
  const notYet = () => {
    setToast('לא חלק מאב-הטיפוס');
    clearTimeout(timer.current);
    timer.current = setTimeout(() => setToast(''), 1800);
  };
  const startReturn = orderId => {
    if (draft.orderId !== orderId) setDraft({ ...EMPTY, orderId });
    nav.go('select');
  };
  const confirm = (items, q) => {
    const id = 'R-' + String(5100 + returns.length + 1);
    setReturns(r => [{ id, orderId: draft.orderId, items, method: q.method, range: draft.range, cost: q.cost, refund: q.refund, eta: q.eta, created: TODAY, step: 1 }, ...r]);
    setDraft(EMPTY);
    // The finished flow is not kept in history: back from the new status goes to "my returns".
    setStack([{ name: 'home' }, { name: 'profile' }, { name: 'returns' }, { name: 'status', id, fresh: true }]);
  };
  const update = id => patch => setReturns(r => r.map(x => (x.id === id ? { ...x, ...patch } : x)));

  const top = stack[stack.length - 1];
  const props = { nav, notYet };
  let screen;
  switch (top.name) {
    case 'profile': screen = <Profile {...props} />; break;
    case 'orders': screen = <Orders {...props} returnMode={top.returnMode} startReturn={startReturn} returns={returns} />; break;
    case 'select': screen = <SelectItems {...props} draft={draft} setDraft={setDraft} returns={returns} />; break;
    case 'card': screen = <ReturnCard {...props} draft={draft} setDraft={setDraft} confirm={confirm} />; break;
    case 'returns': screen = <Returns {...props} returns={returns} />; break;
    case 'status': {
      const ret = returns.find(r => r.id === top.id);
      screen = <Status key={ret.id + ret.step} {...props} ret={ret} update={update(ret.id)} fresh={top.fresh} />;
      break;
    }
    default: screen = <Home {...props} openMenu={() => setMenu(true)} />;
  }

  return (
    <div className="phone" dir="rtl" lang="he">
      {screen}
      {menu && <Menu nav={nav} close={() => setMenu(false)} />}
      <Toast text={toast} />
    </div>
  );
}
