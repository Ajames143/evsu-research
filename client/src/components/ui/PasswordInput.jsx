import { useState, forwardRef } from 'react';

/**
 * PasswordInput — Reusable form input with show/hide password toggle.
 *
 * Uses existing design system classes:
 *  - `.form-input-wrapper` (relative container)
 *  - `.form-input` (input styling with focus rings)
 *  - `.form-input-action` (absolute positioning, color transitions)
 *  - FontAwesome icons: `fa-eye` & `fa-eye-slash`
 */
const PasswordInput = forwardRef(function PasswordInput(
  {
    className = 'form-input',
    wrapperClassName = 'form-input-wrapper',
    style,
    wrapperStyle,
    showToggle = true,
    autoComplete,
    ...props
  },
  ref
) {
  const [visible, setVisible] = useState(false);

  return (
    <div className={wrapperClassName} style={{ position: 'relative', width: '100%', ...wrapperStyle }}>
      <input
        ref={ref}
        type={visible ? 'text' : 'password'}
        className={className}
        autoComplete={autoComplete}
        style={{ paddingRight: showToggle ? '2.5rem' : undefined, width: '100%', ...style }}
        {...props}
      />
      {showToggle && (
        <button
          type="button"
          className="form-input-action"
          onClick={() => setVisible(v => !v)}
          tabIndex={-1}
          aria-label={visible ? 'Hide password' : 'Show password'}
        >
          <i className={`fas ${visible ? 'fa-eye-slash' : 'fa-eye'}`} />
        </button>
      )}
    </div>
  );
});

export default PasswordInput;
