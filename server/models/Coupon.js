import mongoose from 'mongoose';

const couponSchema = new mongoose.Schema(
  {
    code: { type: String, required: true, unique: true, uppercase: true, trim: true, index: true },
    type: { type: String, enum: ['percent', 'flat'], default: 'percent' },
    value: { type: Number, required: true, min: 0 },
    minOrderAmount: { type: Number, default: 0, min: 0 },
    maxDiscount: { type: Number, default: null, min: 0 },
    expiresAt: { type: Date, default: null },
    isActive: { type: Boolean, default: true },
  },
  { timestamps: true },
);

couponSchema.methods.isUsable = function (subtotal) {
  if (!this.isActive) return { ok: false, message: 'This promo code is not active' };
  if (this.expiresAt && this.expiresAt.getTime() < Date.now()) {
    return { ok: false, message: 'This promo code has expired' };
  }
  if (this.minOrderAmount && subtotal < this.minOrderAmount) {
    return {
      ok: false,
      message: `Add more items to use ${this.code} (minimum ₹${this.minOrderAmount})`,
    };
  }
  return { ok: true };
};

const Coupon = mongoose.model('Coupon', couponSchema);

export default Coupon;
