import { useEffect, useRef } from 'react';
import { useBlocker } from 'react-router-dom';
import { useConfirm } from '../components/ui/ConfirmDialog.jsx';

/** Protect edits on route changes, browser Back, reload and tab close. */
export function useUnsavedChangesWarning(when) {
  const allowed = useRef(false);
  const prompting = useRef(false);
  const confirm = useConfirm();
  const blocker = useBlocker(() => when && !allowed.current);
  useEffect(() => {
    if (blocker.state !== 'blocked' || prompting.current) return;
    prompting.current = true;
    confirm({ title: 'Discard your changes?',
      message: 'Your changes have not been saved. Leaving now will lose them.',
      confirmText: 'Discard changes', cancelText: 'Keep editing', icon: 'fa-triangle-exclamation',
    }).then(discard => {
      prompting.current = false;
      if (discard) blocker.proceed(); else blocker.reset();
    });
  }, [blocker, confirm]);
  useEffect(() => {
    if (!when) return;
    const handler = (event) => {
      if (allowed.current) return;
      event.preventDefault(); event.returnValue = '';
    };
    window.addEventListener('beforeunload', handler);
    return () => window.removeEventListener('beforeunload', handler);
  }, [when]);
  // Call only after saving successfully, immediately before navigation.
  return () => { allowed.current = true; };
}
export default useUnsavedChangesWarning;
