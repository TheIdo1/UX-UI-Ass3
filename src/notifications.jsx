import { useEffect, useRef, useState } from 'react';
import { stages } from './returnStatus.jsx';
import { dateHe, Icon } from './ui.jsx';

const notificationDate = new Intl.DateTimeFormat('he-IL', {
  timeZone: 'Asia/Jerusalem',
  day: 'numeric', month: 'numeric', hour: '2-digit', minute: '2-digit',
});

const UPDATE_TEXT = {
  collected: 'נאספה על ידי השליח.',
  droppedOff: 'נמסרה בחנות.',
  received: 'נקלטה במרכז ההחזרות וממתינה לבדיקה.',
  receivedPartial: 'נקלטה במרכז ההחזרות. חלק מהפריטים לא התקבלו.',
  inspected: 'נבדקה.',
  inspectedIssue: 'נבדקה. יש פריט שלא אושר, הפרטים בבקשה.',
  refunded: 'הושלמה והזיכוי אושר.',
  exchanged: 'הושלמה.',
  closed: 'הושלמה.',
  delayed: 'מתעכבת.',
  resumed: 'חזרה לטיפול רגיל.',
  corrected: 'עודכנה: נוסף זיכוי משלים.',
};

export function Notifications({ notifications, onRead, onReadAll, onOpenReturn }) {
  const [open, setOpen] = useState(false);
  const trigger = useRef(null);
  const panel = useRef(null);
  const heading = useRef(null);
  const unread = notifications.filter(notification => !notification.read).length;
  const unreadLabel = unread === 1 ? 'התראה אחת שלא נקראה' : `${unread} התראות שלא נקראו`;

  function close() {
    setOpen(false);
    trigger.current.focus();
  }

  useEffect(() => {
    if (!open) return;
    const button = trigger.current;
    const popup = panel.current;
    const customer = button.closest('.screen');

    heading.current.focus();
    function onPointerDown(event) {
      if (!button.contains(event.target) && !popup.contains(event.target)) setOpen(false);
    }
    function onKeyDown(event) {
      if (event.key !== 'Escape') return;
      event.preventDefault();
      setOpen(false);
      button.focus();
    }
    customer.addEventListener('pointerdown', onPointerDown);
    customer.addEventListener('keydown', onKeyDown);
    return () => {
      customer.removeEventListener('pointerdown', onPointerDown);
      customer.removeEventListener('keydown', onKeyDown);
    };
  }, [open]);

  function openRequest(notification) {
    onRead(notification.id);
    setOpen(false);
    onOpenReturn(notification.returnId);
  }

  return (
    <>
      <button ref={trigger} className="icon-btn notification-trigger"
        aria-label={unread ? `התראות, ${unreadLabel}` : 'התראות'}
        aria-expanded={open} aria-controls={open ? 'notification-panel' : undefined}
        onClick={() => setOpen(previous => !previous)}>
        <Icon name="bell" />
        {unread > 0 && <span className="notification-dot" aria-hidden="true" />}
      </button>
      {open && <section ref={panel} id="notification-panel" className="notification-panel" aria-labelledby="notification-heading">
        <div className="notification-header">
          <h2 ref={heading} id="notification-heading" tabIndex={-1}>התראות</h2>
          <button className="notification-read-all" disabled={!unread} onClick={() => { onReadAll(); heading.current.focus(); }}>סימון הכול כנקרא</button>
          <button className="icon-btn" aria-label="סגירת התראות" onClick={close}><Icon name="close" size={20} /></button>
        </div>
        <ol className="notification-list" aria-label="עדכונים לפי סדר קבלתם">
          {notifications.map(notification => {
            const date = <time dateTime={new Date(notification.createdAt).toISOString()}>
              {notificationDate.format(notification.createdAt)}
            </time>;
            const rolledBack = notification.event === 'rolledBack';
            const message = rolledBack ? `חזרה לשלב ״${stages(notification)[notification.step]}״.` : UPDATE_TEXT[notification.event];
            return (
              <li key={notification.id}>
                {notification.type === 'store' ? (
                  <div className="notification-row">
                    <Icon name="bag" size={20} />
                    <span><b>חדש ב־DF</b><span>{notification.text}</span>{date}</span>
                  </div>
                ) : (
                  <button className="notification-row" data-unread={!notification.read}
                    onClick={() => openRequest(notification)}>
                    <Icon name="return" size={20} />
                    <span>
                      <b>{notification.event === 'exchanged' ? 'ההחלפה' : 'החזרה'} <bdi>{notification.returnId}</bdi> {message}</b>
                      {rolledBack && notification.step === 0 && <span>
                        {notification.method === 'courier' ? 'ממתינה לאיסוף על ידי שליח.' : 'ממתינה למסירה בחנות.'}
                      </span>}
                      {notification.expectedUpdate && <span>צפי לעדכון עד {dateHe(notification.expectedUpdate)}.</span>}
                      {date}
                    </span>
                    {!notification.read && <span className="notification-new">חדשה</span>}
                  </button>
                )}
              </li>
            );
          })}
        </ol>
      </section>}
    </>
  );
}
