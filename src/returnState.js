import { CUSTOMER, POLICY } from './data.js';
import { addBusinessDays, canCancel, canChangePickup, validPickup } from './rules.js';

export function createReturnState(createdAt, returns = []) {
  return {
    returns,
    notifications: [{
      id: 'store-welcome',
      type: 'store',
      text: 'קולקציית הקיץ זמינה באתר.',
      createdAt,
      read: true,
    }],
  };
}

function refundEta(ret, date) {
  return ret.refunds.length ? addBusinessDays(date, POLICY.refundBusinessDays) : null;
}

function updateReturn(returns, updated) {
  return returns.map(ret => ret.id === updated.id ? updated : ret);
}

const withLog = (ret, text, at) => text ? [...(ret.log ?? []), { at: new Date(at), text }] : ret.log;

// A worker action carries the step the worker saw (`expectedStep`), so a stale or double click is ignored.
// `patch` may be a function of the current record; a falsy result skips the action (e.g. canRefund).
// `event` notifies the customer. Only the signed-in customer's returns reach her phone.
function applyWorkerAction(state, ret, action) {
  if (ret.cancelled || ret.step !== action.expectedStep) return state;
  const patch = typeof action.patch === 'function' ? action.patch(ret) : action.patch;
  if (!patch) return state;
  const updated = { ...ret, ...patch, log: withLog(ret, action.text, action.createdAt) };
  const notify = action.event && ret.customer === CUSTOMER;
  return {
    returns: updateReturn(state.returns, updated),
    notifications: notify ? [{
      id: `${ret.id}-${action.event}-${state.notifications.length}`,
      type: 'return',
      returnId: ret.id,
      event: action.event,
      expectedUpdate: action.event === 'delayed' ? updated.delay.until : null,
      createdAt: action.createdAt,
      read: false,
    }, ...state.notifications] : state.notifications,
  };
}

export function returnReducer(state, action) {
  switch (action.type) {
    case 'create':
      return { ...state, returns: [action.request, ...state.returns] };
    case 'read':
    case 'readAll':
      return {
        ...state,
        notifications: state.notifications.map(notification =>
          !notification.read && (action.type === 'readAll' || notification.id === action.id)
            ? { ...notification, read: true }
            : notification),
      };
  }

  const ret = state.returns.find(request => request.id === action.id);
  if (!ret) return state;
  switch (action.type) {
    case 'worker':
      return applyWorkerAction(state, ret, action);
    case 'cancel':
      if (!canCancel(ret)) return state;
      return { ...state, returns: updateReturn(state.returns, {
        ...ret, cancelled: true, cancelledAt: new Date(action.createdAt), delay: null,
        log: withLog(ret, 'הלקוחה ביטלה את הבקשה לפני המסירה', action.createdAt),
      }) };
    case 'reschedule':
      if (!canChangePickup(ret, action.today) || !validPickup(action.pickup, action.today)) return state;
      return {
        ...state,
        returns: updateReturn(state.returns, {
          ...ret, pickup: action.pickup, eta: refundEta(ret, action.pickup.day),
        }),
      };
    default:
      return state;
  }
}
