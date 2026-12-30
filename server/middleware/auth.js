import User from '../models/User.js';
import { verifyToken } from '../utils/generateToken.js';
import { forbidden, unauthorized } from '../utils/ApiError.js';

const JWT_ERRORS = new Set(['JsonWebTokenError', 'TokenExpiredError', 'NotBeforeError']);

function bearerToken(req) {
  const header = req.headers.authorization || '';
  if (header.startsWith('Bearer ')) return header.slice(7).trim();
  return '';
}

async function userFromToken(token) {
  const payload = verifyToken(token);
  const user = await User.findById(payload.id).select(
    'name email phone role approvalStatus isActive addresses wishlist createdAt passwordChangedAt',
  );
  if (!user) {
    const error = unauthorized('Account no longer exists.');
    error.code = 'ACCOUNT_NOT_FOUND';
    throw error;
  }
  if (user.passwordChangedAt && payload.iat) {
    const changedAtSec = Math.floor(new Date(user.passwordChangedAt).getTime() / 1000);
    if (payload.iat < changedAtSec - 1) {
      throw unauthorized('Session is no longer valid');
    }
  }
  return user;
}

/** Requires a valid `Authorization: Bearer <jwt>` header and an approved account. */
export async function protect(req, res, next) {
  const token = bearerToken(req);
  if (!token) return next(unauthorized('Sign in to continue'));
  try {
    const user = await userFromToken(token);
    if (user.isActive === false || user.approvalStatus !== 'approved') {
      return next(forbidden('Account access is not approved.'));
    }
    req.user = user;
    return next();
  } catch (error) {
    if (error?.statusCode) return next(error);
    if (JWT_ERRORS.has(error?.name)) return next(unauthorized('Session is no longer valid'));
    return next(error);
  }
}

/** Attaches req.user when a valid approved token is present, but never blocks. */
export async function optionalAuth(req, res, next) {
  const token = bearerToken(req);
  if (!token) return next();
  try {
    const user = await userFromToken(token);
    if (user && user.isActive !== false && user.approvalStatus === 'approved') req.user = user;
  } catch {
    /* ignore bad tokens on public routes */
  }
  return next();
}

export async function requireAdmin(req, res, next) {
  if (!req.user) return next(unauthorized('Sign in to continue'));
  try {
    // Reload role and approval state from MongoDB on every admin request.
    const fresh = await User.findById(req.user._id)
      .select('role approvalStatus isActive')
      .lean();
    if (!fresh) return next(unauthorized('Account no longer exists.'));
    if (fresh.isActive === false || fresh.approvalStatus !== 'approved') {
      return next(forbidden('Account access is not approved.'));
    }
    if (fresh.role !== 'admin') {
      const error = forbidden('Administrator access required');
      error.code = 'ADMIN_ACCESS_REVOKED';
      return next(error);
    }
    req.user.role = fresh.role;
    req.user.approvalStatus = fresh.approvalStatus;
    return next();
  } catch (error) {
    if (error?.statusCode) return next(error);
    return next(error);
  }
}

export default { protect, optionalAuth, requireAdmin };
