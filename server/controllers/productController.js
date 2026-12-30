import Product from '../models/Product.js';
import Review from '../models/Review.js';
import { productView, reviewView } from '../utils/serialize.js';
import { notFound } from '../utils/ApiError.js';

const ok = (res, message, data) => res.json({ success: true, message, data });

const OBJECT_ID = /^[0-9a-fA-F]{24}$/;

function listParam(value) {
  if (value === undefined || value === null || value === '') return [];
  const raw = Array.isArray(value) ? value : String(value).split(',');
  return raw.map((item) => String(item).trim()).filter(Boolean);
}

function escapeRegex(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

export function buildProductQuery(params = {}, { isAdmin = false } = {}) {
  const filter = {};
  const includeInactive = isAdmin && String(params.includeInactive) === 'true';
  if (!includeInactive) filter.isActive = true;

  const categories = listParam(params.category);
  if (categories.length) filter.category = { $in: categories };

  const connectivities = listParam(params.connectivity);
  if (connectivities.length) filter.connectivity = { $in: connectivities };

  const types = listParam(params.type);
  if (types.length) filter.type = { $in: types };

  const brands = listParam(params.brand);
  if (brands.length) filter.brand = { $in: brands };

  const connectors = listParam(params.connector);
  if (connectors.length) filter.connector = { $in: connectors };

  const features = [...listParam(params.features), ...listParam(params.feature)];
  if (features.length) filter.features = { $all: features };

  const signatures = listParam(params.soundSignature || params.signature).filter((s) => s !== 'all');
  if (signatures.length === 1) filter.soundSignature = signatures[0];
  else if (signatures.length > 1) filter.soundSignature = { $in: signatures };

  const hasMin = params.minPrice !== undefined && String(params.minPrice).trim() !== '';
  const hasMax = params.maxPrice !== undefined && String(params.maxPrice).trim() !== '';
  const minPrice = hasMin ? Number(params.minPrice) : NaN;
  const maxPrice = hasMax ? Number(params.maxPrice) : NaN;
  if (Number.isFinite(minPrice) || Number.isFinite(maxPrice)) {
    filter.price = {};
    if (Number.isFinite(minPrice)) filter.price.$gte = Math.max(0, minPrice);
    if (Number.isFinite(maxPrice)) filter.price.$lte = Math.max(0, maxPrice);
  }

  const minRating = Number(params.minRating || params.rating);
  if (Number.isFinite(minRating) && minRating > 0) filter.ratingAvg = { $gte: minRating };

  if (String(params.deals) === 'true') filter.$expr = { $lt: ['$price', '$mrp'] };

  const q = String(params.q || '').trim();
  if (q) {
    const rx = new RegExp(escapeRegex(q), 'i');
    filter.$or = [
      { title: rx },
      { name: rx },
      { brand: rx },
      { sku: rx },
      { category: rx },
      { type: rx },
      { connectivity: rx },
      { connector: rx },
      { description: rx },
      { features: rx },
    ];
  }

  return filter;
}

export function buildProductSort(sort) {
  switch (sort) {
    case 'price-asc':
      return { price: 1 };
    case 'price-desc':
      return { price: -1 };
    case 'rating':
      return { ratingAvg: -1, ratingCount: -1 };
    case 'newest':
      return { createdAt: -1 };
    default:
      return { ratingAvg: -1, ratingCount: -1, createdAt: -1 };
  }
}

/** GET /api/products */
export async function listProducts(req, res) {
  const isAdmin = req.user?.role === 'admin';
  const filter = buildProductQuery(req.query, { isAdmin });
  const pageSize = Math.min(60, Math.max(1, Number(req.query.limit || req.query.pageSize) || 12));
  const page = Math.max(1, Number(req.query.page) || 1);

  const total = await Product.countDocuments(filter);
  const pages = Math.max(1, Math.ceil(total / pageSize));
  const safePage = Math.min(page, pages);
  const docs = await Product.find(filter)
    .sort(buildProductSort(req.query.sort))
    .skip((safePage - 1) * pageSize)
    .limit(pageSize);

  return ok(res, 'Products loaded', {
    items: docs.map(productView),
    total,
    page: safePage,
    pages,
    pageSize,
  });
}

/** GET /api/products/home — every storefront row in one call. */
export async function homeProducts(req, res) {
  const [trending, bestSellers, deals, total] = await Promise.all([
    Product.find({ isActive: true, $expr: { $lt: ['$price', '$mrp'] } })
      .sort({ ratingAvg: -1, ratingCount: -1 })
      .limit(4),
    Product.find({ isActive: true }).sort({ ratingCount: -1 }).limit(4),
    Product.find({ isActive: true, $expr: { $lt: ['$price', '$mrp'] } }).limit(3),
    Product.countDocuments({ isActive: true }),
  ]);

  return ok(res, 'Home rows loaded', {
    trending: trending.map(productView),
    bestSellers: bestSellers.map(productView),
    deals: deals.map(productView),
    total,
  });
}

/** GET /api/products/search/suggestions?q= */
export async function searchSuggestions(req, res) {
  const q = String(req.query.q || '').trim();
  if (!q) return ok(res, 'No query', []);
  const rx = new RegExp(escapeRegex(q), 'i');
  const docs = await Product.find({
    isActive: true,
    $or: [{ name: rx }, { title: rx }, { brand: rx }, { sku: rx }, { category: rx }],
  })
    .sort({ ratingCount: -1 })
    .limit(Math.min(10, Math.max(1, Number(req.query.limit) || 6)));

  return ok(res, 'Suggestions loaded', docs.map(productView));
}

/** Resolve a document by Mongo id, slug or SKU so old links keep working. */
async function findProduct(idOrSlug) {
  const value = String(idOrSlug || '').trim();
  if (!value) throw notFound('Headphone not found');
  if (OBJECT_ID.test(value)) {
    const byId = await Product.findById(value);
    if (byId) return byId;
  }
  const bySlug = await Product.findOne({ slug: value.toLowerCase() });
  if (bySlug) return bySlug;
  const bySku = await Product.findOne({ sku: value.toUpperCase() });
  if (bySku) return bySku;
  throw notFound('Headphone not found');
}

/** GET /api/products/:id */
export async function getProduct(req, res) {
  const product = await findProduct(req.params.id);
  if (product.isActive === false && req.user?.role !== 'admin') {
    throw notFound('Headphone not found');
  }
  return ok(res, 'Product loaded', productView(product));
}

/** GET /api/products/:id/related */
export async function relatedProducts(req, res) {
  const product = await findProduct(req.params.id);
  if (product.isActive === false && req.user?.role !== 'admin') {
    throw notFound('Headphone not found');
  }
  const docs = await Product.find({
    _id: { $ne: product._id },
    isActive: true,
    $or: [
      { category: product.category },
      { brand: product.brand },
      { soundSignature: product.soundSignature },
    ],
  })
    .sort({ ratingAvg: -1 })
    .limit(4);
  return ok(res, 'Related products loaded', docs.map(productView));
}

/** GET /api/products/:id/reviews */
export async function listReviews(req, res) {
  const product = await findProduct(req.params.id);
  if (product.isActive === false && req.user?.role !== 'admin') {
    throw notFound('Headphone not found');
  }
  const reviews = await Review.find({ product: product._id }).sort({ createdAt: -1 }).limit(50);
  return ok(res, 'Reviews loaded', reviews.map(reviewView));
}

export default {
  listProducts,
  homeProducts,
  searchSuggestions,
  getProduct,
  relatedProducts,
  listReviews,
};
