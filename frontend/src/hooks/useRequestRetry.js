import { useCallback, useRef, useState } from 'react';

export default function useRequestRetry(focusTargetRef) {
  const buttonRef = useRef(null);
  const pending = useRef(false);
  const [attempt, setAttempt] = useState(0);
  const [status, setStatus] = useState('idle');

  const retry = () => {
    if (pending.current) return;
    pending.current = true;
    setStatus('retrying');
    setAttempt((current) => current + 1);
  };

  const finishRetry = useCallback((succeeded) => {
    if (!pending.current) return;
    pending.current = false;
    if (succeeded && buttonRef.current && buttonRef.current === document.activeElement) {
      focusTargetRef.current?.focus();
    }
    setStatus(succeeded ? 'recovered' : 'idle');
  }, [focusTargetRef]);

  const resetRetry = useCallback(() => {
    pending.current = false;
    setStatus('idle');
  }, []);

  return { attempt, status, retry, finishRetry, resetRetry, buttonRef };
}
