import { Router } from 'express';
import { body, param } from 'express-validator';
import validate from '../middleware/validate.js';
import { protect } from '../middleware/auth.js';
import {
  addAddress,
  deleteAddress,
  listAddresses,
  listWishlist,
  removeWishlistItem,
  toggleWishlist,
  updateAddress,
} from '../controllers/userController.js';

const router = Router();

router.use(protect);

router.get('/addresses', listAddresses);
router.post(
  '/addresses',
  [
    body('fullName').trim().notEmpty().withMessage('Full name is required'),
    body('street').trim().notEmpty().withMessage('Street address is required'),
    body('city').trim().notEmpty().withMessage('City is required'),
    body('state').trim().notEmpty().withMessage('State is required'),
    body('pincode').trim().notEmpty().withMessage('PIN code is required').isLength({ max: 10 }),
    body('label').optional({ values: 'falsy' }).trim().isLength({ max: 40 }),
  ],
  validate,
  addAddress,
);
router.put('/addresses/:addressId', [param('addressId').isMongoId().withMessage('Invalid address id')], validate, updateAddress);
router.delete('/addresses/:addressId', [param('addressId').isMongoId().withMessage('Invalid address id')], validate, deleteAddress);

router.get('/wishlist', listWishlist);
router.post('/wishlist/:productId', [param('productId').isMongoId().withMessage('Invalid product id')], validate, toggleWishlist);
router.delete('/wishlist/:productId', [param('productId').isMongoId().withMessage('Invalid product id')], validate, removeWishlistItem);

export default router;
