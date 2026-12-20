import { useCallback, useSyncExternalStore } from 'react';
import { readSessionFeedback } from '../services/summaryService';
import {
  hasPendingCoachingSave,
  sessionCoachingOwner,
  sessionCoachingState,
  subscribeToSessionCoaching,
  syncSessionCoaching,
} from '../services/sessionCoachingService';

export default function useSessionCoaching(session) {
  const sessionId = session?.id;
  const owner = sessionCoachingOwner();
  const subscribe = useCallback((notify) => subscribeToSessionCoaching(sessionId, owner, notify), [sessionId, owner]);
  const getSnapshot = useCallback(() => sessionCoachingState(sessionId, owner), [sessionId, owner]);
  const live = useSyncExternalStore(subscribe, getSnapshot);
  const pending = sessionId && hasPendingCoachingSave(sessionId, owner);
  const cached = readSessionFeedback(sessionId);
  const feedback = live.feedback || (pending && cached) || session?.feedback || cached;
  const status = live.status || (feedback?.source === 'detector_fallback' ? 'unavailable' : 'idle');

  return {
    feedback,
    status,
    syncStatus: live.syncStatus || (pending && !live.status ? 'error' : null),
    onRetrySync: () => syncSessionCoaching(session, feedback, owner),
  };
}
