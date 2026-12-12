import { useCallback, useEffect, useRef } from 'react';

let modalSeq = 0;

/**
 * Integrates an overlay/modal with the browser & mobile hardware Back button.
 * - Opening the modal pushes a lightweight history entry while preserving React Router state.
 * - Pressing Back pops that entry and invokes `onClose` without leaving the current page/app.
 * - Closing via UI (X button, backdrop, Escape, action link) calls `requestClose`,
 *   which invokes `onClose` and pops the pushed entry via `history.back()`.
 */
export function useModalBackButton(
  isOpen: boolean,
  onClose: () => void,
  modalKey: string
): () => void {
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  const pushedTokenRef = useRef<string | null>(null);

  useEffect(() => {
    if (!isOpen) {
      pushedTokenRef.current = null;
      return;
    }

    const currentState =
      window.history.state && typeof window.history.state === 'object'
        ? (window.history.state as Record<string, unknown>)
        : {};

    const existingToken =
      typeof currentState.__radarModalToken === 'string' &&
      currentState.__radarModalKey === modalKey
        ? currentState.__radarModalToken
        : null;

    let token = existingToken;
    if (!token) {
      modalSeq += 1;
      token = `${modalKey}-${modalSeq}-${Date.now()}`;
      window.history.pushState(
        {
          ...currentState,
          __radarModalKey: modalKey,
          __radarModalToken: token,
        },
        ''
      );
    }
    pushedTokenRef.current = token;

    const handlePopState = () => {
      const activeToken = pushedTokenRef.current;
      if (!activeToken) return;
      const state =
        window.history.state && typeof window.history.state === 'object'
          ? (window.history.state as Record<string, unknown>)
          : null;
      if (!state || state.__radarModalToken !== activeToken) {
        pushedTokenRef.current = null;
        onCloseRef.current();
      }
    };

    window.addEventListener('popstate', handlePopState);
    return () => {
      window.removeEventListener('popstate', handlePopState);
    };
  }, [isOpen, modalKey]);

  const requestClose = useCallback(() => {
    const activeToken = pushedTokenRef.current;
    pushedTokenRef.current = null;
    onCloseRef.current();

    if (activeToken) {
      const state =
        window.history.state && typeof window.history.state === 'object'
          ? (window.history.state as Record<string, unknown>)
          : null;
      if (state && state.__radarModalToken === activeToken) {
        window.history.back();
      }
    }
  }, []);

  return requestClose;
}
