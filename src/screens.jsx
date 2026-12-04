import { useState } from 'react';
import { CUSTOMER, HOME_PRODUCTS, IMG } from './data.js';
import { Notifications } from './notifications.jsx';
import { Header, Icon, Img, Logo, ils } from './ui.jsx';

// 1 · Home
export function Home({ nav, notYet, openMenu, notifications, onRead, onReadAll, onOpenReturn }) {
  const [tab, setTab] = useState('נשים');
  return (
    <div className="screen">
      <header className="home-bar">
        <button className="icon-btn" onClick={openMenu} aria-label="תפריט"><Icon name="menu" /></button>
        <button className="icon-btn" onClick={notYet} aria-label="חיפוש"><Icon name="search" /></button>
        <Logo onClick={() => {}} />
        <button className="icon-btn" onClick={() => nav.go('profile')} aria-label="הפרופיל שלי"><Icon name="user" /></button>
        <Notifications notifications={notifications} onRead={onRead} onReadAll={onReadAll} onOpenReturn={onOpenReturn} />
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
export function Menu({ nav, close, startReturn }) {
  const to = (...a) => { close(); nav.go(...a); };
  return (
    <div className="sheet-backdrop" onClick={close}>
      <nav className="drawer" aria-label="תפריט ראשי" onClick={e => e.stopPropagation()}>
        <div className="sheet-head"><Logo onClick={close} /><button className="icon-btn" onClick={close} aria-label="סגירה"><Icon name="close" /></button></div>
        <button className="row" onClick={() => to('profile')}><Icon name="user" />הפרופיל שלי</button>
        <button className="row" onClick={() => to('orders')}><Icon name="box" />ההזמנות שלי</button>
        <button className="row" onClick={() => { close(); startReturn(); }}><Icon name="return" />החזרת מוצרים</button>
        <button className="row" onClick={() => to('returns')}><Icon name="list" />ההחזרות שלי</button>
      </nav>
    </div>
  );
}

// 2 · Profile
export function Profile({ nav, notYet, startReturn }) {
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
          <Row icon="return" label="החזרת מוצרים" onClick={() => startReturn()} />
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
