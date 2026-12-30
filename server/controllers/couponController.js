import Coupon from '../models/Coupon.js';
import Cart from '../models/Cart.js';
import { couponView } from '../utils/serialize.js';
import { couponDiscount } from '../utils/pricing.js';
import { ApiError } from '../utils/ApiError.js';

const ok = (res, message, data) => res.json({ success: true, message, data });

/** Subtotal of the signed-in user's cart, used when the client sends no amount. */
async function cartSubtotal(userId) {
  if (!userId) return 0;
  const cart = await Cart.findOne({ user: userId }).populate('items.product');
  if (!cart) return 0;
  return cart.items.reduce((sum, item) => {
    const product = item.product;
    if (!product || product.isActive === false) return sum;
    const option = (product.connections || []).find((entry) => entry.label === item.connection);
    const unit = product.price + (option ? Number(option.delta) || 0 : 0);
    return sum + unit * item.quantity;
  }, 0);
}

/** POST /api/coupons/validate */
export async function validateCoupon(req, res) {
  const code = String(req.body?.code || '').trim().toUpperCase();
  if (!code) throw new ApiError(422, 'Enter a promo code');

  const coupon = await Coupon.findOne({ code });
  if (!coupon) throw new ApiError(404, 'This promo code is not valid');

  const remoteSubtotal = req.user ? await cartSubtotal(req.user._id) : 0;
  const clientSubtotal = Number(req.body?.subtotal) > 0 ? Number(req.body.subtotal) : 0;
  const subtotal = req.user && remoteSubtotal > 0 ? remoteSubtotal : clientSubtotal;
  const usable = coupon.isUsable(subtotal);
  if (!usable.ok) throw new ApiError(400, usable.message);

  if (req.user && remoteSubtotal > 0) {
    await Cart.findOneAndUpdate({ user: req.user._id }, { appliedCoupon: coupon.code }, { upsert: true });
  }

  return ok(res, `${coupon.code} applied`, couponView(coupon, couponDiscount(coupon, subtotal)));
}

export default { validateCoupon };
