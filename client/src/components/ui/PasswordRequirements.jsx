import { useState } from 'react';

/**
 * The password policy, mirrored from server/utils/password.js. Keep the two in
 * step: a rule missing here means users only learn about it after submitting.
 */
export const PASSWORD_RULES = [
  { label: 'At least 8 characters', test: (p) => p.length >= 8 },
  { label: 'An uppercase letter (A–Z)', test: (p) => /[A-Z]/.test(p) },
  { label: 'A lowercase letter (a–z)', test: (p) => /[a-z]/.test(p) },
  { label: 'A number (0–9)', test: (p) => /[0-9]/.test(p) },
];

/** The first unmet rule as a sentence, or null when the password is acceptable. */
export function passwordProblem(password = '') {
  const miss = PASSWORD_RULES.find((r) => !r.test(password));
  return miss ? `Password needs ${miss.label.charAt(0).toLowerCase()}${miss.label.slice(1)}.` : null;
}

/** Live checklist shown under a new-password field. */
export default function PasswordRequirements({ password = '' }) {
  return (
    <ul className="password-rules" aria-label="Password requirements">
      {PASSWORD_RULES.map((r) => {
        const ok = r.test(password);
        return (
          <li key={r.label} className={`password-rules__item${ok ? ' password-rules__item--ok' : ''}`}>
            <i className={`fas ${ok ? 'fa-circle-check' : 'fa-circle'}`} aria-hidden="true" />
            <span>{r.label}</span>
            <span className="sr-only">{ok ? '(met)' : '(not yet met)'}</span>
          </li>
        );
      })}
    </ul>
  );
}

/**
 * Tracks Caps Lock while a password field has focus.
 *   const caps = useCapsLock();
 *   <input {...caps.handlers} />  {caps.on && <CapsLockHint />}
 */
export function useCapsLock() {
  const [on, setOn] = useState(false);
  const check = (e) => { if (e.getModifierState) setOn(e.getModifierState('CapsLock')); };
  return { on, handlers: { onKeyDown: check, onKeyUp: check, onBlur: () => setOn(false) } };
}

export function CapsLockHint() {
  return (
    <p className="caps-lock-hint" role="status">
      <i className="fas fa-triangle-exclamation" aria-hidden="true" /> Caps Lock is on
    </p>
  );
}
