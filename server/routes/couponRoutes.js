import { Router } from 'express';
import { body } from 'express-validator';
import validate from '../middleware/validate.js';
import { optionalAuth } from '../middleware/auth.js';
import { validateCoupon } from '../controllers/couponController.js';

const router = Router();

router.post(
  '/validate',
  optionalAuth,
  [
    body('code').trim().notEmpty().withMessage('Enter a promo code'),
    body('subtotal').optional().isFloat({ min: 0 }),
  ],
  validate,
  validateCoupon,
);

export default router;
