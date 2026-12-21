import React, { useEffect, useLayoutEffect, useRef } from 'react';
import { useLocation, useMatches } from 'react-router-dom';
import './RouteAccessibility.css';

const mainId = 'posefit-main-content';

function prepareMainLandmark(page) {
  const main = page.querySelector('main');
  if (main && !main.id) main.id = mainId;
  return main;
}

function focusTarget(target, block) {
  if (!target.hasAttribute('tabindex')) target.tabIndex = -1;
  target.setAttribute('data-route-focus-target', '');
  target.focus({ preventScroll: true });
  if (document.activeElement === target) target.scrollIntoView?.({ block });
}

export default function RouteAccessibility({ children, titleOverride }) {
  const { pathname } = useLocation();
  const routeTitle = useMatches().at(-1)?.handle?.title;
  const title = titleOverride || routeTitle;
  const pageRef = useRef(null);
  const previousPath = useRef(pathname);
  const keyboardTrigger = useRef(null);

  useLayoutEffect(() => {
    document.title = title ? `${title} | PoseFit` : 'PoseFit | Train with Better Form';
  }, [title]);

  useEffect(() => {
    const page = pageRef.current;
    prepareMainLandmark(page);
    const pageChanged = previousPath.current !== pathname;
    previousPath.current = pathname;
    const trigger = keyboardTrigger.current;
    if (!pageChanged || !trigger) return undefined;
    if (trigger.hasAttribute('data-preserve-route-focus') && document.activeElement === trigger) return undefined;

    let frame = null;
    let destination = null;

    const stop = () => {
      if (frame !== null) window.cancelAnimationFrame(frame);
      observer.disconnect();
      page.removeEventListener('focusin', handleFocus);
      page.removeEventListener('pointerdown', stop);
    };

    const handleFocus = (event) => {
      if (event.target !== destination) stop();
    };

    const scheduleFocus = () => {
      if (frame !== null || destination?.isConnected) return;
      frame = window.requestAnimationFrame(() => {
        frame = null;
        const focused = document.activeElement;
        if (focused !== document.body && focused !== trigger) {
          stop();
          return;
        }
        const main = prepareMainLandmark(page);
        if (!main) return;
        destination = main.querySelector('h1') || page.querySelector('h1') || main;
        focusTarget(destination, 'nearest');
      });
    };

    // Some destinations replace their loading heading after the route has committed.
    // Follow that replacement only while the user has not moved focus elsewhere.
    const observer = new MutationObserver(scheduleFocus);
    observer.observe(page, { childList: true, subtree: true });
    page.addEventListener('focusin', handleFocus);
    page.addEventListener('pointerdown', stop);
    scheduleFocus();
    return stop;
  }, [pathname]);

  const skipToMain = (event) => {
    const main = prepareMainLandmark(pageRef.current);
    if (!main) return;
    event.preventDefault();
    focusTarget(main, 'start');
  };

  return (
    <div
      ref={pageRef}
      onKeyDownCapture={(event) => { keyboardTrigger.current = event.target; }}
      onPointerDownCapture={() => { keyboardTrigger.current = null; }}
      onClickCapture={(event) => { keyboardTrigger.current = event.detail === 0 ? document.activeElement : null; }}
    >
      <a className="route-skip-link" href={`#${mainId}`} onClick={skipToMain}>Skip to main content</a>
      {children}
    </div>
  );
}
