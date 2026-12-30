/**
 * SonicBay data access layer.
 *
 * Every read/write goes through this module.
 * - VITE_USE_MOCK_DATA=false  -> calls the Express/MongoDB API at VITE_API_URL
 *   with `Authorization: Bearer <token>` taken from the saved session.
 * - VITE_USE_MOCK_DATA=true   -> bundled mock data plus localStorage.
 *
 * The API already returns the view-model shapes this UI expects (`id`,
 * `rating`, `reviewsCount`, `placedAt`, `payment`, ...), so pages stay the same.
 */
import {
  PRODUCTS,
  ORDERS,
  REVIEWS,
  DEMO_ACCOUNTS,
  DEMO_ADDRESSES,
  COUPONS,
} from '../data/mockData';

const env = import.meta.env || {};
export const API_URL = env.VITE_API_URL || 'http://localhost:5000/api';
export const USE_MOCK = (env.VITE_USE_MOCK_DATA ?? 'true') !== 'false';

/* _inr_v2 suffix: avoids loading old-currency carts, orders and catalog prices. */
const KEYS = {
  products: 'sb_products_inr_v2',
  orders: 'sb_orders_inr_v2',
  reviews: 'sb_reviews_inr_v2',
  users: 'sb_users_inr_v2',
  addresses: 'sb_addresses_inr_v2',
};

/* Customer and Admin sessions use separate storage keys and never fall back to each other. */
const SESSION_KEYS = {
  customer: {
    token: 'sonicbay_customer_token',
    user: 'sonicbay_customer_user',
  },
  admin: {
    token: 'sonicbay_admin_token',
    user: 'sonicbay_admin_user',
  },
};
const LEGACY_SESSION_KEY = 'sb_session_inr_v2';

const delay = (ms = 180) => new Promise((resolve) => setTimeout(resolve, ms));

function read(key, fallback) {
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw);
  } catch {
    return fallback;
  }
}

function write(key, value) {
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
  } catch {
    /* storage full or unavailable — keep the in-memory value */
  }
  return value;
}

function sessionStorages() {
  try {
    return [window.localStorage, window.sessionStorage];
  } catch {
    return [];
  }
}

function readSessionFromStorage(scope) {
  const keys = SESSION_KEYS[scope];
  if (!keys) return null;
  const storages = sessionStorages();
  for (const storage of storages) {
    try {
      const token = storage.getItem(keys.token);
      const rawUser = storage.getItem(keys.user);
      if (!token || !rawUser) continue;
      const user = JSON.parse(rawUser);
      if (!user || typeof user !== 'object') continue;
      if (scope === 'admin' && user.role !== 'admin') continue;
      return { ...user, token };
    } catch {
      /* ignore unreadable entries and try the next storage */
    }
  }
  return null;
}

function removeScopedSession(scope) {
  const keys = SESSION_KEYS[scope];
  if (!keys) return;
  for (const storage of sessionStorages()) {
    try {
      storage.removeItem(keys.token);
      storage.removeItem(keys.user);
    } catch {
      /* storage unavailable */
    }
  }
}

function migrateLegacySession() {
  if (typeof window === 'undefined') return;
  try {
    const raw = window.localStorage.getItem(LEGACY_SESSION_KEY);
    if (!raw) return;
    const session = JSON.parse(raw);
    if (session && session.token) {
      const scope = session.role === 'admin' ? 'admin' : 'customer';
      if (!readSessionFromStorage(scope)) saveSession(session, scope, true);
    }
    window.localStorage.removeItem(LEGACY_SESSION_KEY);
  } catch {
    try {
      window.localStorage.removeItem(LEGACY_SESSION_KEY);
    } catch {
      /* ignore */
    }
  }
}

/* ------------------------------------------------------------------ */
/* Mock seeds                                                          */
/* ------------------------------------------------------------------ */

function seedProducts() {
  const stored = read(KEYS.products, null);
  if (Array.isArray(stored) && stored.length) return stored;
  return write(KEYS.products, PRODUCTS.map((p) => ({ ...p })));
}

function seedOrders() {
  const stored = read(KEYS.orders, null);
  if (Array.isArray(stored)) return stored;
  return write(KEYS.orders, ORDERS.map((o) => ({ ...o })));
}

function seedReviews() {
  const stored = read(KEYS.reviews, null);
  if (Array.isArray(stored)) return stored;
  return write(KEYS.reviews, REVIEWS.map((r) => ({ ...r })));
}

function seedUsers() {
  const stored = read(KEYS.users, []);
  const users = Array.isArray(stored) ? stored : [];
  const seeded = DEMO_ACCOUNTS.map((account, index) => ({
    id: account.role === 'admin' ? 'user-admin' : 'user-demo',
    name: account.name,
    email: account.email.toLowerCase(),
    password: account.password,
    role: account.role,
    index,
  }));
  seeded.forEach((user) => {
    if (!users.some((u) => u.email === user.email)) {
      users.push({ ...user, approvalStatus: 'approved' });
    }
  });
  return write(KEYS.users, users);
}

function seedAddresses() {
  const stored = read(KEYS.addresses, null);
  if (stored) return stored;
  return write(KEYS.addresses, DEMO_ADDRESSES);
}

/* ------------------------------------------------------------------ */
/* Real API helper                                                     */
/* ------------------------------------------------------------------ */

export function getToken(scope = 'customer') {
  return readSession(scope)?.token || '';
}

export function getUserId(scope = 'customer') {
  const session = readSession(scope);
  return session?.id || session?._id || '';
}

/**
 * Calls the API and returns `body.data` (plus `body` for callers that need
 * pagination metadata alongside it).
 *
 * Admin endpoints (/admin/*) always use the Admin token. Every other endpoint
 * uses the Customer token and never falls back to the Admin token.
 */
async function request(path, options = {}) {
  const scope = options.scope || (String(path).startsWith('/admin') ? 'admin' : 'customer');
  const token = getToken(scope);
  const { scope: _scope, ...fetchOptions } = options;
  const res = await fetch(`${API_URL}${path}`, {
    ...fetchOptions,
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...(fetchOptions.headers || {}),
    },
  });

  if (res.status === 204) return null;

  let body = null;
  try {
    body = await res.json();
  } catch {
    body = null;
  }

  if (!res.ok) {
    const error = new Error(body?.message || `Request failed (${res.status})`);
    error.status = res.status;
    if (body?.code) error.code = body.code;
    const isAuthAttempt =
      String(path).startsWith('/auth/login') || String(path).startsWith('/auth/admin/login');
    const expiredSession = Boolean(token) && res.status === 401 && !isAuthAttempt;
    const revokedDeleted = res.status === 401 && body?.message === 'Account no longer exists.';
    const revokedUnapproved = res.status === 403 && body?.message === 'Account access is not approved.';
    const revokedAdmin =
      scope === 'admin' &&
      res.status === 403 &&
      (body?.code === 'ADMIN_ACCESS_REVOKED' || body?.message === 'Administrator access required');
    if (expiredSession || revokedDeleted || revokedUnapproved || revokedAdmin) {
      // Clear only this portal's session; the other portal's token stays intact.
      clearSession(scope);
      if (typeof window !== 'undefined') {
        window.dispatchEvent(new CustomEvent('sb:session-expired', { detail: { scope } }));
        const loginPath = scope === 'admin' ? '/admin/login' : '/login';
        const notice = revokedAdmin
          ? 'Your admin access is no longer active.'
          : body?.message || 'Your session expired. Please sign in again.';
        if (!window.location.pathname.startsWith(loginPath)) {
          window.location.assign(`${loginPath}?notice=${encodeURIComponent(notice)}`);
        }
      }
    }
    throw error;
  }

  if (body && typeof body === 'object' && 'data' in body) return body.data;
  return body;
}

function queryString(params = {}) {
  const query = new URLSearchParams();
  Object.entries(params).forEach(([key, value]) => {
    if (value === undefined || value === '' || value === null || value === false) return;
    if (Array.isArray(value)) {
      if (value.length) query.set(key, value.join(','));
      return;
    }
    query.set(key, String(value));
  });
  return query.toString();
}

/* ------------------------------------------------------------------ */
/* Filtering (mock only)                                               */
/* ------------------------------------------------------------------ */

const asArray = (value) => {
  if (value === undefined || value === null || value === '') return [];
  const list = Array.isArray(value) ? value : String(value).split(',');
  return list.map((v) => String(v).trim()).filter(Boolean);
};

export function filterProducts(list, params = {}) {
  const {
    q,
    category,
    connectivity,
    type,
    brand,
    connector,
    feature,
    signature,
    minPrice,
    maxPrice,
    rating,
    deals,
    includeInactive,
  } = params;

  const categories = asArray(category);
  const connectivities = asArray(connectivity);
  const types = asArray(type);
  const brands = asArray(brand);
  const connectors = asArray(connector);
  const features = asArray(feature);

  const query = (q || '').trim().toLowerCase();

  return list.filter((p) => {
    if (!includeInactive && p.active === false) return false;
    if (categories.length && !categories.includes(p.category)) return false;
    if (connectivities.length && !connectivities.includes(p.connectivity)) return false;
    if (types.length && !types.includes(p.type)) return false;
    if (brands.length && !brands.includes(p.brand)) return false;
    if (connectors.length && !connectors.includes(p.connector)) return false;
    if (features.length && !features.every((f) => p.features.includes(f))) return false;
    if (signature && signature !== 'all' && p.signature !== signature) return false;
    if (minPrice !== undefined && minPrice !== '' && p.price < Number(minPrice)) return false;
    if (maxPrice !== undefined && maxPrice !== '' && p.price > Number(maxPrice)) return false;
    if (rating && p.rating < Number(rating)) return false;
    if (deals === 'true' && !(p.mrp > p.price)) return false;
    if (query) {
      const haystack = `${p.name} ${p.title} ${p.brand} ${p.sku} ${p.category} ${p.type} ${p.connectivity} ${p.connector} ${p.features.join(' ')}`.toLowerCase();
      if (!haystack.includes(query)) return false;
    }
    return true;
  });
}

function sortProducts(list, sort) {
  const items = [...list];
  switch (sort) {
    case 'price-asc':
      return items.sort((a, b) => a.price - b.price);
    case 'price-desc':
      return items.sort((a, b) => b.price - a.price);
    case 'rating':
      return items.sort((a, b) => b.rating - a.rating || b.reviewsCount - a.reviewsCount);
    case 'newest':
      return items.sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
    default:
      return items.sort(
        (a, b) => b.rating * Math.log(b.reviewsCount + 1) - a.rating * Math.log(a.reviewsCount + 1),
      );
  }
}

/* ------------------------------------------------------------------ */
/* Catalog                                                             */
/* ------------------------------------------------------------------ */

export async function fetchProducts(params = {}) {
  if (!USE_MOCK) {
    const { pageSize, ...rest } = params;
    const query = queryString({ ...rest, limit: pageSize || 9 });
    return request(`/products?${query}`);
  }

  await delay(220);
  const all = filterProducts(seedProducts(), params);
  const sorted = sortProducts(all, params.sort);
  const pageSize = Number(params.pageSize) || 9;
  const page = Math.max(1, Number(params.page) || 1);
  const pages = Math.max(1, Math.ceil(sorted.length / pageSize));
  const safePage = Math.min(page, pages);
  return {
    items: sorted.slice((safePage - 1) * pageSize, safePage * pageSize),
    total: sorted.length,
    page: safePage,
    pages,
    pageSize,
  };
}

export async function fetchHomeProducts() {
  if (!USE_MOCK) return request('/products/home');
  await delay(150);
  const all = seedProducts().filter((p) => p.active !== false);
  return {
    trending: sortProducts(all.filter((p) => p.mrp > p.price), 'rating').slice(0, 4),
    bestSellers: [...all].sort((a, b) => b.reviewsCount - a.reviewsCount).slice(0, 4),
    deals: all.filter((p) => p.mrp > p.price).slice(0, 3),
    total: all.length,
  };
}

export async function fetchProduct(id) {
  if (!USE_MOCK) return request(`/products/${encodeURIComponent(id)}`);
  await delay(140);
  const product = seedProducts().find((p) => p.id === id || p.sku === id);
  if (!product) throw new Error('Headphone not found');
  return product;
}

export async function fetchRelated(productId) {
  if (!USE_MOCK) return request(`/products/${encodeURIComponent(productId)}/related`);
  await delay(120);
  const products = seedProducts();
  const current = products.find((p) => p.id === productId);
  if (!current) return [];
  return products
    .filter((p) => p.id !== productId && p.active !== false)
    .sort((a, b) => {
      const scoreA = (a.signature === current.signature ? 2 : 0) + (a.brand === current.brand ? 1 : 0);
      const scoreB = (b.signature === current.signature ? 2 : 0) + (b.brand === current.brand ? 1 : 0);
      return scoreB - scoreA;
    })
    .slice(0, 4);
}

/** The whole active catalog, used by CatalogContext for filters and search. */
export async function fetchCatalog() {
  if (USE_MOCK) {
    await delay(150);
    return seedProducts();
  }
  const firstPage = await request('/products?limit=60&page=1');
  const items = [...(firstPage.items || [])];
  for (let page = 2; page <= (firstPage.pages || 1); page += 1) {
    // eslint-disable-next-line no-await-in-loop
    const next = await request(`/products?limit=60&page=${page}`);
    items.push(...(next.items || []));
  }
  return items;
}

/** Admin view: every SKU, including inactive ones. */
export async function fetchAllProducts(params = {}) {
  if (!USE_MOCK) {
    const query = queryString({ ...params, limit: 200, includeInactive: true });
    const data = await request(`/admin/products?${query}`);
    return data.items || data;
  }
  await delay(150);
  const all = sortProducts(filterProducts(seedProducts(), { includeInactive: true, ...params }), params.sort);
  return all;
}

export async function createProduct(payload) {
  if (!USE_MOCK) return request('/admin/products', { method: 'POST', body: JSON.stringify(payload) });
  await delay(220);
  const products = seedProducts();
  const id = `hp-${String(products.length + 1).padStart(3, '0')}-${Date.now().toString().slice(-3)}`;
  const product = {
    id,
    sku: payload.sku || `SB-NEW-${Date.now().toString().slice(-4)}`,
    name: payload.name || payload.title,
    title: payload.title,
    brand: payload.brand,
    price: Number(payload.price) || 0,
    mrp: Number(payload.mrp) || Number(payload.price) || 0,
    stock: Number(payload.stock) || 0,
    rating: 0,
    reviewsCount: 0,
    category: payload.category || 'Wireless ANC Over-Ear',
    type: payload.type || 'Over-Ear',
    connectivity: payload.connectivity || 'Wireless',
    connector: payload.connector || 'Bluetooth 5.3',
    features: payload.features || [],
    signature: payload.signature || 'bass',
    image: payload.image || '/images/headphone-1.png',
    images: payload.images || [payload.image || '/images/headphone-1.png'],
    colors: payload.colors || [{ name: 'Black', hex: '#1b192e' }],
    connections: payload.connections || [{ label: payload.connector || 'Standard', delta: 0 }],
    specs: payload.specs || { Driver: payload.driver || '40mm Dynamic' },
    description: payload.description || '',
    active: payload.active !== false,
    createdAt: new Date().toISOString().slice(0, 10),
  };
  write(KEYS.products, [product, ...products]);
  return product;
}

export async function updateProduct(id, payload) {
  if (!USE_MOCK) {
    return request(`/admin/products/${encodeURIComponent(id)}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    });
  }
  await delay(160);
  const products = seedProducts();
  const next = products.map((p) =>
    p.id === id
      ? {
          ...p,
          ...payload,
          specs: payload.specs ? { ...(p.specs || {}), ...payload.specs } : p.specs,
          price: payload.price !== undefined ? Number(payload.price) : p.price,
          mrp: payload.mrp !== undefined ? Number(payload.mrp) : p.mrp,
          stock: payload.stock !== undefined ? Number(payload.stock) : p.stock,
        }
      : p,
  );
  write(KEYS.products, next);
  return next.find((p) => p.id === id);
}

export async function toggleProduct(id, isActive) {
  if (!USE_MOCK) {
    return request(`/admin/products/${encodeURIComponent(id)}/toggle`, {
      method: 'PATCH',
      body: JSON.stringify(isActive !== undefined ? { isActive: Boolean(isActive) } : {}),
    });
  }
  return updateProduct(id, { active: isActive });
}

export async function deleteProduct(id) {
  if (!USE_MOCK) {
    return request(`/admin/products/${encodeURIComponent(id)}`, { method: 'DELETE' });
  }
  await delay(160);
  const next = seedProducts().filter((p) => p.id !== id);
  write(KEYS.products, next);
  return { id };
}

export async function resetProducts() {
  write(KEYS.products, PRODUCTS.map((p) => ({ ...p })));
  return PRODUCTS;
}

/* ------------------------------------------------------------------ */
/* Reviews                                                             */
/* ------------------------------------------------------------------ */

export async function fetchReviews(productId) {
  if (!USE_MOCK) return request(`/products/${encodeURIComponent(productId)}/reviews`);
  await delay(120);
  return seedReviews().filter((r) => r.productId === productId);
}

export async function createReview(payload) {
  if (!USE_MOCK) {
    return request(`/products/${encodeURIComponent(payload.productId)}/reviews`, {
      method: 'POST',
      body: JSON.stringify({
        rating: payload.rating,
        headline: payload.title,
        comment: payload.body,
        variantLabel: payload.variantLabel || '',
      }),
    });
  }
  await delay(180);
  const reviews = seedReviews();
  const review = {
    id: `rev-${Date.now()}`,
    productId: payload.productId,
    author: payload.author,
    rating: Number(payload.rating) || 5,
    title: payload.title,
    body: payload.body,
    date: new Date().toISOString().slice(0, 10),
    verified: Boolean(payload.verified),
  };
  write(KEYS.reviews, [review, ...reviews]);
  return review;
}

/* ------------------------------------------------------------------ */
/* Auth                                                               */
/* ------------------------------------------------------------------ */

function publicUser(user) {
  return {
    id: user.id,
    name: user.name,
    email: user.email,
    role: user.role,
    token: `mock.${user.id}.${Date.now()}`,
  };
}

export async function login({ email, password, remember = true }) {
  if (!USE_MOCK) {
    const data = await request('/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email, password }),
      scope: 'customer',
    });
    const session = {
      id: data.user.id,
      name: data.user.name,
      email: data.user.email,
      role: data.user.role,
      approvalStatus: data.user.approvalStatus ?? null,
      phone: data.user.phone || '',
      token: data.token,
    };
    return saveSession(session, 'customer', remember);
  }
  await delay(320);
  const users = seedUsers();
  const user = users.find((u) => u.email === String(email).trim().toLowerCase());
  if (!user || user.password !== password) {
    throw new Error('Invalid email or password');
  }
  const status = user.approvalStatus || 'approved';
  if (status !== 'approved') {
    const error = new Error(
      status === 'pending'
        ? 'Your account is awaiting approval from an admin.'
        : status === 'denied'
          ? `Your account access was denied.${user.denialReason ? ` Reason: ${user.denialReason}` : ''}`
          : 'This account is not approved for sign-in.',
    );
    error.code =
      status === 'pending'
        ? 'ACCOUNT_PENDING_APPROVAL'
        : status === 'denied'
          ? 'ACCOUNT_DENIED'
          : 'ACCOUNT_NOT_APPROVED';
    throw error;
  }
  const session = publicUser(user);
  return saveSession(session, 'customer', remember);
}

export async function register({ name, email, password, phone }) {
  if (!USE_MOCK) {
    const data = await request('/auth/register', {
      method: 'POST',
      body: JSON.stringify({ name, email, password, phone }),
    });
    // New signups stay pending. Never store a token for a pending account.
    if (data?.pendingApproval) return data;
    const session = {
      id: data.user.id,
      name: data.user.name,
      email: data.user.email,
      role: data.user.role,
      approvalStatus: data.user.approvalStatus ?? null,
      phone: data.user.phone || '',
      token: data.token,
    };
    return saveSession(session, 'customer', true);
  }
  await delay(360);
  const users = seedUsers();
  const normalised = String(email).trim().toLowerCase();
  if (users.some((u) => u.email === normalised)) {
    throw new Error('An account with this email already exists');
  }
  const user = {
    id: `user-${Date.now()}`,
    name,
    email: normalised,
    password,
    role: 'customer',
    phone,
    approvalStatus: 'pending',
    approvalRequestedAt: new Date().toISOString(),
  };
  write(KEYS.users, [...users, user]);
  return {
    pendingApproval: true,
    message:
      'Your account request has been submitted. Please wait for an admin to approve your account before signing in.',
  };
}

export const MOCK_ADMIN_REGISTER_MESSAGE =
  'Creating an admin account requires the live backend. Set VITE_USE_MOCK_DATA=false in client/.env and restart the client.';

export async function adminLogin({ email, password, remember = true }) {
  if (!USE_MOCK) {
    const data = await request('/auth/admin/login', {
      method: 'POST',
      body: JSON.stringify({ email, password }),
      scope: 'admin',
    });
    const session = {
      id: data.user.id,
      name: data.user.name,
      email: data.user.email,
      role: data.user.role,
      approvalStatus: data.user.approvalStatus ?? null,
      phone: data.user.phone || '',
      token: data.token,
    };
    return saveSession(session, 'admin', remember);
  }
  await delay(320);
  const users = seedUsers();
  const user = users.find((u) => u.email === String(email).trim().toLowerCase());
  if (!user || user.password !== password) {
    throw new Error('Invalid email or password');
  }
  if (user.role !== 'admin') {
    throw new Error('This account does not have admin access.');
  }
  const status = user.approvalStatus || 'approved';
  if (status !== 'approved') {
    const error = new Error(
      status === 'pending'
        ? 'Your account is awaiting approval from an admin.'
        : status === 'denied'
          ? `Your account access was denied.${user.denialReason ? ` Reason: ${user.denialReason}` : ''}`
          : 'This account is not approved for sign-in.',
    );
    error.code =
      status === 'pending'
        ? 'ACCOUNT_PENDING_APPROVAL'
        : status === 'denied'
          ? 'ACCOUNT_DENIED'
          : 'ACCOUNT_NOT_APPROVED';
    throw error;
  }
  const session = publicUser(user);
  return saveSession(session, 'admin', remember);
}

export async function adminRegister({ name, email, password, phone }) {
  if (USE_MOCK) throw new Error(MOCK_ADMIN_REGISTER_MESSAGE);
  // Pending requests get no session token. The server returns pendingApproval: true.
  return request('/auth/admin/register', {
    method: 'POST',
    body: JSON.stringify({ name, email, password, phone }),
    scope: 'admin',
  });
}

/* ------------------------------------------------------------------ */
/* Admin users & sign-in tracking                                      */
/* ------------------------------------------------------------------ */

function mockUserRecord(rawUser, orders = seedOrders(), allUsers = seedUsers()) {
  const userOrders = orders.filter((order) => order.userId === rawUser.id);
  const billable = userOrders.filter((order) => order.status !== 'Cancelled');
  const reviewerId = rawUser.reviewedBy;
  const reviewer = reviewerId ? allUsers.find((user) => String(user.id) === String(reviewerId)) : null;
  const reviewedBy = reviewerId
    ? {
        _id: reviewer?.id || String(reviewerId),
        name: reviewer?.name || '',
        email: reviewer?.email || '',
      }
    : null;
  return {
    _id: rawUser.id,
    id: rawUser.id,
    name: rawUser.name || 'User',
    email: rawUser.email || '',
    phone: rawUser.phone || '',
    mobile: rawUser.phone || '',
    role: rawUser.role || 'customer',
    approvalStatus: rawUser.approvalStatus || 'approved',
    approvalRequestedAt: rawUser.approvalRequestedAt || rawUser.createdAt || null,
    reviewedBy,
    reviewedAt: rawUser.reviewedAt || null,
    denialReason: rawUser.denialReason || '',
    isActive: true,
    createdAt: rawUser.createdAt || null,
    lastLoginAt: rawUser.lastLoginAt || null,
    loginCount: Number(rawUser.loginCount) || 0,
    lastLoginPortal: rawUser.lastLoginPortal || null,
    orderCount: billable.length,
    totalSpent: billable.reduce((sum, order) => sum + Number(order.total || 0), 0),
    loginHistory: Array.isArray(rawUser.loginHistory) ? rawUser.loginHistory : [],
  };
}

function mockSummary(records) {
  return {
    totalUsers: records.length,
    customerCount: records.filter((user) => user.role !== 'admin').length,
    adminCount: records.filter((user) => user.role === 'admin').length,
    pendingCount: records.filter((user) => user.approvalStatus === 'pending').length,
    approvedCount: records.filter((user) => user.approvalStatus === 'approved').length,
    deniedCount: records.filter((user) => user.approvalStatus === 'denied').length,
    signedInLast24h: records.filter(
      (user) => user.lastLoginAt && Date.now() - new Date(user.lastLoginAt).getTime() <= 86400000,
    ).length,
    newLast7Days: records.filter(
      (user) => user.createdAt && Date.now() - new Date(user.createdAt).getTime() <= 7 * 86400000,
    ).length,
    neverSignedInCount: records.filter((user) => !user.lastLoginAt).length,
  };
}

export async function fetchAdminUsers(params = {}) {
  if (!USE_MOCK) {
    const query = queryString({
      search: params.search,
      role: params.role,
      status: params.status,
      activity: params.activity,
      sort: params.sort,
      page: params.page,
      limit: params.limit,
    });
    return request(`/admin/users${query ? `?${query}` : ''}`);
  }

  await delay(160);
  const orders = seedOrders();
  const allUsers = seedUsers();
  const records = allUsers.map((rawUser) => mockUserRecord(rawUser, orders, allUsers));
  const summary = mockSummary(records);

  const role = ['admin', 'customer'].includes(String(params.role || '').toLowerCase())
    ? String(params.role).toLowerCase()
    : 'all';
  const status = ['pending', 'approved', 'denied'].includes(String(params.status || '').toLowerCase())
    ? String(params.status).toLowerCase()
    : 'all';
  const activity = String(params.activity || 'all').toLowerCase();
  const sort = String(params.sort || 'pending_first').toLowerCase();
  const search = String(params.search || '').trim().toLowerCase();
  const limit = Math.min(100, Math.max(1, Number(params.limit) || 50));
  const requestedPage = Math.max(1, Number(params.page) || 1);
  const time = (value) => (value ? new Date(value).getTime() : 0);

  const list = records.filter((user) => {
    if (role !== 'all' && user.role !== role) return false;
    if (status !== 'all' && user.approvalStatus !== status) return false;
    if (activity === 'signed_in' && !user.lastLoginAt) return false;
    if (activity === 'never_signed_in' && user.lastLoginAt) return false;
    if (search) {
      const haystack = `${user.name} ${user.email} ${user.phone}`.toLowerCase();
      if (!haystack.includes(search)) return false;
    }
    return true;
  });

  if (sort === 'newest') {
    list.sort((a, b) => time(b.createdAt) - time(a.createdAt));
  } else if (sort === 'most_logins') {
    list.sort((a, b) => b.loginCount - a.loginCount || time(b.lastLoginAt) - time(a.lastLoginAt));
  } else if (sort === 'name') {
    list.sort((a, b) => String(a.name).localeCompare(String(b.name)));
  } else if (sort === 'recent_activity') {
    list.sort((a, b) => time(b.lastLoginAt) - time(a.lastLoginAt) || time(b.createdAt) - time(a.createdAt));
  } else {
    list.sort((a, b) => {
      const aPending = a.approvalStatus === 'pending' ? 0 : 1;
      const bPending = b.approvalStatus === 'pending' ? 0 : 1;
      if (aPending !== bPending) return aPending - bPending;
      return (
        time(b.approvalRequestedAt || b.createdAt) - time(a.approvalRequestedAt || a.createdAt)
      );
    });
  }

  const total = list.length;
  const pages = Math.max(1, Math.ceil(total / limit));
  const page = Math.min(requestedPage, pages);
  const users = list
    .slice((page - 1) * limit, page * limit)
    .map(({ loginHistory, ...user }) => user);

  return { users, total, page, pages, limit, summary };
}

export async function fetchAdminUserDetail(id) {
  if (!USE_MOCK) return request(`/admin/users/${encodeURIComponent(id)}`);

  await delay(140);
  const ordersSeed = seedOrders();
  const allUsers = seedUsers();
  const rawUser = allUsers.find((user) => String(user.id) === String(id));
  if (!rawUser) {
    const error = new Error('User not found.');
    error.status = 404;
    throw error;
  }

  const record = mockUserRecord(rawUser, ordersSeed, allUsers);
  const { loginHistory, ...user } = record;
  const orders = ordersSeed
    .filter((order) => order.userId === id)
    .sort((a, b) => new Date(b.placedAt || 0) - new Date(a.placedAt || 0))
    .map((order) => ({
      _id: order._id || order.id,
      orderNumber: order.id,
      createdAt: order.placedAt || null,
      total: Number(order.total) || 0,
      status: order.status,
      itemCount: Array.isArray(order.items) ? order.items.length : 0,
    }));

  return {
    user,
    loginHistory: [...loginHistory]
      .sort((a, b) => new Date(b.at).getTime() - new Date(a.at).getTime())
      .slice(0, 20),
    orders,
    orderCount: record.orderCount,
    totalSpent: record.totalSpent,
  };
}

function updateMockUser(id, patch) {
  const users = seedUsers();
  const next = users.map((user) => (String(user.id) === String(id) ? { ...user, ...patch } : user));
  write(KEYS.users, next);
  return next.find((user) => String(user.id) === String(id));
}

export async function approveAdminUser(id) {
  if (!USE_MOCK) {
    return request(`/admin/users/${encodeURIComponent(id)}/approve`, { method: 'PATCH' });
  }

  await delay(180);
  const allUsers = seedUsers();
  const records = allUsers.map((user) => mockUserRecord(user, seedOrders(), allUsers));
  const target = records.find((user) => String(user._id) === String(id));
  if (!target) {
    const error = new Error('User not found.');
    error.status = 404;
    throw error;
  }
  updateMockUser(id, {
    approvalStatus: 'approved',
    reviewedBy: getUserId('admin'),
    reviewedAt: new Date().toISOString(),
    denialReason: '',
  });
  const updated = seedUsers();
  return {
    user: mockUserRecord(updated.find((u) => String(u.id) === String(id)), seedOrders(), updated),
    summary: mockSummary(updated.map((u) => mockUserRecord(u, seedOrders(), updated))),
  };
}

export async function denyAdminUser(id, reason = '') {
  if (!USE_MOCK) {
    return request(`/admin/users/${encodeURIComponent(id)}/deny`, {
      method: 'PATCH',
      body: JSON.stringify({ reason }),
    });
  }

  await delay(180);
  const allUsers = seedUsers();
  const records = allUsers.map((user) => mockUserRecord(user, seedOrders(), allUsers));
  const target = records.find((user) => String(user._id) === String(id));
  if (!target) {
    const error = new Error('User not found.');
    error.status = 404;
    throw error;
  }
  if (String(id) === String(getUserId('admin'))) {
    throw new Error('You cannot deny your own account.');
  }
  if (
    target.role === 'admin' &&
    target.approvalStatus === 'approved' &&
    records.filter(
      (user) =>
        user.role === 'admin' && user.approvalStatus === 'approved' && String(user._id) !== String(id),
    ).length === 0
  ) {
    throw new Error('Cannot deny the last approved admin account.');
  }
  updateMockUser(id, {
    approvalStatus: 'denied',
    reviewedBy: getUserId('admin'),
    reviewedAt: new Date().toISOString(),
    denialReason: String(reason || '').trim().slice(0, 300),
  });
  const updated = seedUsers();
  return {
    user: mockUserRecord(updated.find((u) => String(u.id) === String(id)), seedOrders(), updated),
    summary: mockSummary(updated.map((u) => mockUserRecord(u, seedOrders(), updated))),
  };
}

export async function changeAdminUserRole(id, role) {
  const normalized = role === 'admin' ? 'admin' : role === 'customer' || role === 'user' ? 'customer' : '';
  if (!normalized) {
    const error = new Error('Role must be either "admin" or "customer".');
    error.status = 400;
    throw error;
  }
  if (!USE_MOCK) {
    return request(`/admin/users/${encodeURIComponent(id)}/role`, {
      method: 'PATCH',
      body: JSON.stringify({ role: normalized }),
    });
  }

  await delay(180);
  const allUsers = seedUsers();
  const records = allUsers.map((user) => mockUserRecord(user, seedOrders(), allUsers));
  const target = records.find((user) => String(user._id) === String(id));
  if (!target) {
    const error = new Error('User not found.');
    error.status = 404;
    throw error;
  }
  if (target.approvalStatus !== 'approved') {
    const error = new Error('Approve this account first before changing its role.');
    error.status = 400;
    throw error;
  }
  if (target.role === normalized) {
    const summary = mockSummary(records);
    const message =
      normalized === 'admin' ? 'Account already has Admin access.' : 'Account already has Customer access.';
    return { message, user: target, summary };
  }
  if (String(id) === String(getUserId('admin'))) {
    const error = new Error('You cannot change your own role while signed in.');
    error.status = 400;
    throw error;
  }
  if (
    target.role === 'admin' &&
    normalized !== 'admin' &&
    records.filter(
      (user) =>
        user.role === 'admin' &&
        user.approvalStatus === 'approved' &&
        String(user._id) !== String(id),
    ).length === 0
  ) {
    const error = new Error('Cannot change the last approved admin to a user account.');
    error.status = 400;
    throw error;
  }
  updateMockUser(id, {
    role: normalized,
    reviewedBy: getUserId('admin'),
    reviewedAt: new Date().toISOString(),
  });
  const updated = seedUsers();
  const updatedRecords = updated.map((user) => mockUserRecord(user, seedOrders(), updated));
  const updatedUser = updatedRecords.find((user) => String(user._id) === String(id));
  const message = normalized === 'admin' ? 'Role updated to Admin' : 'Role updated to Customer';
  return { message, user: updatedUser, summary: mockSummary(updatedRecords) };
}

export async function deleteAdminUser(id) {
  if (!USE_MOCK) {
    return request(`/admin/users/${encodeURIComponent(id)}`, { method: 'DELETE' });
  }

  await delay(180);
  const allUsers = seedUsers();
  const records = allUsers.map((user) => mockUserRecord(user, seedOrders(), allUsers));
  const target = records.find((user) => String(user._id) === String(id));
  if (!target) {
    const error = new Error('User not found.');
    error.status = 404;
    throw error;
  }
  if (String(id) === String(getUserId('admin'))) {
    throw new Error('You cannot delete your own account while signed in.');
  }
  if (
    target.role === 'admin' &&
    target.approvalStatus === 'approved' &&
    records.filter(
      (user) =>
        user.role === 'admin' && user.approvalStatus === 'approved' && String(user._id) !== String(id),
    ).length === 0
  ) {
    throw new Error('Cannot delete the last approved admin account.');
  }
  const remaining = allUsers.filter((user) => String(user.id) !== String(id));
  write(KEYS.users, remaining);
  const summary = mockSummary(remaining.map((u) => mockUserRecord(u, seedOrders(), remaining)));
  return { message: 'Account deleted successfully.', deletedId: id, summary };
}

export async function sendChatMessage({ message, sessionId, signal } = {}) {
  if (USE_MOCK) {
    await delay(200);
    return {
      reply:
        'Live chat assistant requires the backend server. Set VITE_USE_MOCK_DATA=false in client/.env and start the server to chat with SonicBay AI.',
    };
  }
  return request('/chat', {
    method: 'POST',
    body: JSON.stringify({ message, sessionId }),
    scope: 'customer',
    signal,
  });
}

export const LIVE_ONLY_RESET_MESSAGE =
  'Password reset links require the live backend. Set VITE_USE_MOCK_DATA=false in client/.env and restart the client.';

export async function requestPasswordReset(email) {
  if (USE_MOCK) throw new Error(LIVE_ONLY_RESET_MESSAGE);
  return request('/auth/forgot-password', {
    method: 'POST',
    body: JSON.stringify({ email }),
  });
}

export async function verifyPasswordResetToken(token) {
  if (USE_MOCK) throw new Error(LIVE_ONLY_RESET_MESSAGE);
  return request('/auth/verify-reset-token', {
    method: 'POST',
    body: JSON.stringify({ token }),
  });
}

export async function resetPasswordWithToken({ token, newPassword }) {
  if (USE_MOCK) throw new Error(LIVE_ONLY_RESET_MESSAGE);
  return request('/auth/reset-password', {
    method: 'POST',
    body: JSON.stringify({ token, newPassword }),
  });
}

export function readSession(scope = 'customer') {
  migrateLegacySession();
  return readSessionFromStorage(scope);
}

export function clearSession(scope = 'customer') {
  removeScopedSession(scope);
}

export function saveSession(user, scope = 'customer', remember = true) {
  if (!SESSION_KEYS[scope]) return null;
  if (!user) {
    removeScopedSession(scope);
    return null;
  }
  if (scope === 'admin' && user.role !== 'admin') return null;
  const { token, ...profile } = user;
  if (!token) return null;
  removeScopedSession(scope);
  const storage = remember ? window.localStorage : window.sessionStorage;
  try {
    storage.setItem(SESSION_KEYS[scope].token, token);
    storage.setItem(SESSION_KEYS[scope].user, JSON.stringify(profile));
  } catch {
    /* storage full or unavailable */
  }
  return user;
}

/* ------------------------------------------------------------------ */
/* Cart (server cart; the UI keeps a local mirror for instant updates)  */
/* ------------------------------------------------------------------ */

const EMPTY_CART = { items: [], couponCode: '' };

export async function fetchCart() {
  if (USE_MOCK) return EMPTY_CART;
  return request('/cart');
}

export async function addCartItem(payload) {
  if (USE_MOCK) return EMPTY_CART;
  return request('/cart/items', {
    method: 'POST',
    body: JSON.stringify({
      productId: payload.productId,
      quantity: payload.qty || payload.quantity || 1,
      color: payload.color,
      connection: payload.connection,
      variantSku: payload.variantSku,
    }),
  });
}

export async function updateCartItem(itemId, quantity) {
  if (USE_MOCK) return EMPTY_CART;
  return request(`/cart/items/${encodeURIComponent(itemId)}`, {
    method: 'PUT',
    body: JSON.stringify({ quantity }),
  });
}

export async function removeCartItem(itemId) {
  if (USE_MOCK) return EMPTY_CART;
  return request(`/cart/items/${encodeURIComponent(itemId)}`, { method: 'DELETE' });
}

export async function clearCartRemote() {
  if (USE_MOCK) return EMPTY_CART;
  return request('/cart', { method: 'DELETE' });
}

/* ------------------------------------------------------------------ */
/* Wishlist                                                            */
/* ------------------------------------------------------------------ */

export async function fetchWishlist() {
  if (USE_MOCK) return [];
  return request('/users/wishlist');
}

/** Returns `{ added, wishlist }` where wishlist is a list of product ids. */
export async function toggleWishlistRemote(productId) {
  if (USE_MOCK) return { added: true, wishlist: [] };
  return request(`/users/wishlist/${encodeURIComponent(productId)}`, { method: 'POST' });
}

/* ------------------------------------------------------------------ */
/* Orders                                                             */
/* ------------------------------------------------------------------ */

export async function fetchOrders(userId) {
  if (!USE_MOCK) return request('/orders/my');
  await delay(180);
  const orders = seedOrders();
  return orders
    .filter((o) => o.userId === userId)
    .sort((a, b) => new Date(b.placedAt) - new Date(a.placedAt));
}

export async function fetchAllOrders() {
  if (!USE_MOCK) {
    const data = await request('/admin/orders?limit=100');
    return data.orders || data;
  }
  await delay(180);
  return seedOrders().sort((a, b) => new Date(b.placedAt) - new Date(a.placedAt));
}

export async function createOrder(payload) {
  if (!USE_MOCK) {
    return request('/orders', {
      method: 'POST',
      body: JSON.stringify({
        items: payload.items.map((line) => ({
          productId: line.productId,
          qty: line.qty,
          color: line.color,
          connection: line.connection,
        })),
        address: payload.address,
        deliverySpeed: payload.deliverySpeed,
        payment: payload.payment,
        coupon: payload.coupon,
      }),
    });
  }
  await delay(420);
  const orders = seedOrders();
  const id = `SB-${Math.floor(905000 + Math.random() * 9000)}`;
  const placedAt = new Date().toISOString().slice(0, 10);
  const order = {
    id,
    ...payload,
    status: 'Pending',
    placedAt,
    tracking: `SBTX-${Math.floor(1000 + Math.random() * 8999)}-${Math.floor(1000 + Math.random() * 8999)}`,
  };
  write(KEYS.orders, [order, ...orders]);
  return order;
}

export async function cancelOrder(id) {
  if (!USE_MOCK) return request(`/orders/${encodeURIComponent(id)}/cancel`, { method: 'PUT' });
  await delay(200);
  const orders = seedOrders().map((o) => (o.id === id ? { ...o, status: 'Cancelled' } : o));
  write(KEYS.orders, orders);
  return orders.find((o) => o.id === id);
}

export async function updateOrderStatus(id, status) {
  if (!USE_MOCK) {
    return request(`/admin/orders/${encodeURIComponent(id)}/status`, {
      method: 'PUT',
      body: JSON.stringify({ status }),
    });
  }
  await delay(180);
  const orders = seedOrders().map((o) =>
    o.id === id
      ? {
          ...o,
          status,
          deliveredAt: status === 'Delivered' ? new Date().toISOString().slice(0, 10) : o.deliveredAt,
        }
      : o,
  );
  write(KEYS.orders, orders);
  return orders.find((o) => o.id === id);
}

/* ------------------------------------------------------------------ */
/* Addresses                                                          */
/* ------------------------------------------------------------------ */

const trimmed = (value) => String(value ?? '').trim();

function normalizeAddressList(data) {
  if (Array.isArray(data)) return data;
  if (data && Array.isArray(data.addresses)) return data.addresses;
  return [];
}

function toServerAddress(address) {
  const source = address || {};
  return {
    fullName: trimmed(source.fullName || source.name),
    street: trimmed(source.street || source.line1),
    city: trimmed(source.city),
    state: trimmed(source.state),
    pincode: trimmed(source.pincode || source.zip),
    phone: trimmed(source.phone),
    label: trimmed(source.label) || 'Home',
    isDefault: Boolean(source.isDefault),
  };
}

export async function fetchAddresses(userId) {
  if (!USE_MOCK) {
    const data = await request('/users/addresses');
    return normalizeAddressList(data);
  }
  await delay(120);
  const all = seedAddresses();
  return all[userId] ? all[userId] : [];
}

export async function saveAddress(userId, address) {
  if (!USE_MOCK) {
    const data = await request('/users/addresses', {
      method: 'POST',
      body: JSON.stringify(toServerAddress(address)),
    });
    return normalizeAddressList(data);
  }
  await delay(160);
  const all = seedAddresses();
  const list = all[userId] ? all[userId] : [];
  const next = { id: `addr-${Date.now()}`, isDefault: list.length === 0, ...address };
  const updated = {
    ...all,
    [userId]: next.isDefault ? [next, ...list.map((a) => ({ ...a, isDefault: false }))] : [...list, next],
  };
  write(KEYS.addresses, updated);
  return updated[userId];
}

/* ------------------------------------------------------------------ */
/* Admin metrics                                                      */
/* ------------------------------------------------------------------ */

export async function fetchAdminStats() {
  if (!USE_MOCK) return request('/admin/dashboard');
  await delay(160);
  const orders = seedOrders();
  const products = seedProducts();
  const activeOrders = orders.filter((o) => !['Delivered', 'Cancelled'].includes(o.status));
  const revenue = orders
    .filter((o) => o.status !== 'Cancelled')
    .reduce((sum, o) => sum + Number(o.total || 0), 0);
  const lowStock = products.filter((p) => p.stock > 0 && p.stock <= 5);
  const outOfStock = products.filter((p) => p.stock <= 0);

  const days = [...Array(7)].map((_, index) => {
    const date = new Date();
    date.setDate(date.getDate() - (6 - index));
    const key = date.toISOString().slice(0, 10);
    const dayOrders = orders.filter((o) => o.placedAt === key);
    return {
      date: key,
      label: date.toLocaleDateString('en-IN', { month: 'short', day: 'numeric' }),
      orders: dayOrders.length,
      revenue: dayOrders
        .filter((o) => o.status !== 'Cancelled')
        .reduce((sum, o) => sum + Number(o.total || 0), 0),
    };
  });

  return {
    revenue,
    activeOrders: activeOrders.length,
    awaitingDispatch: activeOrders.filter((o) => o.status === 'Processing' || o.status === 'Pending').length,
    skuCount: products.length,
    activeSkus: products.filter((p) => p.active !== false).length,
    brands: new Set(products.map((p) => p.brand)).size,
    categories: new Set(products.map((p) => p.category)).size,
    lowStock,
    outOfStock,
    chart: days,
    orders,
    recentOrders: orders.slice(0, 5),
  };
}

/* ------------------------------------------------------------------ */
/* Coupons                                                             */
/* ------------------------------------------------------------------ */

export async function validateCoupon(code, subtotal) {
  if (!USE_MOCK) {
    return request('/coupons/validate', {
      method: 'POST',
      body: JSON.stringify({ code, subtotal }),
    });
  }
  await delay(200);
  const clean = String(code || '').trim().toUpperCase();
  if (!clean) throw new Error('Enter a promo code');
  const coupon = COUPONS[clean];
  if (!coupon) throw new Error('This promo code is not valid');
  return coupon;
}
