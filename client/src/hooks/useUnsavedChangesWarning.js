import { useEffect } from 'react';

/**
 * Asks the browser to confirm before a reload, tab close or external link
 * throws away a form the user has started. In-app navigation is not covered
 * (BrowserRouter has no blocker), so pages also confirm on their own Cancel.
 */
export function useUnsavedChangesWarning(when) {
  useEffect(() => {
    if (!when) return;
    const handler = (e) => {
      e.preventDefault();
      e.returnValue = ''; // required for Chrome to show the prompt
    };
    window.addEventListener('beforeunload', handler);
    return () => window.removeEventListener('beforeunload', handler);
  }, [when]);
}

export default useUnsavedChangesWarning;
