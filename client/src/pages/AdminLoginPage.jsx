import { useEffect, useState } from 'react';
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import Icon from '../components/Icon';
import PasswordChecklist from '../components/PasswordChecklist';
import PhoneInput from '../components/PhoneInput';
import { useAuth } from '../context/AuthContext';
import { USE_MOCK, requestPasswordReset } from '../services/api';
import { INDIAN_MOBILE_ERROR, isValidIndianMobile } from '../utils/phone';
import {
  PASSWORD_ERROR_MESSAGE,
  PASSWORD_MISMATCH_MESSAGE,
  isPasswordStrong,
} from '../utils/passwordValidation';

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function safeAdminRedirect(value) {
  if (!value || typeof value !== 'string') return '/admin';
  if (!/^\/admin(?:\/|$|\?)/.test(value)) return '/admin';
  if (value.startsWith('/admin/login') || value.startsWith('/admin/register')) return '/admin';
  return value;
}

function initialMode(pathname, tabParam, forgotParam) {
  if (pathname === '/admin/register' || tabParam === 'register') return 'register';
  if (forgotParam === '1') return 'forgot';
  return 'signin';
}

export default function AdminLoginPage() {
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const { adminLogin, adminRegister, loading, error, errorCode, clearError, isAdmin } = useAuth();

  const tabParam = params.get('tab');
  const forgotParam = params.get('forgot');
  const redirectParam = params.get('redirect');
  const noticeParam = params.get('notice');

  const [mode, setMode] = useState(() => initialMode(pathname, tabParam, forgotParam));
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);
  const [requestSent, setRequestSent] = useState(false);
  const [remember, setRemember] = useState(true);
  const [forgotSent, setForgotSent] = useState(false);
  const [forgotSending, setForgotSending] = useState(false);
  const [forgotError, setForgotError] = useState('');
  const [cooldown, setCooldown] = useState(0);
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
    if (!isAdmin) return;
    navigate(safeAdminRedirect(redirectParam), { replace: true });
  }, [isAdmin, navigate, redirectParam]);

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
    navigate(withRedirect(next === 'register' ? '/admin/login?tab=register' : '/admin/login'), { replace: true });
  };

  const openForgot = () => {
    setMode('forgot');
    setFieldErrors({});
    resetForgotState();
    clearError();
    navigate(withRedirect('/admin/login?forgot=1'), { replace: true });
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
        await adminLogin({ email: form.email.trim(), password: form.password, remember });
      } else {
        const result = await adminRegister({
          name: form.name.trim(),
          email: form.email.trim(),
          password: form.password,
          phone: `+91${form.phone}`,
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
    <div className="admin-auth">
      <header className="admin-auth__topbar">
        <Link to="/" className="admin-auth__brand" aria-label="SonicBay home">
          <Icon name="headphones" size={22} />
          <span>SonicBay</span>
          <span className="admin-auth__tag">ADMIN</span>
        </Link>
        <div className="admin-auth__topbar-right">
          <Link to="/" className="admin-auth__toplink">
            ← Back to Storefront
          </Link>
          <Link to="/login" className="admin-auth__toplink">
            Customer Sign In
          </Link>
        </div>
      </header>

      <main className="admin-auth__main">
        <div className="admin-auth__card">
          <div className="admin-auth__head">
            <h1 className="admin-auth__title">Admin Console</h1>
            <p className="admin-auth__subtitle">Authorized store management access.</p>
          </div>

          {mode === 'forgot' ? (
            <div className="admin-auth__forgot-head">
              <h2 className="admin-auth__section-title">Forgot Password?</h2>
              <p className="admin-auth__hint">
                Enter your admin account email and we will send a one-time reset link. The link expires in 15 minutes.
              </p>
            </div>
          ) : (
            <div className="admin-auth__tabs" role="tablist" aria-label="Admin authentication mode">
              <button
                type="button"
                role="tab"
                aria-selected={mode === 'signin'}
                className={`admin-auth__tab${mode === 'signin' ? ' admin-auth__tab--active' : ''}`}
                onClick={() => switchMode('signin')}
              >
                Sign In
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={mode === 'register'}
                className={`admin-auth__tab${mode === 'register' ? ' admin-auth__tab--active' : ''}`}
                onClick={() => switchMode('register')}
              >
                Create Admin Account
              </button>
            </div>
          )}

          {mode === 'register' && USE_MOCK && (
            <div className="admin-auth__notice" role="status">
              <Icon name="error" size={16} />
              <span>
                Mock mode is on. Admin account creation needs the live backend. Set{' '}
                <code>VITE_USE_MOCK_DATA=false</code> in <code>client/.env</code> and restart the client.
              </span>
            </div>
          )}

          <form className="admin-auth__form" onSubmit={submit} noValidate>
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
                  <div className="admin-auth__back-row">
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
                  <div className="admin-auth__back-row">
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
                    Your admin account request has been submitted. An existing approved admin must approve
                    your account in <strong>Users</strong> before you can sign in.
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

                <div className={mode === 'register' ? 'admin-auth__row' : undefined}>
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

                <div className={mode === 'register' ? 'admin-auth__row admin-auth__row--passwords' : undefined}>
                  <label className="field">
                    <span className="field__label admin-auth__password-label">
                      <span>Password</span>
                      {mode === 'signin' && (
                        <button type="button" className="link-action" onClick={openForgot}>
                          Forgot password?
                        </button>
                      )}
                    </span>
                    <span className="admin-auth__input-wrap">
                      <input
                        className="input admin-auth__eye-input"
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
                        className="admin-auth__eye"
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
                      <span className="admin-auth__input-wrap">
                        <input
                          className="input admin-auth__eye-input"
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
                          className="admin-auth__eye"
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
                  <label className="check admin-auth__remember">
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
                      : 'Creating admin account…'
                    : mode === 'signin'
                      ? 'Sign In to Admin Console'
                      : 'Create Admin Account'}
                </button>

                {mode === 'signin' && (
                  <div className="admin-auth__foot">
                    <span>Looking for your customer account?</span>
                    <Link to="/login">Customer Sign In →</Link>
                  </div>
                )}
              </>
            )}
          </form>
        </div>
      </main>
    </div>
  );
}
