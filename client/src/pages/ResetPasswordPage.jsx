import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import Icon from '../components/Icon';
import PasswordChecklist from '../components/PasswordChecklist';
import ProductImage from '../components/ProductImage';
import {
  LIVE_ONLY_RESET_MESSAGE,
  USE_MOCK,
  resetPasswordWithToken,
  verifyPasswordResetToken,
} from '../services/api';
import {
  PASSWORD_ERROR_MESSAGE,
  PASSWORD_MISMATCH_MESSAGE,
  isPasswordStrong,
} from '../utils/passwordValidation';

const TOKEN_RE = /^[a-f0-9]{64}$/i;
const INVALID_PAGE_MESSAGE = 'This password reset link is invalid or has expired.';

function readTokenFromUrl() {
  try {
    const params = new URLSearchParams(window.location.search);
    return (params.get('token') || '').trim();
  } catch {
    return '';
  }
}

function stripTokenFromUrl() {
  try {
    const params = new URLSearchParams(window.location.search);
    if (!params.has('token')) return;
    params.delete('token');
    const query = params.toString();
    window.history.replaceState(
      null,
      '',
      `${window.location.pathname}${query ? `?${query}` : ''}${window.location.hash}`,
    );
  } catch {
    /* address bar cleanup is best-effort only */
  }
}

export default function ResetPasswordPage() {
  const initialTokenRef = useRef(readTokenFromUrl());
  const [token, setToken] = useState(() => initialTokenRef.current);
  const [status, setStatus] = useState('checking');
  const [errorMessage, setErrorMessage] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showNewPassword, setShowNewPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [fieldErrors, setFieldErrors] = useState({});
  const [submitting, setSubmitting] = useState(false);

  // Remove ?token=... from the address bar right after reading it into memory.
  useEffect(() => {
    stripTokenFromUrl();
  }, []);

  useEffect(() => {
    let active = true;
    const initialToken = initialTokenRef.current;

    const checkToken = async () => {
      if (USE_MOCK) {
        setErrorMessage(LIVE_ONLY_RESET_MESSAGE);
        setStatus('error');
        return;
      }
      if (!TOKEN_RE.test(initialToken)) {
        setStatus('invalid');
        return;
      }
      try {
        const data = await verifyPasswordResetToken(initialToken);
        if (!active) return;
        if (data?.valid) setStatus('form');
        else setStatus('invalid');
      } catch (error) {
        if (!active) return;
        const message = error?.message || '';
        if (!message || /invalid or expired/i.test(message)) {
          setStatus('invalid');
        } else {
          setErrorMessage(message);
          setStatus('error');
        }
      }
    };

    checkToken();
    return () => {
      active = false;
    };
  }, []);

  const validate = () => {
    const errors = {};
    if (!isPasswordStrong(newPassword)) errors.newPassword = PASSWORD_ERROR_MESSAGE;
    if (confirmPassword !== newPassword) errors.confirmPassword = PASSWORD_MISMATCH_MESSAGE;
    setFieldErrors(errors);
    return Object.keys(errors).length === 0;
  };

  const submit = async (event) => {
    event.preventDefault();
    if (!validate()) return;
    setSubmitting(true);
    setErrorMessage('');
    try {
      await resetPasswordWithToken({ token, newPassword });
      setToken('');
      setNewPassword('');
      setConfirmPassword('');
      setStatus('success');
    } catch (error) {
      const message = error?.message || '';
      if (/invalid or expired/i.test(message)) setStatus('invalid');
      else setErrorMessage(message || 'Unable to update your password right now. Please try again.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <>
      <header className="header" style={{ position: 'static' }}>
        <div className="header__inner">
          <Link to="/" className="brand">
            <span className="brand__mark">
              <Icon name="headphones" size={26} />
            </span>
            <span className="brand__name">SonicBay</span>
          </Link>
          <div style={{ display: 'flex', alignItems: 'center', gap: 24 }}>
            <Link to="/" className="label-md" style={{ color: 'var(--on-subnav)' }}>
              ← Back to Storefront
            </Link>
          </div>
        </div>
      </header>

      <main className="auth-wrap">
        <div className="auth-card">
          <aside className="auth-aside">
            <div>
              <span className="auth-aside__tag">SECURE PASSWORD RESET</span>
              <h1>Choose a new password for your SonicBay account.</h1>
              <p>
                Reset links are single-use and expire after 15 minutes. After you update your password, sign in
                again to continue shopping.
              </p>
            </div>
            <div className="auth-aside__card">
              <ProductImage src="/images/headphone-1.png" alt="Featured headphones" />
              <div>
                <strong>Account Protection</strong>
                <span>One-time reset link with a 15-minute expiry</span>
              </div>
            </div>
          </aside>

          <section className="auth-panel">
            {status === 'checking' && (
              <div
                role="status"
                aria-live="polite"
                style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 14, padding: '32px 0' }}
              >
                <span className="reset-spinner" aria-hidden="true" />
                <p className="body-sm muted">Checking your reset link…</p>
              </div>
            )}

            {status === 'invalid' && (
              <>
                <div>
                  <h2 style={{ fontSize: 22, lineHeight: '28px', fontWeight: 700, letterSpacing: '-0.2px' }}>
                    Reset Link Unavailable
                  </h2>
                  <p className="body-sm muted" style={{ marginTop: 6 }}>
                    {INVALID_PAGE_MESSAGE}
                  </p>
                </div>
                <div className="alert" role="alert">
                  <Icon name="error" size={16} />
                  <div>
                    <strong>Link invalid or expired</strong>
                    <span>Request a new link from the Sign In page and try again.</span>
                  </div>
                </div>
                <Link to="/login?forgot=1" className="btn btn--primary btn--block btn--lg">
                  Request a New Reset Link
                </Link>
                <div style={{ textAlign: 'center' }}>
                  <Link to="/login" className="link-action">
                    ← Back to Sign In
                  </Link>
                </div>
              </>
            )}

            {status === 'error' && (
              <>
                <div>
                  <h2 style={{ fontSize: 22, lineHeight: '28px', fontWeight: 700, letterSpacing: '-0.2px' }}>
                    Reset Link Unavailable
                  </h2>
                  <p className="body-sm muted" style={{ marginTop: 6 }}>
                    We could not check this reset link right now.
                  </p>
                </div>
                <div className="alert" role="alert">
                  <Icon name="error" size={16} />
                  <div>
                    <strong>Password reset is not available</strong>
                    <span>{errorMessage}</span>
                  </div>
                </div>
                <Link to="/login?forgot=1" className="btn btn--primary btn--block btn--lg">
                  Request a New Reset Link
                </Link>
                <div style={{ textAlign: 'center' }}>
                  <Link to="/login" className="link-action">
                    ← Back to Sign In
                  </Link>
                </div>
              </>
            )}

            {status === 'form' && (
              <>
                <div>
                  <h2 style={{ fontSize: 22, lineHeight: '28px', fontWeight: 700, letterSpacing: '-0.2px' }}>
                    Create New Password
                  </h2>
                  <p className="body-sm muted" style={{ marginTop: 6 }}>
                    Meet all password requirements below. This link works once and expires 15 minutes after it was sent.
                  </p>
                </div>

                <form className="auth-form" onSubmit={submit} noValidate>
                  {errorMessage && (
                    <div className="alert" role="alert">
                      <Icon name="error" size={16} />
                      <div>
                        <strong>Could not update password</strong>
                        <span>{errorMessage}</span>
                      </div>
                    </div>
                  )}

                  <label className="field">
                    <span className="field__label">New Password</span>
                    <span style={{ position: 'relative', display: 'block' }}>
                      <input
                        className="input"
                        type={showNewPassword ? 'text' : 'password'}
                        placeholder="Min 8 characters"
                        autoComplete="new-password"
                        style={{ paddingRight: 36 }}
                        value={newPassword}
                        onChange={(event) => {
                          setNewPassword(event.target.value);
                          if (fieldErrors.newPassword || fieldErrors.confirmPassword) {
                            setFieldErrors((prev) => ({ ...prev, newPassword: '', confirmPassword: '' }));
                          }
                        }}
                      />
                      <button
                        type="button"
                        onClick={() => setShowNewPassword((visible) => !visible)}
                        aria-label={showNewPassword ? 'Hide new password' : 'Show new password'}
                        style={{
                          position: 'absolute',
                          right: 8,
                          top: 7,
                          border: 0,
                          background: 'none',
                          color: 'var(--on-surface-muted)',
                        }}
                      >
                        <Icon name={showNewPassword ? 'eye-off' : 'eye'} size={16} />
                      </button>
                    </span>
                    {fieldErrors.newPassword && <span className="field__error">{fieldErrors.newPassword}</span>}
                  </label>

                  <label className="field">
                    <span className="field__label">Confirm New Password</span>
                    <span style={{ position: 'relative', display: 'block' }}>
                      <input
                        className="input"
                        type={showConfirmPassword ? 'text' : 'password'}
                        placeholder="Repeat new password"
                        autoComplete="new-password"
                        style={{ paddingRight: 36 }}
                        value={confirmPassword}
                        onChange={(event) => {
                          setConfirmPassword(event.target.value);
                          if (fieldErrors.confirmPassword) {
                            setFieldErrors((prev) => ({ ...prev, confirmPassword: '' }));
                          }
                        }}
                      />
                      <button
                        type="button"
                        onClick={() => setShowConfirmPassword((visible) => !visible)}
                        aria-label={showConfirmPassword ? 'Hide confirm password' : 'Show confirm password'}
                        style={{
                          position: 'absolute',
                          right: 8,
                          top: 7,
                          border: 0,
                          background: 'none',
                          color: 'var(--on-surface-muted)',
                        }}
                      >
                        <Icon name={showConfirmPassword ? 'eye-off' : 'eye'} size={16} />
                      </button>
                    </span>
                    {fieldErrors.confirmPassword ? (
                      <span className="field__error">{fieldErrors.confirmPassword}</span>
                    ) : confirmPassword ? (
                      <span className={confirmPassword === newPassword ? 'field__ok' : 'field__error'}>
                        {confirmPassword === newPassword ? 'Passwords match' : 'Passwords do not match'}
                      </span>
                    ) : null}
                  </label>

                  <PasswordChecklist
                    password={newPassword}
                    highlightUnmet={Boolean(fieldErrors.newPassword)}
                  />

                  <button type="submit" className="btn btn--primary btn--block btn--lg" disabled={submitting}>
                    {submitting ? 'Updating…' : 'Update Password'}
                  </button>
                </form>

                <div style={{ textAlign: 'center' }}>
                  <Link to="/login" className="link-action">
                    ← Back to Sign In
                  </Link>
                </div>
              </>
            )}

            {status === 'success' && (
              <>
                <div className="alert alert--success" role="status">
                  <Icon name="check-circle" size={16} />
                  <div>
                    <strong>Password updated</strong>
                    <span>Password updated! You can now sign in.</span>
                  </div>
                </div>
                <Link to="/login" className="btn btn--primary btn--block btn--lg">
                  Back to Sign In
                </Link>
              </>
            )}
          </section>
        </div>
      </main>
    </>
  );
}
