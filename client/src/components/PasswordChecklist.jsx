import Icon from './Icon';
import { evaluatePassword } from '../utils/passwordValidation';

export default function PasswordChecklist({ password = '', highlightUnmet = false }) {
  const results = evaluatePassword(password);
  const allMet = results.every((rule) => rule.met);

  return (
    <div
      className={`password-checklist${highlightUnmet && !allMet ? ' password-checklist--attention' : ''}`}
      aria-live="polite"
    >
      <p className="password-checklist__title">Password must contain</p>
      <ul className="password-checklist__list">
        {results.map((rule) => (
          <li
            key={rule.id}
            className={`password-checklist__item${rule.met ? ' password-checklist__item--met' : ''}`}
          >
            {rule.met ? (
              <span className="password-checklist__check" aria-hidden="true">
                <Icon name="check" size={13} />
              </span>
            ) : (
              <span className="password-checklist__dot" aria-hidden="true">
                •
              </span>
            )}
            <span>{rule.label}</span>
            <span className="sr-only">{rule.met ? ' (met)' : ' (not met)'}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}
