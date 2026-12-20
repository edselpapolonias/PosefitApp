import { fetchSessionCoachFeedback } from './aiCoachService';
import { formIssueCoaching } from './formIssues';
import { saveSessionAndGetComparison } from './sessionHistoryService';
import { readSessionFeedback, updateStoredSessionFeedback } from './summaryService';

const pendingKey = 'posefitPendingCoachingSaves';
const entries = new Map();
const emptyState = Object.freeze({});

export function sessionCoachingOwner() {
  try {
    const user = JSON.parse(localStorage.getItem('user'));
    return String(user?.id ?? user?.username ?? '');
  } catch {
    return '';
  }
}

const keyFor = (sessionId, owner) => JSON.stringify([owner, sessionId]);

function getEntry(key) {
  if (!entries.has(key)) entries.set(key, { state: emptyState, listeners: new Set() });
  return entries.get(key);
}

function release(key, entry) {
  if (!entry.listeners.size && !entry.request && !entry.sync) entries.delete(key);
}

function publish(entry, changes) {
  entry.state = { ...entry.state, ...changes };
  entry.listeners.forEach((notify) => notify());
}

function pendingSaves() {
  try {
    const saved = JSON.parse(localStorage.getItem(pendingKey));
    return Array.isArray(saved) ? saved : [];
  } catch {
    return [];
  }
}

function markPending(key, pending) {
  try {
    const remaining = pendingSaves().filter((savedKey) => savedKey !== key);
    if (pending) remaining.push(key);
    localStorage.setItem(pendingKey, JSON.stringify(remaining.slice(-100)));
  } catch {
    // The current tab can still retry while it holds the generated note.
  }
}

export function subscribeToSessionCoaching(sessionId, owner, notify) {
  if (!sessionId) return () => {};
  const key = keyFor(sessionId, owner);
  const entry = getEntry(key);
  entry.listeners.add(notify);
  return () => {
    entry.listeners.delete(notify);
    release(key, entry);
  };
}

export function sessionCoachingState(sessionId, owner) {
  const state = entries.get(keyFor(sessionId, owner))?.state;
  return state || emptyState;
}

export function hasPendingCoachingSave(sessionId, owner) {
  return pendingSaves().includes(keyFor(sessionId, owner));
}

export function requestSessionCoaching(session, owner) {
  if (session.feedback || readSessionFeedback(session.id)) return null;
  if (!session.formIssues.some((issue) => !formIssueCoaching(session.exercise?.id, issue).cameraSetup)) return null;

  const key = keyFor(session.id, owner);
  const entry = getEntry(key);
  if (entry.request) return entry.request;

  publish(entry, { status: 'loading' });
  entry.request = fetchSessionCoachFeedback(session)
    .then((feedback) => {
      if (sessionCoachingOwner() !== owner) return null;
      const generated = feedback && feedback.source !== 'detector_fallback';
      if (feedback) updateStoredSessionFeedback(session.id, feedback);
      if (generated) markPending(key, true);
      publish(entry, { feedback, status: generated ? 'ready' : 'unavailable' });
      return generated ? feedback : null;
    }, () => {
      publish(entry, { status: 'unavailable' });
      return null;
    })
    .finally(() => {
      entry.request = null;
      release(key, entry);
    });
  return entry.request;
}

export function confirmCoachingSave(sessionId, owner) {
  const key = keyFor(sessionId, owner);
  markPending(key, false);
  const entry = entries.get(key);
  if (entry) publish(entry, { syncStatus: null });
}

export function syncSessionCoaching(session, feedback, owner) {
  if (!feedback || sessionCoachingOwner() !== owner) return;
  const key = keyFor(session.id, owner);
  const entry = getEntry(key);
  if (entry.sync) return entry.sync;

  const payload = typeof session.exercise === 'string' ? {
    ...session,
    exercise: { id: session.exercise, name: session.exerciseName },
    config: session.configuration,
  } : session;
  publish(entry, { feedback, syncStatus: 'saving' });
  entry.sync = saveSessionAndGetComparison({ ...payload, feedback })
    .then(() => confirmCoachingSave(session.id, owner), () => {
      publish(entry, { syncStatus: 'error' });
    })
    .finally(() => {
      entry.sync = null;
      release(key, entry);
    });
  return entry.sync;
}
