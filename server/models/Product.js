import mongoose from 'mongoose';

const variantSchema = new mongoose.Schema(
  {
    color: { type: String, required: true, trim: true },
    hex: { type: String, trim: true, default: '#1b192e' },
    connection: { type: String, trim: true, default: '' },
    sku: { type: String, trim: true, default: '' },
    price: { type: Number, min: 0, default: 0 },
    mrp: { type: Number, min: 0, default: 0 },
    stock: { type: Number, min: 0, default: 0 },
  },
  { _id: false },
);

const connectionSchema = new mongoose.Schema(
  {
    label: { type: String, required: true, trim: true },
    delta: { type: Number, min: 0, default: 0 },
  },
  { _id: false },
);

const specsSchema = new mongoose.Schema(
  {
    driver: { type: String, trim: true, default: '' },
    impedance: { type: String, trim: true, default: '' },
    frequency: { type: String, trim: true, default: '' },
    batteryOrCable: { type: String, trim: true, default: '' },
    weight: { type: String, trim: true, default: '' },
  },
  { _id: false },
);

const productSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true, maxlength: 120 },
    title: { type: String, required: true, trim: true, maxlength: 180 },
    slug: { type: String, required: true, unique: true, lowercase: true, trim: true, index: true },
    sku: { type: String, required: true, unique: true, uppercase: true, trim: true, index: true },
    brand: { type: String, required: true, trim: true, index: true },
    category: { type: String, required: true, trim: true, index: true },
    type: { type: String, default: 'Over-Ear', trim: true, index: true },
    connectivity: { type: String, required: true, trim: true, index: true },
    connector: { type: String, trim: true, default: '' },
    soundSignature: {
      type: String,
      enum: ['studio', 'bass', 'gaming', 'open'],
      default: 'studio',
      index: true,
    },
    features: { type: [String], default: [] },
    price: { type: Number, required: true, min: 0 },
    mrp: { type: Number, required: true, min: 0 },
    stock: { type: Number, min: 0, default: 0 },
    specs: { type: specsSchema, default: () => ({}) },
    variants: { type: [variantSchema], default: [] },
    /** Connection editions with an INR price delta, as the storefront shows them. */
    connections: { type: [connectionSchema], default: [] },
    /** `/images/...` paths or https URLs only — never base64 blobs. */
    images: { type: [String], default: [] },
    description: { type: String, default: '', maxlength: 1200 },
    ratingAvg: { type: Number, min: 0, max: 5, default: 0, index: true },
    ratingCount: { type: Number, min: 0, default: 0 },
    /** Baseline catalog ratings so a handful of seed reviews keep realistic averages. */
    baseRatingAvg: { type: Number, min: 0, max: 5, default: 0 },
    baseRatingCount: { type: Number, min: 0, default: 0 },
    isBestSeller: { type: Boolean, default: false },
    isTrending: { type: Boolean, default: false },
    isActive: { type: Boolean, default: true, index: true },
  },
  { timestamps: true },
);

productSchema.index({ title: 'text', brand: 'text', category: 'text', connectivity: 'text' });
productSchema.index({ category: 1, connectivity: 1, price: 1 });
productSchema.index({ brand: 1, ratingAvg: -1 });

const Product = mongoose.model('Product', productSchema);

export default Product;
