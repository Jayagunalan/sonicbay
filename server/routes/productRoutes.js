import { Router } from 'express';
import { body, param } from 'express-validator';
import validate from '../middleware/validate.js';
import { optionalAuth, protect } from '../middleware/auth.js';
import {
  getProduct,
  homeProducts,
  listProducts,
  listReviews,
  relatedProducts,
  searchSuggestions,
} from '../controllers/productController.js';
import { createReview } from '../controllers/reviewController.js';

const router = Router();

router.get('/', optionalAuth, listProducts);
router.get('/home', homeProducts);
router.get('/search/suggestions', searchSuggestions);

router.get('/:id', optionalAuth, getProduct);
router.get('/:id/related', relatedProducts);
router.get('/:id/reviews', listReviews);

router.post(
  '/:id/reviews',
  protect,
  [
    param('id').isMongoId().withMessage('Invalid product id'),
    body('rating').isInt({ min: 1, max: 5 }).withMessage('Rating must be between 1 and 5'),
    body('headline').trim().notEmpty().withMessage('Add a review headline').isLength({ max: 120 }),
    body('comment').trim().notEmpty().withMessage('Add review text').isLength({ max: 1500 }),
    body('variantLabel').optional().trim().isLength({ max: 120 }),
  ],
  validate,
  createReview,
);

export default router;
