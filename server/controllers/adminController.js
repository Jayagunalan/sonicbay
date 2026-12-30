import mongoose from 'mongoose';
import Product from '../models/Product.js';
import Order from '../models/Order.js';
import User from '../models/User.js';
import Cart from '../models/Cart.js';
import Review from '../models/Review.js';
import { productView, orderView } from '../utils/serialize.js';
import { buildProductQuery, buildProductSort } from './productController.js';
import { ORDER_STATUSES } from '../models/Order.js';
import { notifyOrderStatus } from '../utils/notifyOrderStatus.js';
import { ApiError, notFound } from '../utils/ApiError.js';
import { runInBackground } from '../utils/vercel.js';
import { ingestRag } from '../rag/ingest.js';
import {
  isEmailConfigured,
  sendAccountApprovedEmail,
  sendAccountDeniedEmail,
  sendAccountRoleUpdatedEmail,
} from '../utils/sendEmail.js';

const ok = (res, message, data, statusCode = 200) =>
  res.status(statusCode).json({ success: true, message, data });

const ACTIVE_STATUSES = ['Pending', 'Processing', 'Shipped', 'Out for Delivery'];
const PALETTE = ['#1b192e', '#c7c4d8', '#4f46e5', '#2dd4bf', '#be123c'];

const slugify = (value) =>
  String(value || '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 80);

function autoSku(body) {
  const brand = String(body.brand || 'SB').replace(/[^a-z0-9]/gi, '').slice(0, 3).toUpperCase();
  const model = String(body.name || body.title || 'HP')
    .replace(/[^a-z0-9]/gi, '')
    .slice(0, 8)
    .toUpperCase();
  return `${brand || 'SB'}-${model || 'HP'}-${Math.floor(100 + Math.random() * 900)}`;
}

function pickSpec(source, keys, fallback = '') {
  for (const key of keys) {
    if (source[key] !== undefined) return String(source[key] ?? '').trim();
  }
  return fallback;
}

function specsFromPayload(payload, existing) {
  const source = payload.specs && typeof payload.specs === 'object' ? payload.specs : {};
  return {
    driver: pickSpec(source, ['driver', 'Driver'], existing?.specs?.driver || ''),
    impedance: pickSpec(source, ['impedance', 'Impedance'], existing?.specs?.impedance || ''),
    frequency: pickSpec(source, ['frequency', 'Frequency'], existing?.specs?.frequency || ''),
    batteryOrCable: pickSpec(
      source,
      ['batteryOrCable', 'Battery / Cable', 'battery'],
      existing?.specs?.batteryOrCable || '',
    ),
    weight: pickSpec(source, ['weight', 'Weight'], existing?.specs?.weight || ''),
  };
}

function cleanImages(images) {
  const list = (Array.isArray(images) ? images : String(images || '').split(','))
    .map((value) => String(value).trim())
    .filter(Boolean);
  for (const value of list) {
    const lower = value.toLowerCase();
    if (lower.startsWith('data:')) {
      throw new ApiError(422, 'Use image paths or URLs — base64 image data is not accepted');
    }
    if (!value.startsWith('/') && !lower.startsWith('https://') && !lower.startsWith('http://')) {
      throw new ApiError(422, 'Images must be relative /images/... paths or http(s) URLs');
    }
  }
  return list.length ? list : ['/images/headphone-1.png'];
}

/**
 * Maps both the admin panel payload (colors, specs.Driver, active) and the
 * API-native payload (variants, specs.driver, isActive) into one document patch.
 */
function productPayload(rawBody, existing = null) {
  const body = rawBody || {};
  const title = body.title !== undefined ? String(body.title).trim() : existing?.title;
  if (!title) throw new ApiError(422, 'A product title is required');

  const brand = body.brand !== undefined ? String(body.brand).trim() : existing?.brand;
  if (!brand) throw new ApiError(422, 'A brand is required');

  if (body.price === '' || body.price === null) {
    throw new ApiError(422, 'Price must be a positive INR amount');
  }
  const rawPrice = body.price !== undefined ? Number(body.price) : existing?.price;
  if (!Number.isFinite(rawPrice) || rawPrice < 0) {
    throw new ApiError(422, 'Price must be a positive INR amount');
  }
  const mrpProvided = body.mrp !== undefined && body.mrp !== '' && body.mrp !== null;
  const mrpRaw = mrpProvided ? Number(body.mrp) : existing?.mrp ?? rawPrice;
  const mrp = Math.max(rawPrice, Number.isFinite(mrpRaw) ? mrpRaw : rawPrice);

  const stockProvided = body.stock !== undefined && body.stock !== '' && body.stock !== null;
  const stockRaw = stockProvided ? Number(body.stock) : existing?.stock ?? 0;
  const stock = Math.max(0, Number.isFinite(stockRaw) ? Math.round(stockRaw) : 0);

  const connector = body.connector !== undefined ? String(body.connector).trim() : existing?.connector || '';
  const connectivity =
    body.connectivity !== undefined ? String(body.connectivity).trim() : existing?.connectivity || 'Wireless';

  const connections =
    Array.isArray(body.connections) && body.connections.length
      ? body.connections.map((option) => ({
          label: String(option.label || '').trim() || connector || 'Standard',
          delta: Math.max(0, Number(option.delta) || 0),
        }))
      : existing?.connections?.length
        ? existing.connections
        : [{ label: connector || 'Standard', delta: 0 }];

  const sku = String(body.sku || existing?.sku || autoSku({ ...body, brand })).toUpperCase();

  let variants = [];
  if (Array.isArray(body.variants) && body.variants.length) {
    variants = body.variants.map((variant, index) => ({
      color: String(variant.color || variant.name || `Edition ${index + 1}`).trim(),
      hex: variant.hex || PALETTE[index % PALETTE.length],
      connection: variant.connection || connections[0]?.label || '',
      sku: String(variant.sku || `${sku}-${index + 1}`).toUpperCase(),
      price:
        variant.price !== '' && variant.price !== null && variant.price !== undefined && Number(variant.price) >= 0
          ? Number(variant.price)
          : rawPrice,
      mrp:
        variant.mrp !== '' && variant.mrp !== null && variant.mrp !== undefined && Number(variant.mrp) >= 0
          ? Number(variant.mrp)
          : mrp,
      stock: Math.max(0, Number(variant.stock) || 0),
    }));
  } else if (Array.isArray(body.colors) && body.colors.length) {
    const existingByColor = new Map(
      (existing?.variants || []).map((v) => [String(v.color || '').toLowerCase(), v]),
    );
    variants = body.colors.map((color, index) => {
      const name = typeof color === 'string' ? color : color.name || color.color || `Edition ${index + 1}`;
      const prior = existingByColor.get(String(name).trim().toLowerCase());
      const hex =
        (typeof color === 'object' && color.hex) ||
        prior?.hex ||
        PALETTE[index % PALETTE.length];
      return {
        color: String(name).trim(),
        hex,
        connection: prior?.connection || connections[0]?.label || '',
        sku: prior?.sku || `${sku}-${String(name).replace(/[^a-z0-9]/gi, '').slice(0, 3).toUpperCase() || index + 1}`,
        price: rawPrice,
        mrp,
        stock,
      };
    });
  } else if (existing?.variants?.length) {
    variants = existing.variants;
  } else {
    variants = [
      {
        color: 'Black',
        hex: PALETTE[0],
        connection: connections[0]?.label || '',
        sku: `${sku}-BLK`,
        price: rawPrice,
        mrp,
        stock,
      },
    ];
  }

  const name =
    body.name !== undefined
      ? String(body.name).trim()
      : existing?.name || `${brand} ${title.split(' ')[0]}`;

  return {
    name: name || title,
    title,
    brand,
    category: body.category !== undefined ? String(body.category).trim() : existing?.category || 'Wireless ANC Over-Ear',
    type: body.type !== undefined ? String(body.type).trim() : existing?.type || 'Over-Ear',
    connectivity,
    connector,
    soundSignature: body.soundSignature || body.signature || existing?.soundSignature || 'studio',
    features: Array.isArray(body.features) ? body.features.map(String) : body.features !== undefined ? [] : existing?.features || [],
    price: rawPrice,
    mrp,
    stock,
    specs: specsFromPayload(body, existing),
    variants,
    connections,
    images: body.images !== undefined ? cleanImages(body.images) : existing?.images?.length ? existing.images : ['/images/headphone-1.png'],
    description: body.description !== undefined ? String(body.description) : existing?.description || '',
    sku,
    isBestSeller: body.isBestSeller !== undefined ? Boolean(body.isBestSeller) : existing?.isBestSeller || false,
    isTrending: body.isTrending !== undefined ? Boolean(body.isTrending) : existing?.isTrending || false,
    isActive:
      body.isActive !== undefined
        ? Boolean(body.isActive)
        : body.active !== undefined
          ? Boolean(body.active)
          : existing?.isActive ?? true,
  };
}

async function uniqueSlug(title, sku, ignoreId = null) {
  const base = slugify(title) || slugify(sku) || 'headphone';
  let candidate = base;
  let suffix = 2;
  // eslint-disable-next-line no-await-in-loop
  while (await Product.exists({ slug: candidate, _id: { $ne: ignoreId } })) {
    candidate = `${base}-${suffix}`;
    suffix += 1;
  }
  return candidate;
}

/** GET /api/admin/dashboard */
export async function dashboard(req, res) {
  const [
    revenueAgg,
    activeOrders,
    awaitingDispatch,
    skuCount,
    activeSkus,
    brands,
    categories,
    lowStockDocs,
    lowStockCount,
    outOfStockDocs,
    outOfStockCount,
  ] = await Promise.all([
    Order.aggregate([
      { $match: { status: { $ne: 'Cancelled' } } },
      { $group: { _id: null, total: { $sum: '$total' } } },
    ]),
    Order.countDocuments({ status: { $in: ACTIVE_STATUSES } }),
    Order.countDocuments({ status: { $in: ['Pending', 'Processing'] } }),
    Product.countDocuments({}),
    Product.countDocuments({ isActive: true }),
    Product.distinct('brand'),
    Product.distinct('category'),
    Product.find({ isActive: true, stock: { $gt: 0, $lte: 5 } }).sort({ stock: 1 }).limit(10),
    Product.countDocuments({ isActive: true, stock: { $gt: 0, $lte: 5 } }),
    Product.find({ isActive: true, stock: { $lte: 0 } }).limit(50),
    Product.countDocuments({ isActive: true, stock: { $lte: 0 } }),
  ]);

  const IST_OFFSET_MS = 5.5 * 60 * 60 * 1000;
  const nowIst = new Date(Date.now() + IST_OFFSET_MS);
  const todayIstDay = new Date(Date.UTC(nowIst.getUTCFullYear(), nowIst.getUTCMonth(), nowIst.getUTCDate()));
  const startDay = new Date(todayIstDay);
  startDay.setUTCDate(startDay.getUTCDate() - 6);
  const sinceUtc = new Date(startDay.getTime() - IST_OFFSET_MS);

  const dailyAgg = await Order.aggregate([
    { $match: { createdAt: { $gte: sinceUtc } } },
    {
      $group: {
        _id: { $dateToString: { format: '%Y-%m-%d', date: '$createdAt', timezone: 'Asia/Kolkata' } },
        revenue: { $sum: { $cond: [{ $eq: ['$status', 'Cancelled'] }, 0, '$total'] } },
        orders: { $sum: 1 },
      },
    },
  ]);
  const dailyMap = new Map(dailyAgg.map((row) => [row._id, row]));

  const chart = Array.from({ length: 7 }).map((_, index) => {
    const date = new Date(startDay);
    date.setUTCDate(date.getUTCDate() + index);
    const key = date.toISOString().slice(0, 10);
    const row = dailyMap.get(key);
    return {
      date: key,
      label: date.toLocaleDateString('en-IN', { month: 'short', day: 'numeric', timeZone: 'UTC' }),
      revenue: row?.revenue || 0,
      orders: row?.orders || 0,
    };
  });

  const orders = await Order.find({}).sort({ createdAt: -1 }).limit(50);

  return ok(res, 'Dashboard loaded', {
    revenue: revenueAgg[0]?.total || 0,
    activeOrders,
    awaitingDispatch,
    skuCount,
    activeSkus,
    brands: brands.length,
    categories: categories.length,
    lowStock: lowStockDocs.map(productView),
    lowStockCount,
    outOfStock: outOfStockDocs.map(productView),
    outOfStockCount,
    chart,
    orders: orders.map(orderView),
    recentOrders: orders.slice(0, 5).map(orderView),
  });
}

/** GET /api/admin/products */
export async function listProducts(req, res) {
  const filter = buildProductQuery(req.query, { isAdmin: true });
  const pageSize = Math.min(200, Math.max(1, Number(req.query.limit || req.query.pageSize) || 100));
  const page = Math.max(1, Number(req.query.page) || 1);
  const [total, docs] = await Promise.all([
    Product.countDocuments(filter),
    Product.find(filter)
      .sort(buildProductSort(req.query.sort))
      .skip((page - 1) * pageSize)
      .limit(pageSize),
  ]);
  return ok(res, 'Products loaded', {
    items: docs.map(productView),
    total,
    page,
    pages: Math.max(1, Math.ceil(total / pageSize)),
    pageSize,
  });
}

/** POST /api/admin/products */
export async function createProduct(req, res) {
  const body = req.body || {};
  const payload = productPayload(body, null);
  payload.slug = await uniqueSlug(payload.title, payload.sku);
  payload.baseRatingAvg = Number(body.baseRatingAvg) || 0;
  payload.baseRatingCount = Number(body.baseRatingCount) || 0;
  payload.ratingAvg = payload.baseRatingAvg;
  payload.ratingCount = payload.baseRatingCount;

  const product = await Product.create(payload);
  return ok(res, 'Product created', productView(product), 201);
}

/** PUT /api/admin/products/:id */
export async function updateProduct(req, res) {
  const product = await Product.findById(req.params.id);
  if (!product) throw notFound('Headphone not found');

  const payload = productPayload(req.body || {}, product);
  if (payload.title !== product.title) {
    payload.slug = await uniqueSlug(payload.title, payload.sku, product._id);
  }

  Object.assign(product, payload);
  await product.save();

  return ok(res, 'Product updated', productView(product));
}

/** DELETE /api/admin/products/:id */
export async function deleteProduct(req, res) {
  const product = await Product.findById(req.params.id);
  if (!product) throw notFound('Headphone not found');
  await Promise.all([
    Cart.updateMany({}, { $pull: { items: { product: product._id } } }),
    User.updateMany({}, { $pull: { wishlist: product._id } }),
    Review.deleteMany({ product: product._id }),
  ]);
  await product.deleteOne();
  return ok(res, 'Product deleted', { id: String(product._id) });
}

/** PATCH /api/admin/products/:id/toggle */
export async function toggleProduct(req, res) {
  const product = await Product.findById(req.params.id);
  if (!product) throw notFound('Headphone not found');
  const body = req.body || {};
  product.isActive = body.isActive !== undefined ? Boolean(body.isActive) : !product.isActive;
  await product.save();
  return ok(res, `Product ${product.isActive ? 'activated' : 'deactivated'}`, productView(product));
}

/** GET /api/admin/orders */
export async function listOrders(req, res) {
  const filter = {};
  const status = String(req.query.status || '').trim();
  if (status && status.toLowerCase() !== 'all') {
    filter.status = status === 'shipped' ? 'Shipped' : status;
  }
  const search = String(req.query.search || req.query.q || '').trim();
  if (search) {
    const rx = new RegExp(search.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
    filter.$or = [{ orderNumber: rx }, { customerName: rx }, { email: rx }, { 'items.title': rx }];
  }

  const pageSize = Math.min(100, Math.max(1, Number(req.query.limit || req.query.pageSize) || 100));
  const page = Math.max(1, Number(req.query.page) || 1);
  const [total, orders] = await Promise.all([
    Order.countDocuments(filter),
    Order.find(filter).sort({ createdAt: -1 }).skip((page - 1) * pageSize).limit(pageSize),
  ]);

  return ok(res, 'Orders loaded', {
    orders: orders.map(orderView),
    total,
    page,
    pages: Math.max(1, Math.ceil(total / pageSize)),
    pageSize,
  });
}

/** PUT /api/admin/orders/:id/status */
export async function updateOrderStatus(req, res) {
  const body = req.body || {};
  const status = String(body.status || '').trim();
  if (!ORDER_STATUSES.includes(status)) {
    throw new ApiError(400, `Status must be one of: ${ORDER_STATUSES.join(', ')}`);
  }

  const order = await Order.findById(req.params.id);
  if (!order) throw notFound('Order not found');
  if (order.status === status) return ok(res, 'Status unchanged', orderView(order));

  if (order.status === 'Cancelled') {
    throw new ApiError(400, 'Cancelled orders cannot be reopened');
  }
  if (order.status === 'Delivered') {
    throw new ApiError(400, 'Delivered orders cannot change status');
  }

  const previousStatus = order.status;
  const setPatch = { status };
  if (status === 'Cancelled' && order.paymentStatus === 'paid') {
    setPatch.paymentStatus = 'refunded';
  }
  if (status === 'Delivered') {
    setPatch.deliveredAt = new Date();
    if (order.paymentMethod === 'cod') setPatch.paymentStatus = 'paid';
  }
  const note =
    typeof body.note === 'string' && body.note.trim()
      ? body.note.trim().slice(0, 300)
      : `Status changed to ${status}`;

  // Atomically update status first so concurrent transitions cannot double-restore stock.
  const updated = await Order.findOneAndUpdate(
    { _id: order._id, status: previousStatus },
    {
      $set: setPatch,
      $push: {
        statusHistory: {
          status,
          note,
          updatedAt: new Date(),
          updatedBy: req.user._id,
        },
      },
    },
    { returnDocument: 'after' },
  );

  if (!updated) {
    throw new ApiError(409, 'Order status changed concurrently. Refresh and try again.');
  }

  if (status === 'Cancelled') {
    await Promise.all(
      updated.items.map((item) =>
        Product.updateOne({ _id: item.product }, { $inc: { stock: item.quantity } }),
      ),
    );
  }

  // Notify only on a real change, and always use the order's owning customer
  // (req.user is the admin who made the change).
  runInBackground(
    User.findById(updated.user)
      .select('name email')
      .lean()
      .then((customer) =>
        notifyOrderStatus({
          event: 'order_status_updated',
          order: updated,
          customer: customer || { name: updated.customerName, email: updated.email },
          previousStatus,
        }),
      ),
    'n8n',
  );

  return ok(res, `Order marked ${status}`, orderView(updated));
}

const escapeRegex = (value) => String(value).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

const USER_SENSITIVE_FIELDS = [
  'password',
  'passwordHash',
  'resetTokenHash',
  'resetTokenExpiresAt',
  'resetLastSentAt',
  'resetOtpHash',
  'resetOtpExpiresAt',
  'resetOtpAttempts',
  'resetOtpLastSentAt',
  '__v',
];

const USER_LIST_EXCLUDE = {
  ...Object.fromEntries([...USER_SENSITIVE_FIELDS, 'addresses', 'wishlist', 'loginHistory'].map((field) => [field, 0])),
};

const USER_DETAIL_SELECT = [...USER_SENSITIVE_FIELDS, 'addresses', 'wishlist']
  .map((field) => `-${field}`)
  .join(' ');

async function reviewerMapFor(ids) {
  const clean = [...new Set(ids.filter(Boolean).map(String))].filter((id) =>
    mongoose.Types.ObjectId.isValid(id),
  );
  if (!clean.length) return new Map();
  const docs = await User.find({ _id: { $in: clean } })
    .select('name email')
    .lean();
  return new Map(
    docs.map((doc) => [
      String(doc._id),
      { _id: String(doc._id), name: doc.name || '', email: doc.email || '' },
    ]),
  );
}

async function userSummary() {
  const since24h = new Date(Date.now() - 24 * 60 * 60 * 1000);
  const since7d = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000);
  const rows = await User.aggregate([
    {
      $group: {
        _id: null,
        totalUsers: { $sum: 1 },
        customerCount: { $sum: { $cond: [{ $ne: ['$role', 'admin'] }, 1, 0] } },
        adminCount: { $sum: { $cond: [{ $eq: ['$role', 'admin'] }, 1, 0] } },
        pendingCount: { $sum: { $cond: [{ $eq: ['$approvalStatus', 'pending'] }, 1, 0] } },
        approvedCount: { $sum: { $cond: [{ $eq: ['$approvalStatus', 'approved'] }, 1, 0] } },
        deniedCount: { $sum: { $cond: [{ $eq: ['$approvalStatus', 'denied'] }, 1, 0] } },
        signedInLast24h: {
          $sum: { $cond: [{ $gte: [{ $ifNull: ['$lastLoginAt', null] }, since24h] }, 1, 0] },
        },
        newLast7Days: {
          $sum: {
            $cond: [
              { $gte: [{ $ifNull: ['$createdAt', { $toDate: '$_id' }] }, since7d] },
              1,
              0,
            ],
          },
        },
        neverSignedInCount: {
          $sum: { $cond: [{ $eq: [{ $ifNull: ['$lastLoginAt', null] }, null] }, 1, 0] },
        },
      },
    },
  ]);
  const row = rows[0] || {};
  return {
    totalUsers: row.totalUsers || 0,
    customerCount: row.customerCount || 0,
    adminCount: row.adminCount || 0,
    pendingCount: row.pendingCount || 0,
    approvedCount: row.approvedCount || 0,
    deniedCount: row.deniedCount || 0,
    signedInLast24h: row.signedInLast24h || 0,
    newLast7Days: row.newLast7Days || 0,
    neverSignedInCount: row.neverSignedInCount || 0,
  };
}

async function safeAccountView(doc) {
  let reviewedBy = null;
  if (doc.reviewedBy) {
    if (typeof doc.reviewedBy === 'object' && doc.reviewedBy._id) {
      reviewedBy = {
        _id: String(doc.reviewedBy._id),
        name: doc.reviewedBy.name || '',
        email: doc.reviewedBy.email || '',
      };
    } else {
      const reviewers = await reviewerMapFor([doc.reviewedBy]);
      reviewedBy = reviewers.get(String(doc.reviewedBy)) || {
        _id: String(doc.reviewedBy),
        name: '',
        email: '',
      };
    }
  }
  return {
    _id: String(doc._id),
    id: String(doc._id),
    name: doc.name,
    email: doc.email,
    phone: doc.phone || doc.mobile || '',
    mobile: doc.phone || doc.mobile || '',
    role: doc.role,
    approvalStatus: doc.approvalStatus ?? null,
    approvalRequestedAt: doc.approvalRequestedAt || null,
    reviewedBy,
    reviewedAt: doc.reviewedAt || null,
    denialReason: doc.denialReason || '',
    isActive: doc.isActive !== false,
    createdAt: userCreatedAt(doc),
    updatedAt: doc.updatedAt || null,
    lastLoginAt: doc.lastLoginAt || null,
    loginCount: Number(doc.loginCount) || 0,
    lastLoginPortal: doc.lastLoginPortal || null,
  };
}

function queueAccountEmail(send) {
  try {
    if (!isEmailConfigured()) return;
    runInBackground(send(), 'email');
  } catch (error) {
    console.error('[email] account notification failed:', error.message);
  }
}

function userCreatedAt(doc) {
  if (doc.createdAt) return doc.createdAt;
  if (doc.createdAtSafe) return doc.createdAtSafe;
  if (doc._id && typeof doc._id.getTimestamp === 'function') return doc._id.getTimestamp();
  return null;
}

/** GET /api/admin/users — all accounts (customers + admins). */
export async function listUsers(req, res) {
  const search = String(req.query.search || req.query.q || '').trim();
  const roleParam = String(req.query.role || 'all').trim().toLowerCase();
  const statusParam = String(req.query.status || 'all').trim().toLowerCase();
  const activityParam = String(req.query.activity || 'all').trim().toLowerCase();
  const sortParam = String(req.query.sort || 'pending_first').trim().toLowerCase();
  const page = Math.max(1, parseInt(req.query.page, 10) || 1);
  const limit = Math.min(100, Math.max(1, parseInt(req.query.limit, 10) || 50));

  const activity = ['signed_in', 'never_signed_in'].includes(activityParam) ? activityParam : 'all';
  const status = ['pending', 'approved', 'denied'].includes(statusParam) ? statusParam : 'all';
  const sort = ['pending_first', 'recent_activity', 'newest', 'most_logins', 'name'].includes(sortParam)
    ? sortParam
    : 'pending_first';
  const role =
    roleParam === 'admin' || roleParam === 'customer' ? roleParam : 'all';

  const filter = {};
  if (role !== 'all') filter.role = role;
  if (status !== 'all') filter.approvalStatus = status;
  if (activity === 'signed_in') filter.lastLoginAt = { $ne: null };
  if (activity === 'never_signed_in') filter.lastLoginAt = null;
  if (search) {
    const rx = new RegExp(escapeRegex(search), 'i');
    const digits = search.replace(/[\s()-]+/g, '');
    const phoneOr = [{ phone: rx }, { mobile: rx }];
    if (digits && digits !== search) {
      const phoneRx = new RegExp(escapeRegex(digits), 'i');
      phoneOr.push({ phone: phoneRx }, { mobile: phoneRx });
    }
    filter.$or = [{ name: rx }, { email: rx }, ...phoneOr];
  }

  const sortStage = {
    pending_first: { pendingRank: 1, approvalRequestedAtSafe: -1, createdAtSafe: -1, _id: -1 },
    recent_activity: { lastLoginAtSafe: -1, createdAtSafe: -1, _id: -1 },
    newest: { createdAtSafe: -1, _id: -1 },
    most_logins: { loginCountSafe: -1, lastLoginAtSafe: -1, _id: -1 },
    name: { nameLower: 1, _id: 1 },
  }[sort];

  const userPipeline = [
    { $match: filter },
    {
      $addFields: {
        createdAtSafe: { $ifNull: ['$createdAt', { $toDate: '$_id' }] },
        approvalRequestedAtSafe: { $ifNull: ['$approvalRequestedAt', { $ifNull: ['$createdAt', { $toDate: '$_id' }] }] },
        lastLoginAtSafe: { $ifNull: ['$lastLoginAt', null] },
        loginCountSafe: { $ifNull: ['$loginCount', 0] },
        nameLower: { $toLower: { $ifNull: ['$name', ''] } },
        pendingRank: { $cond: [{ $eq: ['$approvalStatus', 'pending'] }, 0, 1] },
      },
    },
    { $sort: sortStage },
    { $skip: (page - 1) * limit },
    { $limit: limit },
    { $project: USER_LIST_EXCLUDE },
  ];

  const [docs, total, summary] = await Promise.all([
    User.aggregate(userPipeline),
    User.countDocuments(filter),
    userSummary(),
  ]);

  const reviewers = await reviewerMapFor(docs.map((doc) => doc.reviewedBy));
  const users = docs.map((doc) => ({
    _id: String(doc._id),
    id: String(doc._id),
    name: doc.name,
    email: doc.email,
    phone: doc.phone || doc.mobile || '',
    mobile: doc.phone || doc.mobile || '',
    role: doc.role,
    approvalStatus: doc.approvalStatus ?? null,
    approvalRequestedAt: doc.approvalRequestedAt || null,
    reviewedBy: doc.reviewedBy ? reviewers.get(String(doc.reviewedBy)) || null : null,
    reviewedAt: doc.reviewedAt || null,
    denialReason: doc.denialReason || '',
    isActive: doc.isActive !== false,
    createdAt: userCreatedAt(doc),
    lastLoginAt: doc.lastLoginAt || null,
    loginCount: Number(doc.loginCountSafe) || 0,
    lastLoginPortal: doc.lastLoginPortal || null,
    orderCount: 0,
    totalSpent: 0,
  }));

  if (users.length) {
    const userObjectIds = docs.map((doc) => doc._id);
    const orderStats = await Order.aggregate([
      {
        $match: {
          status: { $ne: 'Cancelled' },
          user: { $in: userObjectIds },
        },
      },
      {
        $group: {
          _id: '$user',
          orderCount: { $sum: 1 },
          totalSpent: { $sum: '$total' },
        },
      },
    ]);
    const statsByUser = new Map(orderStats.map((row) => [String(row._id), row]));
    users.forEach((user) => {
      const stats = statsByUser.get(user._id);
      if (stats) {
        user.orderCount = stats.orderCount || 0;
        user.totalSpent = stats.totalSpent || 0;
      }
    });
  }

  return ok(res, 'Users loaded', {
    users,
    total,
    page,
    pages: Math.max(1, Math.ceil(total / limit)),
    limit,
    summary,
  });
}

/** GET /api/admin/users/:id — works for both customers and admins. */
export async function getUser(req, res) {
  const { id } = req.params;
  if (!mongoose.Types.ObjectId.isValid(id)) throw new ApiError(400, 'Invalid user id');

  const doc = await User.findById(id).select(USER_DETAIL_SELECT).lean();
  if (!doc) throw notFound('User not found.');

  const orderDocs = await Order.find({ user: doc._id })
    .sort({ createdAt: -1, _id: -1 })
    .select('orderNumber createdAt total status items')
    .lean();

  const orders = orderDocs.map((order) => ({
    _id: String(order._id),
    orderNumber: order.orderNumber,
    createdAt: order.createdAt || (typeof order._id.getTimestamp === 'function' ? order._id.getTimestamp() : null),
    total: Number(order.total) || 0,
    status: order.status,
    itemCount: Array.isArray(order.items) ? order.items.length : 0,
  }));

  const billableOrders = orders.filter((order) => order.status !== 'Cancelled');
  const orderCount = billableOrders.length;
  const totalSpent = billableOrders.reduce((sum, order) => sum + order.total, 0);

  const loginHistory = (Array.isArray(doc.loginHistory) ? doc.loginHistory : [])
    .filter((entry) => entry && entry.at)
    .map((entry) => ({
      at: entry.at,
      portal: entry.portal,
      ip: entry.ip || '',
      userAgent: entry.userAgent || '',
    }))
    .sort((a, b) => new Date(b.at).getTime() - new Date(a.at).getTime())
    .slice(0, 20);

  const account = await safeAccountView(doc);
  const user = {
    ...account,
    loginHistory,
    orderCount,
    totalSpent,
  };

  return ok(res, 'User loaded', { user, loginHistory, orders, orderCount, totalSpent });
}

async function findTargetUser(req, res, label = 'User') {
  const { id } = req.params;
  if (!mongoose.Types.ObjectId.isValid(id)) throw new ApiError(400, 'Invalid user id');
  const target = await User.findById(id).select('_id role approvalStatus').lean();
  if (!target) throw notFound(`${label} not found.`);
  return target;
}

/** PATCH /api/admin/users/:id/approve — works for both customers and admins. */
export async function approveUser(req, res) {
  const target = await findTargetUser(req, res);

  if (target.approvalStatus === 'approved') {
    const existing = await User.findById(target._id).select(USER_DETAIL_SELECT).lean();
    const [account, summary] = await Promise.all([safeAccountView(existing), userSummary()]);
    return ok(res, 'Account is already approved', { user: account, summary });
  }

  const updated = await User.findByIdAndUpdate(
    target._id,
    {
      $set: {
        approvalStatus: 'approved',
        isActive: true,
        reviewedBy: req.user._id,
        reviewedAt: new Date(),
        denialReason: '',
      },
    },
    { returnDocument: 'after', runValidators: true },
  )
    .select(USER_DETAIL_SELECT)
    .lean();
  if (!updated) throw notFound('User not found.');

  queueAccountEmail(() =>
    sendAccountApprovedEmail({ to: updated.email, name: updated.name, role: updated.role }),
  );
  const [account, summary] = await Promise.all([safeAccountView(updated), userSummary()]);
  return ok(res, 'Account approved', { user: account, summary });
}

/** PATCH /api/admin/users/:id/deny — works for both customers and admins. */
export async function denyUser(req, res) {
  const reasonRaw = req.body?.reason;
  const reason = reasonRaw === undefined || reasonRaw === null ? '' : String(reasonRaw).trim();
  if (reason.length > 300) throw new ApiError(400, 'Denial reason must be 300 characters or fewer');

  const target = await findTargetUser(req, res);

  if (String(target._id) === String(req.user._id)) {
    throw new ApiError(400, 'You cannot deny your own account.');
  }
  if (target.role === 'admin' && target.approvalStatus === 'approved') {
    const otherApprovedAdmins = await User.countDocuments({
      role: 'admin',
      approvalStatus: 'approved',
      _id: { $ne: target._id },
    });
    if (otherApprovedAdmins === 0) {
      throw new ApiError(400, 'Cannot deny the last approved admin account.');
    }
  }

  const updated = await User.findByIdAndUpdate(
    target._id,
    {
      $set: {
        approvalStatus: 'denied',
        reviewedBy: req.user._id,
        reviewedAt: new Date(),
        denialReason: reason,
      },
    },
    { returnDocument: 'after', runValidators: true },
  )
    .select(USER_DETAIL_SELECT)
    .lean();
  if (!updated) throw notFound('User not found.');

  queueAccountEmail(() =>
    sendAccountDeniedEmail({
      to: updated.email,
      name: updated.name,
      reason: updated.denialReason,
      role: updated.role,
    }),
  );
  const [account, summary] = await Promise.all([safeAccountView(updated), userSummary()]);
  return ok(res, 'Account denied', { user: account, summary });
}

/** DELETE /api/admin/users/:id — works for both customers and admins. */
export async function deleteUser(req, res) {
  const target = await findTargetUser(req, res);

  if (String(target._id) === String(req.user._id)) {
    throw new ApiError(400, 'You cannot delete your own account while signed in.');
  }
  if (target.role === 'admin' && target.approvalStatus === 'approved') {
    const otherApprovedAdmins = await User.countDocuments({
      role: 'admin',
      approvalStatus: 'approved',
      _id: { $ne: target._id },
    });
    if (otherApprovedAdmins === 0) {
      throw new ApiError(400, 'Cannot delete the last approved admin account.');
    }
  }

  await Promise.all([
    User.findByIdAndDelete(target._id),
    Cart.deleteOne({ user: target._id }),
  ]);
  // Historical orders, reviews and products are intentionally left intact.
  const summary = await userSummary();
  return ok(res, 'Account deleted successfully.', {
    message: 'Account deleted successfully.',
    deletedId: String(target._id),
    summary,
  });
}

/** PATCH /api/admin/users/:id/role — switch an approved account between customer and admin. */
export async function changeUserRole(req, res) {
  const { id } = req.params;
  if (!mongoose.Types.ObjectId.isValid(id)) throw new ApiError(400, 'Invalid user id');

  const rawRole = typeof req.body?.role === 'string' ? req.body.role.trim().toLowerCase() : '';
  let normalizedRole = '';
  if (rawRole === 'admin') normalizedRole = 'admin';
  else if (rawRole === 'customer' || rawRole === 'user') normalizedRole = 'customer';
  if (!normalizedRole) {
    throw new ApiError(400, 'Role must be either "admin" or "customer".');
  }

  const target = await User.findById(id).select(USER_DETAIL_SELECT).lean();
  if (!target) throw notFound('User not found.');

  if (target.approvalStatus !== 'approved') {
    throw new ApiError(400, 'Approve this account first before changing its role.');
  }

  if (target.role === normalizedRole) {
    const [account, summary] = await Promise.all([safeAccountView(target), userSummary()]);
    const message =
      normalizedRole === 'admin' ? 'Account already has Admin access.' : 'Account already has Customer access.';
    return ok(res, message, { message, user: account, summary });
  }

  if (String(target._id) === String(req.user._id)) {
    throw new ApiError(400, 'You cannot change your own role while signed in.');
  }

  if (target.role === 'admin' && normalizedRole !== 'admin') {
    const otherApprovedAdmins = await User.countDocuments({
      role: 'admin',
      approvalStatus: 'approved',
      _id: { $ne: target._id },
    });
    if (otherApprovedAdmins === 0) {
      throw new ApiError(400, 'Cannot change the last approved admin to a user account.');
    }
  }

  const updated = await User.findByIdAndUpdate(
    target._id,
    {
      $set: {
        role: normalizedRole,
        reviewedBy: req.user._id,
        reviewedAt: new Date(),
      },
    },
    { returnDocument: 'after', runValidators: true },
  )
    .select(USER_DETAIL_SELECT)
    .populate('reviewedBy', 'name email')
    .lean();
  if (!updated) throw notFound('User not found.');

  const message = normalizedRole === 'admin' ? 'Role updated to Admin' : 'Role updated to Customer';
  queueAccountEmail(() =>
    sendAccountRoleUpdatedEmail({ to: updated.email, name: updated.name, role: normalizedRole }),
  );
  const [account, summary] = await Promise.all([safeAccountView(updated), userSummary()]);
  return ok(res, message, { message, user: account, summary });
}

export async function reindexRag(req, res) {
  const summary = await ingestRag();
  return ok(res, 'RAG index refreshed', {
    collection: summary.collection,
    indexName: summary.indexName,
    dimensions: summary.dimensions,
    chunks: summary.chunks,
    documents: summary.documents,
    indexStatus: summary.indexStatus,
    manualDefinition: summary.manualDefinition || null,
    indexMessage: summary.indexMessage || null,
  });
}

export default {
  dashboard,
  listProducts,
  createProduct,
  updateProduct,
  deleteProduct,
  toggleProduct,
  listOrders,
  updateOrderStatus,
  listUsers,
  getUser,
  approveUser,
  denyUser,
  deleteUser,
  changeUserRole,
  reindexRag,
};
