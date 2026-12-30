import Order from '../models/Order.js';
import User from '../models/User.js';
import Product from '../models/Product.js';
import Cart from '../models/Cart.js';
import Coupon from '../models/Coupon.js';
import {
  computeTotals,
  couponDiscount,
  normalizeDeliverySpeed,
  normalizePaymentMethod,
  generateOrderNumber,
  generateTrackingNumber,
} from '../utils/pricing.js';
import { orderView } from '../utils/serialize.js';
import { notifyOrderStatus } from '../utils/notifyOrderStatus.js';
import { normalizeIndianPhone, normalizeStoredIndianPhone } from '../utils/phone.js';
import { ApiError, conflict, forbidden, notFound } from '../utils/ApiError.js';
import { recordMetric, runInBackground } from '../utils/vercel.js';

const ok = (res, message, data, statusCode = 200) =>
  res.status(statusCode).json({ success: true, message, data });

const OBJECT_ID = /^[0-9a-fA-F]{24}$/;

/** Accepts a Mongo id or the customer-facing order number. */
export async function resolveOrder(idOrNumber) {
  const value = String(idOrNumber || '').trim();
  if (OBJECT_ID.test(value)) {
    const byId = await Order.findById(value);
    if (byId) return byId;
  }
  const byNumber = await Order.findOne({ orderNumber: value.toUpperCase() });
  if (byNumber) return byNumber;
  throw notFound('Order not found');
}

function connectionDelta(product, connection) {
  if (!Array.isArray(product.connections) || product.connections.length === 0) return 0;
  const option = product.connections.find((entry) => entry.label === connection);
  if (!option) {
    throw new ApiError(400, `Selected connection "${connection}" is not available for ${product.name}`);
  }
  return Number(option.delta) || 0;
}

function addressFromBody(body, user) {
  const source = body.address || body.shippingAddress || {};
  const fullName = String(source.fullName || source.name || user.name || '').trim();
  const street = String(source.street || source.line1 || '').trim();
  const city = String(source.city || '').trim();
  const state = String(source.state || '').trim();
  const pincode = String(source.pincode || source.zip || '').trim();

  if (!street || !city || !pincode) {
    const saved =
      (Array.isArray(user.addresses) && user.addresses.find((address) => address.isDefault)) ||
      user.addresses?.[0];
    if (!saved) throw new ApiError(422, 'A shipping address is required');
    return {
      fullName: saved.fullName,
      phone: normalizeStoredIndianPhone(saved.phone),
      street: saved.street,
      city: saved.city,
      state: saved.state,
      pincode: saved.pincode,
      label: saved.label,
    };
  }

  return {
    fullName: fullName || user.name || 'Customer',
    phone: normalizeIndianPhone(source.phone),
    street,
    city,
    state,
    pincode,
    label: String(source.label || 'Home').trim(),
  };
}

/** POST /api/orders — prices, stock and totals are all recomputed here. */
export async function createOrder(req, res) {
  const startedAt = performance.now();
  let outcome = 'error';
  try {
  const body = req.body || {};
  const rawItems = Array.isArray(body.items) ? body.items : [];
  if (!rawItems.length) throw new ApiError(422, 'Your cart is empty');

  const ids = [
    ...new Set(
      rawItems
        .map((item) => String(item.productId || item.product || ''))
        .filter((id) => OBJECT_ID.test(id)),
    ),
  ];
  if (!ids.length) throw new ApiError(422, 'No valid products in this order');

  const products = await Product.find({ _id: { $in: ids } });
  const productMap = new Map(products.map((product) => [String(product._id), product]));

  const lines = [];
  const qtyByProduct = new Map();

  rawItems.forEach((item) => {
    const productId = String(item.productId || item.product || '');
    const product = productMap.get(productId);
    if (!product) throw new ApiError(400, 'A product in your cart is no longer available');
    if (product.isActive === false) throw new ApiError(400, `${product.name} is no longer for sale`);

    const quantity = Number(item.qty ?? item.quantity);
    if (!Number.isInteger(quantity) || quantity < 1) {
      throw new ApiError(422, 'Each item needs a whole-number quantity of at least 1');
    }

    const connection = String(item.connection || product.connections?.[0]?.label || 'Standard').trim().slice(0, 120);
    const color = String(item.color || product.variants?.[0]?.color || 'Standard').trim().slice(0, 80);
    const unitPrice = product.price + connectionDelta(product, connection);

    lines.push({
      product: product._id,
      title: product.title,
      brand: product.brand,
      image: product.images?.[0] || '',
      sku: product.sku,
      variantSku: String(item.variantSku || product.sku).trim().slice(0, 64),
      color,
      connection,
      price: unitPrice,
      quantity,
    });

    qtyByProduct.set(productId, (qtyByProduct.get(productId) || 0) + quantity);
  });

  // Stock check before we touch anything.
  for (const [productId, quantity] of qtyByProduct) {
    const product = productMap.get(productId);
    if (product.stock < quantity) {
      throw conflict(`Only ${product.stock} unit(s) of ${product.name} are in stock`);
    }
  }

  const subtotal = lines.reduce((sum, line) => sum + line.price * line.quantity, 0);

  const couponCode = String(body.coupon || body.couponCode || '').trim().toUpperCase();
  let discount = 0;
  let appliedCode = '';
  if (couponCode) {
    const coupon = await Coupon.findOne({ code: couponCode });
    if (!coupon) throw new ApiError(400, 'This promo code is not valid');
    const usable = coupon.isUsable(subtotal);
    if (!usable.ok) throw new ApiError(400, usable.message);
    discount = couponDiscount(coupon, subtotal);
    if (discount > 0) appliedCode = coupon.code;
  }

  const deliverySpeed = normalizeDeliverySpeed(body.deliverySpeed || body.deliverySpeedKey);
  const paymentMethod = normalizePaymentMethod(body.payment || body.paymentMethod);
  const totals = computeTotals({ subtotal, discount, deliverySpeed });
  const shippingAddress = addressFromBody(body, req.user);

  // Atomic stock decrement: never goes negative under concurrent orders.
  const decremented = [];
  const restoreStock = async () => {
    await Promise.all(
      decremented.map(([productId, quantity]) =>
        Product.updateOne({ _id: productId }, { $inc: { stock: quantity } }),
      ),
    );
  };

  try {
    for (const [productId, quantity] of qtyByProduct) {
      const updated = await Product.findOneAndUpdate(
        { _id: productId, isActive: { $ne: false }, stock: { $gte: quantity } },
        { $inc: { stock: -quantity } },
        { returnDocument: 'after' },
      );
      if (!updated) {
        throw conflict('Stock changed while you were checking out. Review your cart and try again.');
      }
      decremented.push([productId, quantity]);
    }
  } catch (error) {
    await restoreStock();
    throw error;
  }

  const now = new Date();
  let order = null;
  try {
    for (let attempt = 0; attempt < 5 && !order; attempt += 1) {
      try {
        order = await Order.create({
          orderNumber: generateOrderNumber(),
          user: req.user._id,
          // Snapshot from the authenticated MongoDB user, never from request body fields.
          customerName: req.user.name,
          email: req.user.email,
          items: lines,
          shippingAddress,
          deliverySpeed,
          paymentMethod,
          paymentStatus: paymentMethod === 'cod' ? 'pending' : 'paid',
          subtotal: totals.subtotal,
          discount: totals.discount,
          shippingFee: totals.shippingFee,
          tax: totals.tax,
          total: totals.total,
          couponCode: appliedCode,
          status: 'Pending',
          statusHistory: [
            {
              status: 'Pending',
              note: 'Order placed',
              updatedAt: now,
              updatedBy: req.user._id,
            },
          ],
          tracking: generateTrackingNumber(),
        });
      } catch (error) {
        if (error.code !== 11000 || attempt === 4) throw error;
      }
    }
  } catch (error) {
    await restoreStock();
    throw error;
  }

  await Cart.findOneAndUpdate({ user: req.user._id }, { items: [], appliedCoupon: '' });

  // Fire-and-forget: never block or fail checkout if n8n is unreachable.
  runInBackground(
    User.findById(req.user._id)
      .select('name email')
      .lean()
      .then((customer) =>
        notifyOrderStatus({ event: 'order_placed', order, customer, previousStatus: null }),
      ),
    'n8n',
  );

  outcome = 'success';
  return ok(res, 'Order placed', orderView(order), 201);
  } finally {
    recordMetric('orders.created', 1, { outcome });
    recordMetric('orders.duration_ms', performance.now() - startedAt, { outcome });
  }
}

/** GET /api/orders/my */
export async function myOrders(req, res) {
  const filter = { user: req.user._id };
  const status = String(req.query.status || '').trim();
  if (status && status.toLowerCase() !== 'all') {
    filter.status = { $in: status.split(',').map((value) => value.trim()) };
  }
  const orders = await Order.find(filter).sort({ createdAt: -1 });
  return ok(res, 'Orders loaded', orders.map(orderView));
}

/** GET /api/orders/:id */
export async function getOrder(req, res) {
  const order = await resolveOrder(req.params.id);
  const isOwner = String(order.user) === String(req.user._id);
  if (!isOwner && req.user.role !== 'admin') throw forbidden('You cannot view this order');
  return ok(res, 'Order loaded', orderView(order));
}

/** PUT /api/orders/:id/cancel — only before the parcel ships. */
export async function cancelOrder(req, res) {
  const order = await resolveOrder(req.params.id);
  const isOwner = String(order.user) === String(req.user._id);
  if (!isOwner && req.user.role !== 'admin') throw forbidden('You cannot cancel this order');

  if (order.status === 'Cancelled') throw new ApiError(400, 'This order is already cancelled');
  if (['Shipped', 'Out for Delivery', 'Delivered'].includes(order.status)) {
    throw new ApiError(400, 'This order has shipped and can no longer be cancelled');
  }

  const previousStatus = order.status;
  const nextPaymentStatus = order.paymentStatus === 'paid' ? 'refunded' : order.paymentStatus;

  // Atomically transition to Cancelled first so concurrent cancels cannot double-restore stock.
  const updated = await Order.findOneAndUpdate(
    { _id: order._id, status: { $nin: ['Cancelled', 'Shipped', 'Out for Delivery', 'Delivered'] } },
    {
      $set: { status: 'Cancelled', paymentStatus: nextPaymentStatus },
      $push: {
        statusHistory: {
          status: 'Cancelled',
          note: isOwner ? 'Cancelled by customer' : 'Cancelled by administrator',
          updatedAt: new Date(),
          updatedBy: req.user._id,
        },
      },
    },
    { returnDocument: 'after' },
  );

  if (!updated) {
    throw conflict('This order can no longer be cancelled');
  }

  await Promise.all(
    updated.items.map((item) =>
      Product.updateOne({ _id: item.product }, { $inc: { stock: item.quantity } }),
    ),
  );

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

  return ok(res, 'Order cancelled', orderView(updated));
}

export default { createOrder, myOrders, getOrder, cancelOrder };
