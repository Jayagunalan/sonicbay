import crypto from 'node:crypto';
import User from '../models/User.js';
import { generateToken } from '../utils/generateToken.js';
import { ApiError } from '../utils/ApiError.js';
import {
  isEmailConfigured,
  sendPasswordResetLinkEmail,
  sendPasswordChangedEmail,
} from '../utils/sendEmail.js';
import { addressView } from '../utils/serialize.js';
import { normalizeIndianPhone } from '../utils/phone.js';
import { passwordStrengthMessage } from '../utils/password.js';
import { recordLoginActivity } from '../utils/recordLoginActivity.js';

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const TOKEN_RE = /^[a-f0-9]{64}$/i;
const RESET_TTL_MS = 15 * 60 * 1000;
const RESEND_COOLDOWN_MS = 60 * 1000;
const GENERIC_RESET_MESSAGE =
  'If an account exists for that email, a password reset link has been sent.';
const INVALID_RESET_MESSAGE = 'Invalid or expired reset link.';

function hashToken(rawToken) {
  return crypto.createHash('sha256').update(rawToken).digest('hex');
}

function hashesMatch(storedHash, computedHash) {
  if (typeof storedHash !== 'string' || storedHash.length !== computedHash.length) return false;
  const stored = Buffer.from(storedHash, 'utf8');
  const computed = Buffer.from(computedHash, 'utf8');
  if (stored.length !== computed.length) return false;
  return crypto.timingSafeEqual(stored, computed);
}

async function findUserByResetToken(token) {
  if (typeof token !== 'string' || !TOKEN_RE.test(token)) return null;
  const tokenHash = hashToken(token);
  const user = await User.findOne({
    resetTokenHash: tokenHash,
    resetTokenExpiresAt: { $gt: new Date() },
  }).select('+resetTokenHash +resetTokenExpiresAt');
  if (!user) return null;
  if (!hashesMatch(user.resetTokenHash, tokenHash)) return null;
  return user;
}

const ok = (res, message, data, statusCode = 200) =>
  res.status(statusCode).json({ success: true, message, data });

function sessionPayload(user) {
  return {
    user: {
      id: String(user._id),
      _id: String(user._id),
      name: user.name,
      email: user.email,
      phone: user.phone,
      role: user.role,
      approvalStatus: user.approvalStatus ?? null,
      createdAt: user.createdAt,
    },
    token: generateToken(user),
  };
}

/** Returns the 403 error for any account that is not approved (fails closed). */
function approvalError(user) {
  if (user.approvalStatus === 'pending') {
    return new ApiError(
      403,
      'Your account is awaiting approval from an admin.',
      null,
      'ACCOUNT_PENDING_APPROVAL',
    );
  }
  if (user.approvalStatus === 'denied') {
    const suffix = user.denialReason ? ` Reason: ${user.denialReason}` : '';
    return new ApiError(
      403,
      `Your account access was denied.${suffix}`,
      null,
      'ACCOUNT_DENIED',
    );
  }
  if (user.approvalStatus !== 'approved') {
    return new ApiError(
      403,
      'This account is not approved for sign-in.',
      null,
      'ACCOUNT_NOT_APPROVED',
    );
  }
  return null;
}

/** POST /api/auth/register — public signup is always a pending customer. */
export async function register(req, res) {
  const { name, email, password, phone } = req.body || {};
  const passwordProblem = passwordStrengthMessage(password);
  if (passwordProblem) throw new ApiError(400, passwordProblem);
  const storedPhone = normalizeIndianPhone(phone);
  const cleanEmail = String(email || '').trim().toLowerCase();
  const existing = await User.findOne({ email: cleanEmail });
  if (existing) throw new ApiError(409, 'An account with this email already exists');

  // Ignore any role or approval fields sent by the client. New customers stay pending.
  await User.create({
    name,
    email: cleanEmail,
    password,
    phone: storedPhone,
    role: 'customer',
    approvalStatus: 'pending',
    approvalRequestedAt: new Date(),
    reviewedBy: null,
    reviewedAt: null,
    denialReason: '',
  });

  // No JWT, session, or cookie is issued here, and no sign-in is recorded.
  return res.status(201).json({
    pendingApproval: true,
    message:
      'Your account request has been submitted. Please wait for an admin to approve your account before signing in.',
  });
}

/** POST /api/auth/login — customers and admins use the same endpoint. */
export async function login(req, res) {
  const { email, password } = req.body || {};
  const cleanEmail = String(email || '').trim().toLowerCase();
  const user = await User.findOne({ email: cleanEmail }).select('+password');
  if (!user) throw new ApiError(401, 'Invalid email or password');

  const matches = typeof password === 'string' && (await user.matchPassword(password));
  if (!matches) throw new ApiError(401, 'Invalid email or password');
  if (user.isActive === false) throw new ApiError(403, 'This account is disabled');
  const gate = approvalError(user);
  if (gate) throw gate;

  // Storefront sign-ins always record the customer portal, even for admin accounts.
  await recordLoginActivity(user._id, 'customer', req);

  return ok(res, 'Signed in', sessionPayload(user));
}

/** POST /api/auth/admin/login — admin-only login; customers get 403. */
export async function adminLogin(req, res) {
  const email = String(req.body?.email || '').trim().toLowerCase();
  const password = req.body?.password;
  if (!EMAIL_RE.test(email)) throw new ApiError(400, 'Enter a valid email address');
  if (typeof password !== 'string' || !password) throw new ApiError(400, 'Enter your password');

  const user = await User.findOne({ email }).select('+password');
  if (!user) throw new ApiError(401, 'Invalid email or password');

  const matches = await user.matchPassword(password);
  if (!matches) throw new ApiError(401, 'Invalid email or password');
  if (user.isActive === false) throw new ApiError(403, 'This account is disabled');
  if (user.role !== 'admin') {
    throw new ApiError(403, 'This account does not have admin access.');
  }
  const gate = approvalError(user);
  if (gate) throw gate;

  await recordLoginActivity(user._id, 'admin', req);

  return ok(res, 'Signed in to admin console', sessionPayload(user));
}

/** POST /api/auth/admin/register — public admin request; goes to the pending queue. */
export async function adminRegister(req, res) {
  const { name, email, password, phone } = req.body || {};

  const cleanName = String(name || '').trim();
  if (!cleanName) throw new ApiError(400, 'Enter your full name');
  if (cleanName.length > 80) throw new ApiError(400, 'Full name must be 80 characters or fewer');

  const cleanEmail = String(email || '').trim().toLowerCase();
  if (!EMAIL_RE.test(cleanEmail)) throw new ApiError(400, 'Enter a valid email address');

  const storedPhone = normalizeIndianPhone(phone, { required: true });

  const passwordProblem = passwordStrengthMessage(password);
  if (passwordProblem) throw new ApiError(400, passwordProblem);

  const existing = await User.findOne({ email: cleanEmail });
  if (existing) throw new ApiError(409, 'An account with this email already exists');

  // Ignore any role or approval fields sent by the client. New admins stay pending.
  // The User pre('save') hook hashes this plain password exactly once.
  await User.create({
    name: cleanName,
    email: cleanEmail,
    password,
    phone: storedPhone,
    role: 'admin',
    approvalStatus: 'pending',
    approvalRequestedAt: new Date(),
    reviewedBy: null,
    reviewedAt: null,
    denialReason: '',
  });

  // No JWT, session, or cookie is issued here, and no sign-in is recorded.
  return res.status(201).json({
    pendingApproval: true,
    message:
      'Your admin account request has been submitted. Please wait for an existing admin to approve your account before signing in.',
  });
}

/** GET /api/auth/me */
export async function me(req, res) {
  return ok(res, 'Profile loaded', {
    user: {
      id: String(req.user._id),
      _id: String(req.user._id),
      name: req.user.name,
      email: req.user.email,
      phone: req.user.phone,
      role: req.user.role,
      approvalStatus: req.user.approvalStatus ?? null,
      addresses: (req.user.addresses || []).map(addressView),
      wishlist: (req.user.wishlist || []).map(String),
      createdAt: req.user.createdAt,
    },
  });
}

/** PUT /api/auth/profile */
export async function updateProfile(req, res) {
  const { name, phone } = req.body || {};
  if (name !== undefined) req.user.name = String(name).trim();
  if (phone !== undefined) req.user.phone = normalizeIndianPhone(phone);
  await req.user.save();

  return ok(res, 'Profile updated', {
    user: {
      id: String(req.user._id),
      _id: String(req.user._id),
      name: req.user.name,
      email: req.user.email,
      phone: req.user.phone,
      role: req.user.role,
    },
  });
}

/** POST /api/auth/forgot-password — always answers with the same generic message. */
export async function forgotPassword(req, res) {
  const email = String(req.body?.email || '').trim().toLowerCase();
  if (!EMAIL_RE.test(email)) {
    return res.status(400).json({ success: false, message: 'Enter a valid email address' });
  }

  if (!isEmailConfigured()) {
    return res.status(500).json({
      success: false,
      message: 'Unable to send reset email right now. Please check server email configuration.',
    });
  }

  const generic = () =>
    res.status(200).json({ success: true, message: GENERIC_RESET_MESSAGE });

  const user = await User.findOne({ email }).select('+resetLastSentAt');
  if (!user) return generic();

  const lastSent = user.resetLastSentAt ? new Date(user.resetLastSentAt).getTime() : 0;
  if (lastSent && Date.now() - lastSent < RESEND_COOLDOWN_MS) return generic();

  const rawToken = crypto.randomBytes(32).toString('hex');
  user.resetTokenHash = hashToken(rawToken);
  user.resetTokenExpiresAt = new Date(Date.now() + RESET_TTL_MS);
  user.resetLastSentAt = new Date();
  await user.save();

  // Build the link strictly from the primary configured CLIENT_URL origin.
  const baseUrl = String(process.env.CLIENT_URL || '')
    .split(',')[0]
    .trim()
    .replace(/\/+$/, '');
  const resetUrl = `${baseUrl}/reset-password?token=${encodeURIComponent(rawToken)}`;

  try {
    await sendPasswordResetLinkEmail({ to: user.email, name: user.name, resetUrl });
  } catch (error) {
    console.error('[auth] failed to send password reset email:', error.message);
    try {
      user.resetTokenHash = undefined;
      user.resetTokenExpiresAt = undefined;
      user.resetLastSentAt = undefined;
      await user.save();
    } catch (clearError) {
      console.error('[auth] failed to clear reset token:', clearError.message);
    }
    return res.status(500).json({
      success: false,
      message: 'Unable to send reset email right now. Please check server email configuration.',
    });
  }

  return generic();
}

/** POST /api/auth/verify-reset-token — checks the token without changing anything. */
export async function verifyResetToken(req, res) {
  const token = req.body?.token;
  const user = await findUserByResetToken(token);
  if (!user) {
    return res.status(400).json({ valid: false, message: INVALID_RESET_MESSAGE });
  }
  return res.status(200).json({ valid: true });
}

/** POST /api/auth/reset-password — single-use reset; User pre('save') hashes once. */
export async function resetPassword(req, res) {
  const { token, newPassword } = req.body || {};
  const passwordProblem = passwordStrengthMessage(newPassword);
  if (passwordProblem) {
    return res.status(400).json({ success: false, message: passwordProblem });
  }

  const user = await findUserByResetToken(token);
  if (!user) {
    return res.status(400).json({ success: false, message: INVALID_RESET_MESSAGE });
  }

  // Assign the plain password and save once so the existing pre('save') hook hashes it.
  user.password = newPassword;
  user.passwordChangedAt = new Date();
  user.resetTokenHash = undefined;
  user.resetTokenExpiresAt = undefined;
  user.resetLastSentAt = undefined;
  await user.save();

  sendPasswordChangedEmail({ to: user.email, name: user.name }).catch((error) => {
    console.error('[auth] failed to send password-changed email:', error.message);
  });

  return res.status(200).json({
    success: true,
    message: 'Password updated successfully. You can now sign in.',
  });
}

export default {
  register,
  login,
  adminLogin,
  adminRegister,
  me,
  updateProfile,
  forgotPassword,
  verifyResetToken,
  resetPassword,
};
