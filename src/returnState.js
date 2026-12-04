import { POLICY } from './data.js';
import { addBusinessDays, canCancel, canChangePickup, validPickup } from './rules.js';

export function createReturnState(createdAt) {
  return {
    returns: [],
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

function applyWorkerAction(state, ret, action) {
  if (ret.cancelled || ret.step !== action.expectedStep || ret.step >= 4) return state;

  let updated;
  let event;
  if (action.type === 'delay') {
    if (ret.step === 0 || ret.delay) return state;
    updated = { ...ret, delay: addBusinessDays(action.today, 1) };
    event = 'delayed';
  } else {
    updated = { ...ret, step: ret.step + 1, delay: null };
    switch (updated.step) {
      case 1:
        event = ret.method === 'courier' ? 'collected' : 'droppedOff';
        break;
      case 2:
        updated.eta = refundEta(ret, action.today);
        event = 'received';
        break;
      case 3:
        event = 'inspected';
        break;
      case 4:
        updated.refunded = ret.refunds.length > 0;
        event = updated.refunded ? 'refunded' : 'exchanged';
        break;
    }
  }

  return {
    returns: updateReturn(state.returns, updated),
    notifications: [{
      id: `${ret.id}-${event}-${updated.step}`,
      type: 'return',
      returnId: ret.id,
      event,
      expectedUpdate: updated.delay,
      createdAt: action.createdAt,
      read: false,
    }, ...state.notifications],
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
    case 'advance':
    case 'delay':
      return applyWorkerAction(state, ret, action);
    case 'cancel':
      if (!canCancel(ret)) return state;
      return { ...state, returns: updateReturn(state.returns, { ...ret, cancelled: true, delay: null }) };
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
