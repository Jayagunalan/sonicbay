import { Router } from 'express';
import { body, param } from 'express-validator';
import validate from '../middleware/validate.js';
import { protect } from '../middleware/auth.js';
import { addItem, clearCart, getCart, removeItem, updateItem } from '../controllers/cartController.js';

const router = Router();

router.use(protect);

router.get('/', getCart);
router.post(
  '/items',
  [
    body('productId').isMongoId().withMessage('Invalid product id'),
    body('quantity').optional().isInt({ min: 1 }).withMessage('Quantity must be at least 1'),
    body('color').optional({ values: 'falsy' }).trim(),
    body('connection').optional({ values: 'falsy' }).trim(),
  ],
  validate,
  addItem,
);
router.put('/items/:itemId', [param('itemId').isMongoId(), body('quantity').isInt({ min: 1 })], validate, updateItem);
router.delete('/items/:itemId', [param('itemId').isMongoId()], validate, removeItem);
router.delete('/', clearCart);

export default router;
