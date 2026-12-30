/**
 * API serializers.
 *
 * The React client (built before this backend existed) expects view-model
 * objects such as `{ id, rating, reviewsCount }`. Each function here turns a
 * Mongoose document into that exact shape, so the UI needs no rewrites.
 */
import { DELIVERY_OPTIONS, PAYMENT_LABELS, normalizeDeliverySpeed } from './pricing.js';

const FALLBACK_IMAGE = '/images/headphone-1.png';

export function productView(product) {
  if (!product) return null;
  const doc = product.toObject ? product.toObject() : product;
  const images = Array.isArray(doc.images) && doc.images.length ? doc.images : [FALLBACK_IMAGE];
  const variants = Array.isArray(doc.variants) ? doc.variants : [];
  const colors = variants.length
    ? variants.map((variant) => ({ name: variant.color, hex: variant.hex || '#1b192e' }))
    : [{ name: 'Black', hex: '#1b192e' }];
  const connections =
    Array.isArray(doc.connections) && doc.connections.length
      ? doc.connections.map((option) => ({ label: option.label, delta: option.delta || 0 }))
      : [{ label: doc.connector || 'Standard', delta: 0 }];

  const specs = {};
  const rawSpecs = doc.specs || {};
  if (rawSpecs.driver) specs.Driver = rawSpecs.driver;
  if (rawSpecs.impedance) specs.Impedance = rawSpecs.impedance;
  if (rawSpecs.frequency) specs.Frequency = rawSpecs.frequency;
  if (rawSpecs.batteryOrCable) specs['Battery / Cable'] = rawSpecs.batteryOrCable;
  if (rawSpecs.weight) specs.Weight = rawSpecs.weight;

  return {
    _id: String(doc._id),
    id: String(doc._id),
    name: doc.name,
    title: doc.title,
    slug: doc.slug,
    sku: doc.sku,
    brand: doc.brand,
    category: doc.category,
    type: doc.type || 'Over-Ear',
    connectivity: doc.connectivity,
    connector: doc.connector,
    features: doc.features || [],
    price: doc.price,
    mrp: doc.mrp,
    stock: doc.stock,
    rating: Number(doc.ratingAvg) || 0,
    reviewsCount: Number(doc.ratingCount) || 0,
    signature: doc.soundSignature || 'studio',
    image: images[0],
    images,
    colors,
    connections,
    specs,
    description: doc.description || '',
    active: doc.isActive !== false,
    isBestSeller: Boolean(doc.isBestSeller),
    isTrending: Boolean(doc.isTrending),
    createdAt: doc.createdAt,
    updatedAt: doc.updatedAt,
  };
}

export function reviewView(review) {
  const doc = review.toObject ? review.toObject() : review;
  return {
    id: String(doc._id),
    productId: String(doc.product?._id || doc.product),
    author: doc.userName,
    rating: doc.rating,
    title: doc.headline,
    body: doc.comment,
    variantLabel: doc.variantLabel || '',
    date: doc.createdAt,
    verified: Boolean(doc.verifiedPurchase),
  };
}

export function addressView(address) {
  const doc = address.toObject ? address.toObject() : address;
  return {
    id: String(doc._id),
    label: doc.label || 'Home',
    name: doc.fullName,
    line1: doc.street,
    city: doc.city,
    state: doc.state,
    zip: doc.pincode,
    phone: doc.phone || '',
    isDefault: Boolean(doc.isDefault),
  };
}

export function orderView(order) {
  const doc = order.toObject ? order.toObject() : order;
  const user = doc.user && typeof doc.user === 'object' ? doc.user : null;
  const address = doc.shippingAddress || {};
  const speedKey = normalizeDeliverySpeed(doc.deliverySpeed);

  return {
    _id: String(doc._id),
    id: doc.orderNumber,
    userId: String(user?._id || doc.user),
    customerName: doc.customerName || user?.name || address.fullName || address.name || 'Customer',
    email: doc.email || user?.email || '',
    items: (doc.items || []).map((item) => ({
      _id: String(item._id),
      productId: String(item.product?._id || item.product),
      title: item.title,
      brand: item.brand || '',
      image: item.image || FALLBACK_IMAGE,
      sku: item.sku || '',
      price: item.price,
      qty: item.quantity,
      color: item.color || 'Standard',
      connection: item.connection || 'Standard',
    })),
    subtotal: doc.subtotal,
    discount: doc.discount || 0,
    shipping: doc.shippingFee || 0,
    tax: doc.tax || 0,
    total: doc.total,
    status: doc.status,
    paymentStatus: doc.paymentStatus,
    paymentMethod: doc.paymentMethod,
    payment: PAYMENT_LABELS[doc.paymentMethod] || PAYMENT_LABELS.card,
    deliverySpeed: DELIVERY_OPTIONS[speedKey].label,
    deliverySpeedKey: speedKey,
    placedAt: doc.createdAt,
    deliveredAt: doc.deliveredAt || null,
    address: {
      name: address.fullName || address.name || '',
      line1: address.street || address.line1 || '',
      city: address.city || '',
      state: address.state || '',
      zip: address.pincode || address.zip || '',
      phone: address.phone || '',
    },
    tracking: doc.tracking || '',
    coupon: doc.couponCode || '',
    statusHistory: (doc.statusHistory || []).map((entry) => ({
      status: entry.status,
      note: entry.note || '',
      updatedAt: entry.updatedAt,
      updatedBy: entry.updatedBy ? String(entry.updatedBy) : null,
    })),
    createdAt: doc.createdAt,
    updatedAt: doc.updatedAt,
  };
}

export function cartView(cart) {
  if (!cart) return { items: [], couponCode: '', coupon: null };
  const doc = cart.toObject ? cart.toObject() : cart;
  return {
    items: (doc.items || []).map((item) => ({
      itemId: String(item._id),
      productId: String(item.product?._id || item.product),
      qty: item.quantity,
      color: item.color || 'Standard',
      connection: item.connection || 'Standard',
      variantSku: item.variantSku || '',
    })),
    couponCode: doc.appliedCoupon || '',
    coupon: null,
  };
}

export function couponView(coupon, discount = 0) {
  const doc = coupon.toObject ? coupon.toObject() : coupon;
  return {
    code: doc.code,
    type: doc.type,
    value: doc.value,
    percent: doc.type === 'percent' ? doc.value : 0,
    discount,
    label: `${doc.code} — ${doc.type === 'percent' ? `${doc.value}% off` : `₹${doc.value} off`}`,
    minOrderAmount: doc.minOrderAmount || 0,
    maxDiscount: doc.maxDiscount ?? null,
  };
}

export default { productView, reviewView, addressView, orderView, cartView, couponView };
