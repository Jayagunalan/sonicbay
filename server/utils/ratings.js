import mongoose from 'mongoose';
import Product from '../models/Product.js';
import Review from '../models/Review.js';

/**
 * Recompute `ratingAvg` / `ratingCount` from stored reviews.
 *
 * Products are seeded with a baseline catalog rating (thousands of historic
 * ratings). The stored average stays weighted by that baseline so a few new
 * reviews do not wipe out the displayed score.
 */
export async function recalcProductRating(productId) {
  const _id = typeof productId === 'string' ? new mongoose.Types.ObjectId(productId) : productId;
  const product = await Product.findById(_id);
  if (!product) return null;

  const [stats] = await Review.aggregate([
    { $match: { product: _id } },
    { $group: { _id: null, average: { $avg: '$rating' }, count: { $sum: 1 } } },
  ]);

  const reviewCount = stats?.count || 0;
  const reviewAverage = stats?.average || 0;
  const baseCount = Number(product.baseRatingCount) || 0;
  const baseAverage = Number(product.baseRatingAvg) || 0;
  const totalCount = baseCount + reviewCount;

  product.ratingCount = totalCount;
  product.ratingAvg = totalCount
    ? Math.round(((baseAverage * baseCount + reviewAverage * reviewCount) / totalCount) * 10) / 10
    : 0;
  await product.save();

  return { ratingAvg: product.ratingAvg, ratingCount: product.ratingCount };
}

export default recalcProductRating;
