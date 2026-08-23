import { useEffect, useRef } from 'react';

const SCRIPT_SRC = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';

let scriptPromise = null;

// Loads the Turnstile script once per page, no matter how many widgets mount.
function loadTurnstile() {
  if (scriptPromise) return scriptPromise;
  scriptPromise = new Promise((resolve, reject) => {
    if (window.turnstile) return resolve(window.turnstile);
    const script = document.createElement('script');
    script.src   = SCRIPT_SRC;
    script.async = true;
    script.defer = true;
    script.onload  = () => resolve(window.turnstile);
    script.onerror = () => {
      scriptPromise = null;              // allow a retry on the next mount
      reject(new Error('Failed to load Cloudflare Turnstile.'));
    };
    document.head.appendChild(script);
  });
  return scriptPromise;
}

/**
 * Cloudflare Turnstile "verify you are human" widget.
 * Calls onVerify(token) once solved, and onVerify('') when the token expires
 * or the challenge errors, so the parent can disable submit again.
 */
export default function TurnstileWidget({ siteKey, onVerify, onError }) {
  const containerRef = useRef(null);
  const widgetIdRef  = useRef(null);
  // Kept in refs so re-renders never force the widget to be torn down.
  const onVerifyRef  = useRef(onVerify);
  const onErrorRef   = useRef(onError);
  onVerifyRef.current = onVerify;
  onErrorRef.current  = onError;

  useEffect(() => {
    if (!siteKey) return undefined;
    let cancelled = false;

    loadTurnstile()
      .then((turnstile) => {
        if (cancelled || !containerRef.current) return;
        widgetIdRef.current = turnstile.render(containerRef.current, {
          sitekey: siteKey,
          theme:   'auto',
          callback:           (token) => onVerifyRef.current?.(token),
          'expired-callback': ()      => onVerifyRef.current?.(''),
          'timeout-callback': ()      => onVerifyRef.current?.(''),
          'error-callback':   ()      => {
            onVerifyRef.current?.('');
            onErrorRef.current?.('Human verification failed to load. Please retry.');
          },
        });
      })
      .catch((err) => {
        if (!cancelled) onErrorRef.current?.(err.message);
      });

    return () => {
      cancelled = true;
      if (widgetIdRef.current && window.turnstile) {
        window.turnstile.remove(widgetIdRef.current);
        widgetIdRef.current = null;
      }
    };
  }, [siteKey]);

  if (!siteKey) return null;
  return <div ref={containerRef} style={{ marginBottom: 'var(--space-4)' }} />;
}

// Resets a solved widget so the user can try again after a failed login.
export function resetTurnstile() {
  if (window.turnstile) window.turnstile.reset();
}
