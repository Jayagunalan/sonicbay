import Review from '../models/Review.js';
import Product from '../models/Product.js';
import Order from '../models/Order.js';
import { recalcProductRating } from '../utils/ratings.js';
import { reviewView } from '../utils/serialize.js';
import { ApiError, notFound } from '../utils/ApiError.js';

const ok = (res, message, data, statusCode = 200) =>
  res.status(statusCode).json({ success: true, message, data });

/** POST /api/products/:id/reviews */
export async function createReview(req, res) {
  const product = await Product.findById(req.params.id);
  if (!product || product.isActive === false) throw notFound('Headphone not found');

  const existing = await Review.findOne({ product: product._id, user: req.user._id });
  if (existing) {
    throw new ApiError(409, 'You have already reviewed this headphone');
  }

  const { rating, headline, comment, variantLabel } = req.body || {};

  const delivered = await Order.findOne({
    user: req.user._id,
    status: 'Delivered',
    'items.product': product._id,
  });

  const review = await Review.create({
    product: product._id,
    user: req.user._id,
    userName: req.user.name || 'Customer',
    rating: Number(rating),
    headline,
    comment,
    variantLabel: variantLabel || '',
    verifiedPurchase: Boolean(delivered),
  });

  await recalcProductRating(product._id);
  return ok(res, 'Review published', reviewView(review), 201);
}

/** GET /api/products/:id/reviews is served by productController.listReviews. */
export async function deleteReview(req, res) {
  const review = await Review.findById(req.params.reviewId);
  if (!review) throw notFound('Review not found');
  const isOwner = String(review.user) === String(req.user._id);
  if (!isOwner && req.user.role !== 'admin') throw new ApiError(403, 'Access denied');

  const productId = review.product;
  await review.deleteOne();
  await recalcProductRating(productId);
  return ok(res, 'Review deleted', { id: String(review._id) });
}

export default { createReview, deleteReview };
