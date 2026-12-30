/**
 * Idempotent seed for the local `sonicbay` database.
 *
 * Data comes straight from the storefront mock catalog, so MongoDB and the
 * UI agree on every INR price, stock count and order total. Re-running the
 * script updates existing records instead of duplicating them.
 */
import 'dotenv/config';
import mongoose from 'mongoose';
import { connectDB, disconnectDB } from './config/db.js';
import User from './models/User.js';
import Product from './models/Product.js';
import Order from './models/Order.js';
import Review from './models/Review.js';
import Coupon from './models/Coupon.js';
import { recalcProductRating } from './utils/ratings.js';
import { normalizeDeliverySpeed, normalizePaymentMethod } from './utils/pricing.js';
import { PRODUCTS, ORDERS, REVIEWS } from '../client/src/data/mockData.js';

const slugify = (value) =>
  String(value || '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 80);

const short = (value) =>
  String(value || 'XX')
    .replace(/[^a-z0-9]/gi, '')
    .slice(0, 3)
    .toUpperCase() || 'XX';

const ADMIN_EMAIL = (process.env.ADMIN_EMAIL || 'alex.rivera@sonicbay.io').toLowerCase();
const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD || 'AdminPass2026!';
const CUSTOMER_EMAIL = (process.env.CUSTOMER_EMAIL || 'maya.lin@sonicbay.io').toLowerCase();
const CUSTOMER_PASSWORD = process.env.CUSTOMER_PASSWORD || 'AudioPass2026!';

const EXTRA_CUSTOMERS = [
  { name: 'Marcus Vance', email: 'marcus.vance@example.com' },
  { name: 'Elena Rostova', email: 'elena.rostova@example.com' },
  { name: 'Priya Raman', email: 'priya.raman@example.com' },
];

const DEMO_ADDRESSES = [
  {
    fullName: 'Maya Lin',
    phone: '+91 98450 50194',
    street: '412, 8th Cross, Indiranagar',
    city: 'Bengaluru',
    state: 'KA',
    pincode: '560038',
    label: 'Home',
    isDefault: true,
  },
  {
    fullName: 'Maya Lin',
    phone: '+91 98450 50110',
    street: '1900, 5th Avenue, HSR Layout',
    city: 'Bengaluru',
    state: 'KA',
    pincode: '560102',
    label: 'Studio Office',
    isDefault: false,
  },
];

async function upsertUser({ name, email, password, role = 'customer', addresses = [] }) {
  const existing = await User.findOne({ email });
  if (existing) {
    existing.name = name;
    existing.role = role;
    existing.approvalStatus = 'approved';
    if (!existing.addresses?.length && addresses.length) existing.addresses = addresses;
    await existing.save();
    return existing;
  }
  return User.create({ name, email, password, role, addresses, approvalStatus: 'approved' });
}

function variantsFor(product) {
  const primaryConnection = product.connections?.[0]?.label || product.connector || '';
  return product.colors.map((color) => ({
    color: color.name,
    hex: color.hex,
    connection: primaryConnection,
    sku: `${product.sku}-${short(color.name)}`,
    price: product.price,
    mrp: product.mrp,
    stock: product.stock,
  }));
}

function productDoc(product, reviewCount) {
  return {
    name: product.name,
    title: product.title,
    slug: slugify(product.title),
    sku: product.sku.toUpperCase(),
    brand: product.brand,
    category: product.category,
    type: product.type,
    connectivity: product.connectivity,
    connector: product.connector,
    soundSignature: product.signature,
    features: product.features,
    price: product.price,
    mrp: product.mrp,
    stock: product.stock,
    specs: {
      driver: product.specs.Driver || '',
      impedance: product.specs.Impedance || '',
      frequency: product.specs.Frequency || '',
      batteryOrCable: product.specs['Battery / Cable'] || '',
      weight: product.specs.Weight || '',
    },
    variants: variantsFor(product),
    connections: product.connections,
    images: product.images,
    description: product.description,
    ratingAvg: product.rating,
    ratingCount: product.reviewsCount,
    baseRatingAvg: product.rating,
    baseRatingCount: Math.max(0, product.reviewsCount - reviewCount),
    isBestSeller: product.reviewsCount >= 2000,
    isTrending: product.mrp > product.price,
    isActive: product.active !== false,
  };
}

async function seedProducts() {
  let created = 0;
  let updated = 0;
  const bySku = new Map();
  const byMockId = new Map();

  for (const product of PRODUCTS) {
    const reviewCount = REVIEWS.filter((review) => review.productId === product.id).length;
    const doc = productDoc(product, reviewCount);
    const existing = await Product.findOne({ sku: doc.sku });
    let saved;
    if (existing) {
      Object.assign(existing, doc);
      saved = await existing.save();
      updated += 1;
    } else {
      saved = await Product.create(doc);
      created += 1;
    }
    bySku.set(product.sku, saved);
    byMockId.set(product.id, saved);
  }

  return { created, updated, bySku, byMockId };
}

async function seedReviews({ productsByMockId, usersByEmail }) {
  let count = 0;
  const fallbackUser = [...usersByEmail.values()].find((user) => user.role === 'customer');

  for (const review of REVIEWS) {
    const product = productsByMockId.get(review.productId);
    if (!product) continue;
    const author =
      usersByEmail.get(`${review.author.split(' ')[0].toLowerCase()}`) || fallbackUser;
    const doc = {
      product: product._id,
      user: author._id,
      userName: review.author,
      rating: review.rating,
      headline: review.title,
      comment: review.body,
      variantLabel: '',
      verifiedPurchase: Boolean(review.verified),
    };
    const existing = await Review.findOne({ product: product._id, headline: review.title });
    if (existing) {
      Object.assign(existing, doc);
      await existing.save();
    } else {
      await Review.create(doc);
      count += 1;
    }
  }

  const productIds = new Set([...productsByMockId.values()].map((product) => String(product._id)));
  for (const id of productIds) {
    await recalcProductRating(id);
  }

  return count;
}

async function seedCoupons() {
  const coupons = [
    { code: 'AUDIO10', type: 'percent', value: 10, minOrderAmount: 0, maxDiscount: 5000, isActive: true },
    { code: 'AUDIO20', type: 'percent', value: 10, minOrderAmount: 0, maxDiscount: 5000, isActive: true },
  ];
  for (const coupon of coupons) {
    await Coupon.updateOne(
      { code: coupon.code },
      { $set: coupon },
      { upsert: true, runValidators: true },
    );
  }
  return coupons.length;
}

async function seedOrders({ productsByMockId, usersByEmail }) {
  const userForMockId = {
    'user-demo': usersByEmail.get(CUSTOMER_EMAIL),
    'user-marcus': usersByEmail.get('marcus.vance@example.com'),
    'user-elena': usersByEmail.get('elena.rostova@example.com'),
    'user-priya': usersByEmail.get('priya.raman@example.com'),
  };

  let created = 0;

  for (const order of ORDERS) {
    const exists = await Order.findOne({ orderNumber: order.id });
    if (exists) continue;

    const customer = userForMockId[order.userId] || usersByEmail.get(CUSTOMER_EMAIL);
    const items = order.items
      .map((line) => {
        const product = productsByMockId.get(line.productId);
        if (!product) return null;
        return {
          product: product._id,
          title: line.title,
          brand: line.brand,
          image: line.image,
          sku: line.sku,
          variantSku: line.sku,
          color: line.color || 'Standard',
          connection: line.connection || 'Standard',
          price: line.price,
          quantity: line.qty,
        };
      })
      .filter(Boolean);

    if (!items.length) continue;

    const placedAt = new Date(`${order.placedAt}T10:30:00.000Z`);
    const doc = new Order({
      orderNumber: order.id,
      user: customer._id,
      customerName: order.customerName,
      email: order.email,
      items,
      shippingAddress: {
        fullName: order.address.name,
        phone: order.address.phone,
        street: order.address.line1,
        city: order.address.city,
        state: order.address.state,
        pincode: order.address.zip,
        label: 'Home',
      },
      deliverySpeed: normalizeDeliverySpeed(order.deliverySpeed),
      paymentMethod: normalizePaymentMethod(order.payment),
      paymentStatus:
        order.status === 'Cancelled' ? 'refunded' : order.payment === 'Cash on Delivery' ? 'pending' : 'paid',
      subtotal: order.subtotal,
      discount: order.discount,
      shippingFee: order.shipping,
      tax: order.tax,
      total: order.total,
      couponCode: order.coupon || '',
      status: order.status,
      tracking: order.tracking || '',
      deliveredAt: order.deliveredAt ? new Date(`${order.deliveredAt}T18:00:00.000Z`) : null,
      statusHistory: [
        { status: 'Pending', note: 'Order placed', updatedAt: placedAt, updatedBy: customer._id },
        ...(order.status !== 'Pending'
          ? [{ status: order.status, note: `Seeded as ${order.status}`, updatedAt: placedAt, updatedBy: customer._id }]
          : []),
      ],
      createdAt: placedAt,
      updatedAt: placedAt,
    });

    await doc.save({ timestamps: false });
    created += 1;
  }

  return created;
}

async function seed() {
  console.log('[seed] connecting…');
  await connectDB();

  const admin = await upsertUser({
    name: 'Alex Rivera',
    email: ADMIN_EMAIL,
    password: ADMIN_PASSWORD,
    role: 'admin',
  });
  const customer = await upsertUser({
    name: 'Maya Lin',
    email: CUSTOMER_EMAIL,
    password: CUSTOMER_PASSWORD,
    addresses: DEMO_ADDRESSES,
  });

  const usersByEmail = new Map([
    [ADMIN_EMAIL, admin],
    [CUSTOMER_EMAIL, customer],
  ]);

  for (const extra of EXTRA_CUSTOMERS) {
    // eslint-disable-next-line no-await-in-loop
    const user = await upsertUser({ ...extra, password: CUSTOMER_PASSWORD });
    usersByEmail.set(extra.email, user);
  }

  const firstNameMap = new Map();
  for (const user of usersByEmail.values()) {
    firstNameMap.set(user.name.split(' ')[0].toLowerCase(), user);
  }

  const products = await seedProducts();
  const reviewsCreated = await seedReviews({ productsByMockId: products.byMockId, usersByEmail: firstNameMap });
  const couponCount = await seedCoupons();
  const ordersCreated = await seedOrders({ productsByMockId: products.byMockId, usersByEmail });

  const totals = {
    users: await User.countDocuments({}),
    products: await Product.countDocuments({}),
    reviews: await Review.countDocuments({}),
    coupons: await Coupon.countDocuments({}),
    orders: await Order.countDocuments({}),
  };

  console.log('[seed] done');
  console.log(`[seed] products: +${products.created} new, ${products.updated} updated`);
  console.log(`[seed] reviews: +${reviewsCreated} new`);
  console.log(`[seed] coupons: ${couponCount} upserted`);
  console.log(`[seed] orders: +${ordersCreated} new`);
  console.log('[seed] collections:', totals);

  await disconnectDB();
}

seed()
  .then(() => process.exit(0))
  .catch(async (error) => {
    console.error('[seed] failed:', error);
    await mongoose.disconnect().catch(() => {});
    process.exit(1);
  });
