import { INDIAN_MOBILE_ERROR, sanitizeMobileInput } from '../utils/phone';

const NAVIGATION_KEYS = new Set([
  'Backspace',
  'Delete',
  'Tab',
  'ArrowLeft',
  'ArrowRight',
  'Home',
  'End',
  'Enter',
]);

const SHORTCUT_KEYS = new Set(['a', 'c', 'v', 'x']);

/**
 * Indian mobile input with a fixed +91 prefix.
 * `value` is always the 10-digit national number (no +91).
 */
export default function PhoneInput({
  value = '',
  onChange,
  onBlur,
  error = '',
  id,
  name = 'phone',
  ariaLabel = 'Mobile Number',
  disabled = false,
  required = false,
}) {
  const handleChange = (event) => {
    onChange?.(sanitizeMobileInput(event.target.value));
  };

  const handleKeyDown = (event) => {
    if (NAVIGATION_KEYS.has(event.key)) return;
    if (
      (event.ctrlKey || event.metaKey) &&
      SHORTCUT_KEYS.has(String(event.key).toLowerCase())
    ) {
      return;
    }
    if (event.key.length === 1 && !/^\d$/.test(event.key)) {
      event.preventDefault();
    }
  };

  const firstDigitInvalid = Boolean(value) && !/^[6-9]/.test(value);
  const shownError = firstDigitInvalid ? INDIAN_MOBILE_ERROR : error || '';

  return (
    <div>
      <div className={`phone-input${shownError ? ' phone-input--invalid' : ''}`}>
        <span className="phone-input__prefix" aria-hidden="true">
          +91
        </span>
        <input
          id={id}
          name={name}
          className="phone-input__field"
          type="tel"
          inputMode="numeric"
          autoComplete="tel-national"
          maxLength={20}
          placeholder=""
          value={value}
          onChange={handleChange}
          onKeyDown={handleKeyDown}
          onBlur={() => onBlur?.(value)}
          aria-label={ariaLabel}
          aria-invalid={shownError ? 'true' : undefined}
          disabled={disabled}
          required={required}
        />
      </div>
      {shownError && (
        <span className="field__error" style={{ display: 'block', marginTop: 6 }}>
          {shownError}
        </span>
      )}
    </div>
  );
}
