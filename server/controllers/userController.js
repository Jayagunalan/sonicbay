import mongoose from 'mongoose';
import User from '../models/User.js';
import Product from '../models/Product.js';
import { addressView, productView } from '../utils/serialize.js';
import { ApiError, notFound } from '../utils/ApiError.js';
import { normalizeIndianPhone } from '../utils/phone.js';

const ok = (res, message, data, statusCode = 200) =>
  res.status(statusCode).json({ success: true, message, data });

/**
 * `protect` only selects role/approvalStatus/isActive, so address routes must
 * load the full user (with `addresses`) themselves. The password field has
 * `select: false` and the pre('save') hook skips hashing when the password is
 * not modified, so saving address changes never touches the password.
 */
async function loadUserWithAddresses(userId) {
  const user = await User.findById(userId);
  if (!user) throw notFound('Account not found');
  if (!Array.isArray(user.addresses)) user.addresses = [];
  return user;
}

function addressList(addresses) {
  return (Array.isArray(addresses) ? addresses : []).map(addressView);
}

/** GET /api/users/addresses */
export async function listAddresses(req, res) {
  const user = await loadUserWithAddresses(req.user._id);
  return ok(res, 'Addresses loaded', { addresses: addressList(user.addresses) });
}

/** POST /api/users/addresses */
export async function addAddress(req, res) {
  const user = await loadUserWithAddresses(req.user._id);
  const body = req.body || {};
  const { fullName, street, city, state, pincode, label, phone } = body;
  const storedPhone = normalizeIndianPhone(phone);
  const addresses = user.addresses;
  const isFirst = addresses.length === 0;
  const makeDefault = isFirst || body.isDefault === true;
  if (makeDefault) {
    addresses.forEach((address) => {
      address.isDefault = false;
    });
  }
  addresses.push({
    fullName: String(fullName ?? '').trim(),
    street: String(street ?? '').trim(),
    city: String(city ?? '').trim(),
    state: String(state ?? '').trim(),
    pincode: String(pincode ?? '').trim(),
    label: String(label || 'Home').trim(),
    phone: storedPhone,
    isDefault: makeDefault,
  });
  const added = addresses[addresses.length - 1];
  await user.save();
  const list = addressList(user.addresses);
  return ok(res, 'Address saved', { address: addressView(added), addresses: list }, 201);
}

/** PUT /api/users/addresses/:addressId */
export async function updateAddress(req, res) {
  const user = await loadUserWithAddresses(req.user._id);
  const address = user.addresses.id(req.params.addressId);
  if (!address) throw notFound('Address not found');

  const body = req.body || {};
  const nextPhone =
    body.phone !== undefined ? normalizeIndianPhone(body.phone) : undefined;

  ['fullName', 'street', 'city', 'state', 'pincode', 'label', 'phone'].forEach((field) => {
    if (body[field] !== undefined) {
      address[field] = field === 'phone' ? nextPhone : String(body[field] ?? '').trim();
    }
  });

  if (body.isDefault === true) {
    user.addresses.forEach((item) => {
      item.isDefault = String(item._id) === String(address._id);
    });
  }

  await user.save();
  return ok(res, 'Address updated', {
    address: addressView(address),
    addresses: addressList(user.addresses),
  });
}

/** DELETE /api/users/addresses/:addressId */
export async function deleteAddress(req, res) {
  const user = await loadUserWithAddresses(req.user._id);
  const address = user.addresses.id(req.params.addressId);
  if (!address) throw notFound('Address not found');
  const removedId = String(address._id);
  const wasDefault = address.isDefault;
  address.deleteOne();
  if (wasDefault && user.addresses.length) user.addresses[0].isDefault = true;
  await user.save();
  return ok(res, 'Address removed', {
    removedId,
    addresses: addressList(user.addresses),
  });
}

/** GET /api/users/wishlist */
export async function listWishlist(req, res) {
  const user = await User.findById(req.user._id).populate('wishlist');
  if (!user) throw notFound('Account not found');
  const products = (user.wishlist || [])
    .filter((product) => Boolean(product) && product.isActive !== false)
    .map(productView);
  return ok(res, 'Wishlist loaded', products);
}

/** POST /api/users/wishlist/:productId — toggles the product. */
export async function toggleWishlist(req, res) {
  const { productId } = req.params;
  if (!mongoose.isValidObjectId(productId)) throw new ApiError(400, 'Invalid product id');
  const product = await Product.findById(productId);
  if (!product || product.isActive === false) throw notFound('Headphone not found');

  const user = await User.findById(req.user._id);
  if (!user) throw notFound('Account not found');
  const exists = user.wishlist.some((id) => String(id) === String(productId));
  if (exists) user.wishlist = user.wishlist.filter((id) => String(id) !== String(productId));
  else user.wishlist.push(product._id);
  await user.save();

  return ok(res, exists ? 'Removed from wishlist' : 'Added to wishlist', {
    added: !exists,
    wishlist: user.wishlist.map(String),
  });
}

/** DELETE /api/users/wishlist/:productId */
export async function removeWishlistItem(req, res) {
  const { productId } = req.params;
  const user = await User.findById(req.user._id);
  if (!user) throw notFound('Account not found');
  user.wishlist = user.wishlist.filter((id) => String(id) !== String(productId));
  await user.save();
  return ok(res, 'Removed from wishlist', { wishlist: user.wishlist.map(String) });
}

export default {
  listAddresses,
  addAddress,
  updateAddress,
  deleteAddress,
  listWishlist,
  toggleWishlist,
  removeWishlistItem,
};
