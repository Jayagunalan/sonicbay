import { useEffect, useState } from 'react';
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import Icon from '../components/Icon';
import PasswordChecklist from '../components/PasswordChecklist';
import PhoneInput from '../components/PhoneInput';
import ProductImage from '../components/ProductImage';
import { useAuth } from '../context/AuthContext';
import { requestPasswordReset } from '../services/api';
import { INDIAN_MOBILE_ERROR, isValidIndianMobile } from '../utils/phone';
import {
  PASSWORD_ERROR_MESSAGE,
  PASSWORD_MISMATCH_MESSAGE,
  isPasswordStrong,
} from '../utils/passwordValidation';

function safeCustomerRedirect(value) {
  if (!value || typeof value !== 'string') return '/';
  if (!/^\/(?!\/)/.test(value)) return '/';
  if (value.startsWith('/login') || value.startsWith('/register')) return '/';
  return value;
}

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function initialMode(pathname, tabParam, forgotParam) {
  if (pathname === '/register' || tabParam === 'register') return 'register';
  if (forgotParam === '1') return 'forgot';
  return 'signin';
}

export default function AuthPage() {
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const { login, register, loading, error, errorCode, clearError, user } = useAuth();

  const tabParam = params.get('tab');
  const forgotParam = params.get('forgot');
  const redirectParam = params.get('redirect');
  const noticeParam = params.get('notice');

  const [mode, setMode] = useState(() => initialMode(pathname, tabParam, forgotParam));
  const [requestSent, setRequestSent] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);
  const [forgotSent, setForgotSent] = useState(false);
  const [forgotSending, setForgotSending] = useState(false);
  const [forgotError, setForgotError] = useState('');
  const [cooldown, setCooldown] = useState(0);
  const [remember, setRemember] = useState(true);
  const [fieldErrors, setFieldErrors] = useState({});
  const [form, setForm] = useState({
    email: '',
    password: '',
    name: '',
    phone: '',
    confirm: '',
  });

  useEffect(() => {
    setMode(initialMode(pathname, tabParam, forgotParam));
    setFieldErrors({});
    setRequestSent(false);
    setForgotSent(false);
    setForgotSending(false);
    setForgotError('');
    setCooldown(0);
    clearError();
  }, [pathname, tabParam, forgotParam, clearError]);

  useEffect(() => {
    if (mode !== 'forgot' || cooldown <= 0) return undefined;
    const timer = window.setTimeout(() => setCooldown((seconds) => Math.max(0, seconds - 1)), 1000);
    return () => window.clearTimeout(timer);
  }, [mode, cooldown]);

  useEffect(() => {
    if (!user) return;
    navigate(safeCustomerRedirect(redirectParam), { replace: true });
  }, [user, navigate, redirectParam]);

  const resetForgotState = () => {
    setForgotSent(false);
    setForgotSending(false);
    setForgotError('');
    setCooldown(0);
  };

  const withRedirect = (base) =>
    redirectParam ? `${base}${base.includes('?') ? '&' : '?'}redirect=${encodeURIComponent(redirectParam)}` : base;

  const switchMode = (next) => {
    setMode(next);
    setFieldErrors({});
    setRequestSent(false);
    resetForgotState();
    clearError();
    navigate(withRedirect(next === 'register' ? '/login?tab=register' : '/login'), { replace: true });
  };

  const openForgot = () => {
    setMode('forgot');
    setFieldErrors({});
    setRequestSent(false);
    resetForgotState();
    clearError();
    navigate(withRedirect('/login?forgot=1'), { replace: true });
  };

  const sendResetLink = async () => {
    if (!EMAIL_RE.test(form.email.trim())) {
      setFieldErrors({ email: 'Enter a valid email address' });
      return;
    }
    setFieldErrors({});
    setForgotError('');
    setForgotSending(true);
    try {
      await requestPasswordReset(form.email.trim());
      setForgotSent(true);
      setCooldown(60);
    } catch (err) {
      setForgotError(err.message || 'Unable to send the reset link right now.');
    } finally {
      setForgotSending(false);
    }
  };

  const validate = () => {
    const errors = {};
    if (!EMAIL_RE.test(form.email.trim())) errors.email = 'Enter a valid email address';
    if (mode === 'signin') {
      if (!form.password) errors.password = 'Enter your password';
    } else {
      if (!form.name.trim()) errors.name = 'Enter your full name';
      if (!form.phone || !isValidIndianMobile(form.phone)) errors.phone = INDIAN_MOBILE_ERROR;
      if (!isPasswordStrong(form.password)) errors.password = PASSWORD_ERROR_MESSAGE;
      if (form.confirm !== form.password) errors.confirm = PASSWORD_MISMATCH_MESSAGE;
    }
    setFieldErrors(errors);
    return Object.keys(errors).length === 0;
  };

  const submit = async (event) => {
    event.preventDefault();
    if (mode === 'forgot') {
      await sendResetLink();
      return;
    }
    if (!validate()) return;
    try {
      if (mode === 'signin') {
        await login({ email: form.email.trim(), password: form.password, remember });
      } else {
        const result = await register({
          name: form.name.trim(),
          email: form.email.trim(),
          password: form.password,
          phone: form.phone ? `+91${form.phone}` : '',
        });
        if (result?.pendingApproval) {
          setRequestSent(true);
          setForm({ email: '', password: '', name: '', phone: '', confirm: '' });
        }
      }
    } catch {
      /* error surfaced through AuthContext */
    }
  };

  return (
    <div className="auth2">
      <header className="auth2-topbar">
        <Link to="/" className="auth2-brand" aria-label="SonicBay home">
          <Icon name="headphones" size={22} />
          <span>SonicBay</span>
        </Link>
        <div className="auth2-topbar__right">
          <Link to="/" className="auth2-toplink">
            ← Back to Storefront
          </Link>
          <Link to="/admin/login" className="auth2-admin-btn">
            Admin Console →
          </Link>
        </div>
      </header>

      <main className="auth2-main">
        <div className="auth2-card">
          <aside className="auth2-showcase">
            <ProductImage
              src="/images/headphone-1.png"
              alt="SonicBay over-ear headphones"
              className="auth2-showcase__img"
            />
            <div className="auth2-showcase__copy">
              <h1>Sound, tailored to your account.</h1>
              <p>Manage headphone orders, saved addresses, and warranty details in one place.</p>
            </div>
          </aside>

          <section className="auth2-panel">
            {mode === 'forgot' ? (
              <div>
                <h2 className="auth2-title">Forgot Password?</h2>
                <p className="auth2-subtitle">
                  Enter your account email and we will send a one-time reset link. The link expires in 15 minutes.
                </p>
              </div>
            ) : (
              <div className="auth2-tabs" role="tablist" aria-label="Authentication mode">
                <button
                  type="button"
                  role="tab"
                  aria-selected={mode === 'signin'}
                  className={`auth2-tab${mode === 'signin' ? ' auth2-tab--active' : ''}`}
                  onClick={() => switchMode('signin')}
                >
                  Sign In
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={mode === 'register'}
                  className={`auth2-tab${mode === 'register' ? ' auth2-tab--active' : ''}`}
                  onClick={() => switchMode('register')}
                >
                  Create Account
                </button>
              </div>
            )}

            <form className="auth2-form" onSubmit={submit} noValidate>
              {mode === 'forgot' ? (
                forgotSent ? (
                  <>
                    <div className="alert alert--success" role="status">
                      <Icon name="check-circle" size={16} />
                      <div>
                        <strong>Check your email</strong>
                        <span>
                          If an account exists for that email, a password reset link has been sent. We sent it to{' '}
                          {form.email.trim()}. Check your spam or promotions folder too.
                        </span>
                      </div>
                    </div>
                    <button
                      type="submit"
                      className="btn btn--primary btn--block btn--lg"
                      disabled={forgotSending || cooldown > 0}
                    >
                      {forgotSending
                        ? 'Sending…'
                        : cooldown > 0
                          ? `Resend link (${cooldown}s)`
                          : 'Resend link'}
                    </button>
                    <div className="auth2-back-row">
                      <button type="button" className="link-action" onClick={() => switchMode('signin')}>
                        ← Back to Sign In
                      </button>
                    </div>
                  </>
                ) : (
                  <>
                    {forgotError && (
                      <div className="alert" role="alert">
                        <Icon name="error" size={16} />
                        <div>
                          <strong>Could not send reset link</strong>
                          <span>{forgotError}</span>
                        </div>
                      </div>
                    )}
                    <label className="field">
                      <span className="field__label">Email Address</span>
                      <input
                        className="input"
                        type="email"
                        placeholder="name@example.com"
                        autoComplete="email"
                        value={form.email}
                        onChange={(event) => {
                          setForm({ ...form, email: event.target.value });
                          if (fieldErrors.email) setFieldErrors((prev) => ({ ...prev, email: '' }));
                        }}
                      />
                      {fieldErrors.email && <span className="field__error">{fieldErrors.email}</span>}
                    </label>
                    <button type="submit" className="btn btn--primary btn--block btn--lg" disabled={forgotSending}>
                      {forgotSending ? 'Sending…' : 'Send Reset Link'}
                    </button>
                    <div className="auth2-back-row">
                      <button type="button" className="link-action" onClick={() => switchMode('signin')}>
                        ← Back to Sign In
                      </button>
                    </div>
                  </>
                )
              ) : mode === 'register' && requestSent ? (
                  <>
                    <div className="admin-auth__pending" role="status">
                      <span className="admin-auth__pending-icon" aria-hidden="true">
                        <Icon name="shield" size={22} />
                      </span>
                      <h2>Request Sent — Pending Approval</h2>
                      <p>
                        Your account request has been submitted. An admin must approve your account
                        in <strong>Users</strong> before you can sign in.
                      </p>
                    </div>
                    <button
                      type="button"
                      className="btn btn--primary btn--block btn--lg"
                      onClick={() => switchMode('signin')}
                    >
                      Back to Sign In
                    </button>
                  </>
                ) : (
                <>
                  {noticeParam && !error && mode === 'signin' && (
                    <div className="alert admin-auth__alert--warning" role="status">
                      <Icon name="shield" size={16} />
                      <div>
                        <strong>Session ended</strong>
                        <span>{noticeParam}</span>
                      </div>
                    </div>
                  )}

                  {error && (
                    <div
                      className={`alert${errorCode === 'ACCOUNT_PENDING_APPROVAL' ? ' admin-auth__alert--warning' : ''}`}
                      role={errorCode === 'ACCOUNT_PENDING_APPROVAL' ? 'status' : 'alert'}
                    >
                      <Icon name={errorCode === 'ACCOUNT_PENDING_APPROVAL' ? 'shield' : 'error'} size={16} />
                      <div>
                        {errorCode === 'ACCOUNT_PENDING_APPROVAL' ? (
                          <>
                            <strong>Approval Pending</strong>
                            <span>{error}</span>
                          </>
                        ) : errorCode === 'ACCOUNT_DENIED' ? (
                          <>
                            <strong>Account Access Denied</strong>
                            <span>{error}</span>
                          </>
                        ) : (
                          <strong>{error}</strong>
                        )}
                      </div>
                    </div>
                  )}

                  {mode === 'register' && (
                    <label className="field">
                      <span className="field__label">Full Name</span>
                      <input
                        className="input"
                        type="text"
                        placeholder="Your full name"
                        autoComplete="name"
                        maxLength={80}
                        value={form.name}
                        onChange={(event) => {
                          setForm({ ...form, name: event.target.value });
                          if (fieldErrors.name) setFieldErrors((prev) => ({ ...prev, name: '' }));
                        }}
                      />
                      {fieldErrors.name && <span className="field__error">{fieldErrors.name}</span>}
                    </label>
                  )}

                  <div className={mode === 'register' ? 'auth2-row' : undefined}>
                    <label className="field">
                      <span className="field__label">Email Address</span>
                      <input
                        className="input"
                        type="email"
                        placeholder="name@example.com"
                        autoComplete="email"
                        value={form.email}
                        onChange={(event) => {
                          setForm({ ...form, email: event.target.value });
                          if (fieldErrors.email) setFieldErrors((prev) => ({ ...prev, email: '' }));
                        }}
                      />
                      {fieldErrors.email && <span className="field__error">{fieldErrors.email}</span>}
                    </label>

                    {mode === 'register' && (
                      <div className="field">
                        <span className="field__label">Mobile Number</span>
                        <PhoneInput
                          value={form.phone}
                          onChange={(digits) => {
                            setForm((prev) => ({ ...prev, phone: digits }));
                            if (fieldErrors.phone) setFieldErrors((prev) => ({ ...prev, phone: '' }));
                          }}
                          onBlur={(digits) => {
                            if (!digits || !isValidIndianMobile(digits)) {
                              setFieldErrors((prev) => ({ ...prev, phone: INDIAN_MOBILE_ERROR }));
                            }
                          }}
                          error={fieldErrors.phone}
                        />
                      </div>
                    )}
                  </div>

                  <div className={mode === 'register' ? 'auth2-row auth2-row--passwords' : undefined}>
                    <label className="field">
                      <span className="field__label auth2-password-label">
                        <span>Password</span>
                        {mode === 'signin' && (
                          <button type="button" className="link-action" onClick={openForgot}>
                            Forgot password?
                          </button>
                        )}
                      </span>
                      <span className="auth2-input-wrap">
                        <input
                          className="input auth2-input-eye"
                          type={showPassword ? 'text' : 'password'}
                          placeholder={mode === 'register' ? 'Min 8 characters' : 'Your password'}
                          autoComplete={mode === 'signin' ? 'current-password' : 'new-password'}
                          value={form.password}
                          onChange={(event) => {
                            const value = event.target.value;
                            setForm((prev) => ({ ...prev, password: value }));
                            if (fieldErrors.password || fieldErrors.confirm) {
                              setFieldErrors((prev) => ({ ...prev, password: '', confirm: '' }));
                            }
                          }}
                        />
                        <button
                          type="button"
                          className="auth-eye"
                          onClick={() => setShowPassword((visible) => !visible)}
                          aria-label={showPassword ? 'Hide password' : 'Show password'}
                        >
                          <Icon name={showPassword ? 'eye-off' : 'eye'} size={16} />
                        </button>
                      </span>
                      {fieldErrors.password && <span className="field__error">{fieldErrors.password}</span>}
                    </label>

                    {mode === 'register' && (
                      <label className="field">
                        <span className="field__label">Confirm Password</span>
                        <span className="auth2-input-wrap">
                          <input
                            className="input auth2-input-eye"
                            type={showConfirm ? 'text' : 'password'}
                            placeholder="Repeat password"
                            autoComplete="new-password"
                            value={form.confirm}
                            onChange={(event) => {
                              const value = event.target.value;
                              setForm((prev) => ({ ...prev, confirm: value }));
                              if (fieldErrors.confirm) {
                                setFieldErrors((prev) => ({ ...prev, confirm: '' }));
                              }
                            }}
                          />
                          <button
                            type="button"
                            className="auth-eye"
                            onClick={() => setShowConfirm((visible) => !visible)}
                            aria-label={showConfirm ? 'Hide confirm password' : 'Show confirm password'}
                          >
                            <Icon name={showConfirm ? 'eye-off' : 'eye'} size={16} />
                          </button>
                        </span>
                        {fieldErrors.confirm ? (
                          <span className="field__error">{fieldErrors.confirm}</span>
                        ) : form.confirm ? (
                          <span className={form.confirm === form.password ? 'field__ok' : 'field__error'}>
                            {form.confirm === form.password ? 'Passwords match' : 'Passwords do not match'}
                          </span>
                        ) : null}
                      </label>
                    )}
                  </div>

                  {mode === 'register' && (
                    <PasswordChecklist password={form.password} highlightUnmet={Boolean(fieldErrors.password)} />
                  )}

                  {mode === 'signin' && (
                    <label className="check auth2-remember">
                      <input
                        type="checkbox"
                        checked={remember}
                        onChange={(event) => setRemember(event.target.checked)}
                      />
                      <span>Remember me on this device</span>
                    </label>
                  )}

                  <button type="submit" className="btn btn--primary btn--block btn--lg" disabled={loading}>
                    {loading
                      ? mode === 'signin'
                        ? 'Signing in…'
                        : 'Creating account…'
                      : mode === 'signin'
                        ? 'Sign In'
                        : 'Create Account'}
                  </button>

                  {mode === 'signin' && (
                    <div className="auth2-admin-link">
                      <span>Store administrator?</span>
                      <Link to="/admin/login">Admin Portal →</Link>
                    </div>
                  )}
                </>
              )}
            </form>
          </section>
        </div>
      </main>
    </div>
  );
}
