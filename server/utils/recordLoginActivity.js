import User from '../models/User.js';

/**
 * Records a successful sign-in without touching password hashing hooks.
 * `findByIdAndUpdate` skips the User pre('save') middleware on purpose.
 * Failures are logged and swallowed so tracking never breaks a login.
 */
export async function recordLoginActivity(userId, portal, req) {
  try {
    if (!userId) return;
    const now = new Date();
    const ip = String(req?.ip || req?.socket?.remoteAddress || '').slice(0, 64);
    const userAgent = String(req?.headers?.['user-agent'] || '').slice(0, 200);

    await User.findByIdAndUpdate(userId, {
      $set: { lastLoginAt: now, lastLoginPortal: portal },
      $inc: { loginCount: 1 },
      $push: {
        loginHistory: {
          $each: [{ at: now, portal, ip, userAgent }],
          $slice: -20,
        },
      },
    });
  } catch (error) {
    console.error('[auth] failed to record login activity:', error?.message || error);
  }
}

export default recordLoginActivity;
