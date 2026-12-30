import { Router } from 'express';
import { param } from 'express-validator';
import validate from '../middleware/validate.js';
import { protect } from '../middleware/auth.js';
import { deleteReview } from '../controllers/reviewController.js';

const router = Router();

router.delete(
  '/:reviewId',
  protect,
  [param('reviewId').isMongoId().withMessage('Invalid review id')],
  validate,
  deleteReview,
);

export default router;
