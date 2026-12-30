import mongoose from 'mongoose';
import bcrypt from 'bcryptjs';

const addressSchema = new mongoose.Schema(
  {
    fullName: { type: String, required: true, trim: true },
    phone: { type: String, trim: true, default: '' },
    street: { type: String, required: true, trim: true },
    city: { type: String, required: true, trim: true },
    state: { type: String, required: true, trim: true },
    pincode: { type: String, required: true, trim: true },
    label: { type: String, trim: true, default: 'Home' },
    isDefault: { type: Boolean, default: false },
  },
  { _id: true },
);

const loginRecordSchema = new mongoose.Schema(
  {
    at: { type: Date, required: true },
    portal: { type: String, enum: ['customer', 'admin'], required: true },
    ip: { type: String, default: '' },
    userAgent: { type: String, default: '' },
  },
  { _id: false },
);

const userSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true, maxlength: 80 },
    email: {
      type: String,
      required: true,
      unique: true,
      lowercase: true,
      trim: true,
      index: true,
    },
    phone: { type: String, trim: true, default: '' },
    password: { type: String, required: true, minlength: 8, select: false },
    role: { type: String, enum: ['customer', 'admin'], default: 'customer' },
    // Unified approval workflow for ALL roles. null fails closed on login.
    approvalStatus: {
      type: String,
      enum: ['pending', 'approved', 'denied'],
      default: null,
    },
    approvalRequestedAt: { type: Date, default: null },
    reviewedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    reviewedAt: { type: Date, default: null },
    denialReason: { type: String, trim: true, maxlength: 300, default: '' },
    addresses: { type: [addressSchema], default: [] },
    wishlist: [{ type: mongoose.Schema.Types.ObjectId, ref: 'Product' }],
    isActive: { type: Boolean, default: true },
    lastLoginAt: { type: Date, default: null },
    loginCount: { type: Number, default: 0 },
    lastLoginPortal: { type: String, enum: ['customer', 'admin', null], default: null },
    // Recent sign-in records only; never store passwords, tokens, OTPs, or JWTs here.
    loginHistory: { type: [loginRecordSchema], default: [] },
    resetTokenHash: { type: String, select: false },
    resetTokenExpiresAt: { type: Date, select: false },
    resetLastSentAt: { type: Date, select: false },
    passwordChangedAt: { type: Date, default: null },
  },
  { timestamps: true },
);

userSchema.pre('save', async function () {
  if (!this.isModified('password')) return;
  this.password = await bcrypt.hash(this.password, 10);
});

userSchema.methods.matchPassword = function (candidate) {
  return bcrypt.compare(candidate, this.password);
};

userSchema.methods.toSafeJSON = function () {
  return {
    _id: this._id,
    id: String(this._id),
    name: this.name,
    email: this.email,
    phone: this.phone,
    role: this.role,
    approvalStatus: this.approvalStatus ?? null,
    approvalRequestedAt: this.approvalRequestedAt || null,
    reviewedBy: this.reviewedBy,
    reviewedAt: this.reviewedAt || null,
    denialReason: this.denialReason || '',
    isActive: this.isActive,
    lastLoginAt: this.lastLoginAt,
    loginCount: this.loginCount,
    lastLoginPortal: this.lastLoginPortal,
    createdAt: this.createdAt,
    updatedAt: this.updatedAt,
  };
};

const User = mongoose.model('User', userSchema);

export default User;
