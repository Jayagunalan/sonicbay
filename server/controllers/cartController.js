import Cart from '../models/Cart.js';
import Product from '../models/Product.js';
import { cartView } from '../utils/serialize.js';
import { ApiError, notFound } from '../utils/ApiError.js';

const ok = (res, message, data, statusCode = 200) =>
  res.status(statusCode).json({ success: true, message, data });

async function getOrCreateCart(userId) {
  return Cart.findOneAndUpdate(
    { user: userId },
    { $setOnInsert: { user: userId, items: [], appliedCoupon: '' } },
    { upsert: true, returnDocument: 'after' },
  );
}

async function loadProduct(productId) {
  if (!productId) throw new ApiError(400, 'A product id is required');
  const product = await Product.findById(productId);
  if (!product || product.isActive === false) throw notFound('Headphone not found');
  return product;
}

/** GET /api/cart */
export async function getCart(req, res) {
  const cart = await getOrCreateCart(req.user._id);
  return ok(res, 'Cart loaded', cartView(cart));
}

/** POST /api/cart/items */
export async function addItem(req, res) {
  const { productId, quantity, color, connection, variantSku } = req.body || {};
  const product = await loadProduct(productId);
  const qty = Math.max(1, Number(quantity) || 1);

  if (product.stock <= 0) throw new ApiError(400, `${product.name} is out of stock`);

  const chosenColor = String(color || product.variants?.[0]?.color || 'Standard').trim().slice(0, 80);
  const chosenConnection = String(connection || product.connections?.[0]?.label || 'Standard').trim().slice(0, 120);
  if (
    Array.isArray(product.connections) &&
    product.connections.length > 0 &&
    !product.connections.some((entry) => entry.label === chosenConnection)
  ) {
    throw new ApiError(400, 'Selected connection option is not available for this headphone');
  }

  const cart = await getOrCreateCart(req.user._id);

  const existing = cart.items.find(
    (item) =>
      String(item.product) === String(product._id) &&
      item.color === chosenColor &&
      item.connection === chosenConnection,
  );

  if (existing) {
    existing.quantity = Math.min(product.stock, existing.quantity + qty);
  } else {
    cart.items.push({
      product: product._id,
      quantity: Math.min(qty, product.stock),
      color: chosenColor,
      connection: chosenConnection,
      variantSku: String(variantSku || product.sku).trim().slice(0, 64),
    });
  }

  await cart.save();
  return ok(res, `${product.name} added to cart`, cartView(cart), 201);
}

/** PUT /api/cart/items/:itemId */
export async function updateItem(req, res) {
  const quantity = Number(req.body?.quantity);
  if (!Number.isInteger(quantity) || quantity < 1) {
    throw new ApiError(422, 'Quantity must be a whole number of at least 1');
  }

  const cart = await getOrCreateCart(req.user._id);
  const item = cart.items.id(req.params.itemId);
  if (!item) throw notFound('Cart item not found');

  const product = await Product.findById(item.product);
  if (!product || product.isActive === false) throw notFound('Headphone not found');
  if (product.stock <= 0) throw new ApiError(400, `${product.name} is out of stock`);

  item.quantity = Math.min(quantity, product.stock);
  await cart.save();
  return ok(res, 'Cart updated', cartView(cart));
}

/** DELETE /api/cart/items/:itemId */
export async function removeItem(req, res) {
  const cart = await getOrCreateCart(req.user._id);
  const item = cart.items.id(req.params.itemId);
  if (!item) throw notFound('Cart item not found');
  item.deleteOne();
  if (cart.items.length === 0) cart.appliedCoupon = '';
  await cart.save();
  return ok(res, 'Item removed', cartView(cart));
}

/** DELETE /api/cart */
export async function clearCart(req, res) {
  const cart = await getOrCreateCart(req.user._id);
  cart.items = [];
  cart.appliedCoupon = '';
  await cart.save();
  return ok(res, 'Cart cleared', cartView(cart));
}

export default { getCart, addItem, updateItem, removeItem, clearCart };
