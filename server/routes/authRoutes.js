import { Router } from 'express';
import { body } from 'express-validator';
import { rateLimit } from 'express-rate-limit';
import validate from '../middleware/validate.js';
import { protect } from '../middleware/auth.js';
import {
  login,
  adminLogin,
  adminRegister,
  me,
  register,
  updateProfile,
  forgotPassword,
  verifyResetToken,
  resetPassword,
} from '../controllers/authController.js';

const router = Router();

function resetLimiter(limit, windowMinutes) {
  return rateLimit({
    windowMs: windowMinutes * 60 * 1000,
    limit,
    standardHeaders: true,
    legacyHeaders: false,
    handler(req, res) {
      res.status(429).json({
        success: false,
        message: 'Too many requests. Please wait a few minutes and try again.',
      });
    },
  });
}

const forgotPasswordLimiter = resetLimiter(5, 15);
const verifyResetTokenLimiter = resetLimiter(30, 15);
const resetPasswordLimiter = resetLimiter(10, 15);
const adminAuthLimiter = resetLimiter(15, 15);
const loginLimiter = resetLimiter(30, 15);
const registerLimiter = resetLimiter(15, 15);

router.post(
  '/register',
  registerLimiter,
  [
    body('name').trim().notEmpty().withMessage('Enter your full name').isLength({ max: 80 }),
    body('email').trim().isEmail().withMessage('Enter a valid email address'),
  ],
  validate,
  register,
);

router.post(
  '/login',
  loginLimiter,
  [
    body('email').trim().isEmail().withMessage('Enter a valid email address'),
    body('password').isString().notEmpty().withMessage('Enter your password'),
  ],
  validate,
  login,
);

router.post('/admin/login', adminAuthLimiter, adminLogin);
router.post('/admin/register', adminAuthLimiter, adminRegister);

router.post('/forgot-password', forgotPasswordLimiter, forgotPassword);
router.post('/verify-reset-token', verifyResetTokenLimiter, verifyResetToken);
router.post('/reset-password', resetPasswordLimiter, resetPassword);

router.get('/me', protect, me);

router.put(
  '/profile',
  protect,
  [
    body('name').optional().trim().notEmpty().withMessage('Name cannot be empty').isLength({ max: 80 }),
  ],
  validate,
  updateProfile,
);

export default router;
