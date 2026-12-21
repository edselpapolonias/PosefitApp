const storageKey = (owner) => `posefitPendingPlanSummaries:${owner}`;

function readPending(owner) {
  if (!owner) return {};
  try {
    const stored = JSON.parse(localStorage.getItem(storageKey(owner)));
    return stored && typeof stored === 'object' && !Array.isArray(stored) ? stored : {};
  } catch {
    return {};
  }
}

export function stagePlanSummary(owner, result) {
  if (!owner || result.status !== 'completed' || !result.workoutContext?.planInstanceId) return false;
  try {
    const pending = readPending(owner);
    localStorage.setItem(storageKey(owner), JSON.stringify({ ...pending, [result.id]: result }));
    return true;
  } catch {
    return false;
  }
}

export function pendingPlanSummaries(owner, planId) {
  if (!planId) return [];
  return Object.values(readPending(owner)).filter(
    (result) => String(result?.workoutContext?.planInstanceId) === String(planId),
  );
}

export function clearPendingPlanSummary(owner, resultId) {
  if (!owner) return;
  try {
    const pending = readPending(owner);
    if (!Object.prototype.hasOwnProperty.call(pending, resultId)) return;
    delete pending[resultId];
    if (Object.keys(pending).length) localStorage.setItem(storageKey(owner), JSON.stringify(pending));
    else localStorage.removeItem(storageKey(owner));
  } catch {
    // A confirmed save succeeds even if local storage is unavailable.
  }
}
