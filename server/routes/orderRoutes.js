import { Router } from 'express';
import { body } from 'express-validator';
import validate from '../middleware/validate.js';
import { protect } from '../middleware/auth.js';
import { cancelOrder, createOrder, getOrder, myOrders } from '../controllers/orderController.js';

const router = Router();

router.use(protect);

router.post(
  '/',
  [
    body('items').isArray({ min: 1 }).withMessage('Your cart is empty'),
    body('items.*.productId').isMongoId().withMessage('Invalid product in cart'),
    body('items.*.qty').optional().isInt({ min: 1 }),
    body('items.*.quantity').optional().isInt({ min: 1 }),
    body('payment').optional().trim(),
    body('deliverySpeed').optional().trim(),
    body('coupon').optional({ values: 'falsy' }).trim().isLength({ max: 24 }),
  ],
  validate,
  createOrder,
);

router.get('/my', myOrders);
router.get('/:id', getOrder);
router.put('/:id/cancel', cancelOrder);

export default router;
