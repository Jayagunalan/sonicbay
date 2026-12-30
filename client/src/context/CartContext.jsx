import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { useCatalog } from './CatalogContext';
import { useAuth } from './AuthContext';
import { FREE_SHIPPING_THRESHOLD, STANDARD_SHIPPING, TAX_RATE } from '../data/mockData';
import {
  USE_MOCK,
  addCartItem,
  clearCartRemote,
  fetchCart,
  fetchWishlist,
  removeCartItem,
  toggleWishlistRemote,
  updateCartItem,
} from '../services/api';
import { productImage } from '../utils/images';

const CartContext = createContext(null);
/* Key version bump so old-currency carts are not reused after the INR migration. */
const CART_KEY = 'sb_cart_inr_v2';
const OBJECT_ID_RE = /^[0-9a-f]{24}$/i;

const EMPTY_STATE = { items: [], saved: [], wishlist: [], coupon: null };

const SEED = {
  items: [
    {
      productId: 'hp-001',
      qty: 1,
      color: 'Matte Black',
      connection: 'Bluetooth 5.3 + 3.5mm',
    },
    {
      productId: 'hp-004',
      qty: 2,
      color: 'Silver',
      connection: '3.5mm Braided',
    },
  ],
  saved: [],
  wishlist: ['hp-003', 'hp-007'],
  coupon: null,
};

function defaultState() {
  return USE_MOCK ? SEED : EMPTY_STATE;
}

function loadCart() {
  try {
    const raw = window.localStorage.getItem(CART_KEY);
    if (!raw) return defaultState();
    const parsed = JSON.parse(raw);
    return {
      items: Array.isArray(parsed.items) ? parsed.items : [],
      saved: Array.isArray(parsed.saved) ? parsed.saved : [],
      wishlist: Array.isArray(parsed.wishlist) ? parsed.wishlist : [],
      coupon: parsed.coupon || null,
    };
  } catch {
    return defaultState();
  }
}

/* Guards the one-time guest-cart merge so StrictMode cannot double quantities. */
let guestMergedFor = '';

/** Server cart line -> local cart line (keeps the Mongo item id for updates). */
const remoteLines = (cart) =>
  (cart?.items || []).map((line) => ({
    itemId: line.itemId,
    productId: line.productId,
    qty: line.qty,
    color: line.color,
    connection: line.connection,
  }));

function connectionDelta(product, connection) {
  if (!product || !Array.isArray(product.connections)) return 0;
  const match = product.connections.find((c) => c.label === connection);
  return match ? Number(match.delta) || 0 : 0;
}

/** Mirrors `server/utils/pricing.js:couponDiscount` so storefront totals match MongoDB exactly. */
export function computeCouponDiscount(coupon, subtotal) {
  if (!coupon || subtotal <= 0) return 0;
  if (coupon.minOrderAmount && subtotal < Number(coupon.minOrderAmount)) return 0;
  let discount =
    coupon.type === 'flat'
      ? Number(coupon.value) || 0
      : Math.round((subtotal * (Number(coupon.percent ?? coupon.value) || 0)) / 100);
  if (coupon.maxDiscount !== null && coupon.maxDiscount !== undefined) {
    discount = Math.min(discount, Math.max(0, Number(coupon.maxDiscount) || 0));
  }
  return Math.max(0, Math.min(Math.round(discount), subtotal));
}

const sameLine = (a, productId, color, connection) =>
  a.productId === productId &&
  (color === undefined || a.color === color) &&
  (connection === undefined || a.connection === connection);

export function CartProvider({ children }) {
  const { getProduct, products } = useCatalog();
  const { user } = useAuth();
  const isRemote = !USE_MOCK && Boolean(user);
  const [state, setState] = useState(loadCart);
  const stateRef = useRef(state);
  stateRef.current = state;
  const prevUserIdRef = useRef(user?.id || '');

  /* Reset private cart/wishlist/saved/coupon when signing out so nothing leaks to a guest session. */
  useEffect(() => {
    const prevId = prevUserIdRef.current;
    const nextId = user?.id || '';
    prevUserIdRef.current = nextId;

    if (prevId && !nextId) {
      guestMergedFor = '';
      setState(EMPTY_STATE);
      try {
        window.localStorage.removeItem(CART_KEY);
      } catch {
        /* ignore storage errors */
      }
    } else if (prevId && nextId && prevId !== nextId) {
      guestMergedFor = '';
      setState((prev) => ({ ...prev, saved: [], coupon: null }));
    }
  }, [user?.id]);

  /* Signed-in users work from the MongoDB cart; guests keep a local cart. */
  useEffect(() => {
    if (!isRemote) return undefined;
    let alive = true;

    const load = async () => {
      const localSnapshot = loadCart();
      const [cart, wishlist] = await Promise.all([fetchCart(), fetchWishlist().catch(() => [])]);
      let resolved = cart;
      let resolvedWishlist = (wishlist || []).map((product) =>
        typeof product === 'string' ? product : product.id,
      );

      /* Push any guest cart lines built before sign-in into the user's server cart once. */
      const guestLines = (localSnapshot.items || []).filter(
        (line) => !line.itemId && OBJECT_ID_RE.test(String(line.productId)),
      );
      const guestWishlist = (localSnapshot.wishlist || []).filter(
        (id) => OBJECT_ID_RE.test(String(id)) && !resolvedWishlist.includes(String(id)),
      );

      if ((guestLines.length || guestWishlist.length) && guestMergedFor !== user.id) {
        guestMergedFor = user.id;
        for (const line of guestLines) {
          try {
            // eslint-disable-next-line no-await-in-loop
            resolved = await addCartItem({
              productId: line.productId,
              qty: line.qty,
              color: line.color,
              connection: line.connection,
            });
          } catch {
            /* skip products that are gone or out of stock */
          }
        }
        for (const id of guestWishlist) {
          try {
            // eslint-disable-next-line no-await-in-loop
            const toggled = await toggleWishlistRemote(id);
            if (Array.isArray(toggled?.wishlist)) resolvedWishlist = toggled.wishlist;
          } catch {
            /* skip invalid wishlist entries */
          }
        }
      }

      if (!alive) return;
      setState((prev) => ({
        ...prev,
        items: remoteLines(resolved),
        wishlist: resolvedWishlist,
      }));
    };

    load().catch(() => {});
    return () => {
      alive = false;
    };
  }, [isRemote, user?.id]);

  useEffect(() => {
    try {
      window.localStorage.setItem(CART_KEY, JSON.stringify(state));
    } catch {
      /* ignore quota errors */
    }
  }, [state]);

  const syncRemoteCart = useCallback(() => {
    if (!isRemote) return;
    fetchCart()
      .then((cart) => setState((prev) => ({ ...prev, items: remoteLines(cart) })))
      .catch(() => {});
  }, [isRemote]);

  const items = useMemo(
    () =>
      state.items
        .map((line) => {
          const product = getProduct(line.productId) || products.find((p) => p.id === line.productId);
          if (!product) return null;
          const delta = connectionDelta(product, line.connection);
          return {
            ...line,
            product,
            unitPrice: product.price + delta,
            lineTotal: (product.price + delta) * line.qty,
            stock: product.stock,
            image: productImage(product),
            title: product.title,
            brand: product.brand,
            sku: product.sku,
          };
        })
        .filter(Boolean),
    [state.items, getProduct, products],
  );

  const savedItems = useMemo(
    () =>
      state.saved
        .map((line) => {
          const product = getProduct(line.productId);
          if (!product) return null;
          const delta = connectionDelta(product, line.connection);
          const unitPrice = product.price + delta;
          return {
            ...line,
            product,
            unitPrice,
            lineTotal: unitPrice * (Number(line.qty) || 1),
            image: productImage(product),
            title: product.title,
          };
        })
        .filter(Boolean),
    [state.saved, getProduct],
  );

  const wishlistProducts = useMemo(
    () => state.wishlist.map((id) => getProduct(id)).filter(Boolean),
    [state.wishlist, getProduct],
  );

  const addItem = useCallback(
    (product, options = {}) => {
      if (!product) return { ok: false, message: 'Headphone not found' };
      const qty = Math.max(1, Number(options.qty) || 1);
      const color = options.color || (product.colors?.[0]?.name ?? 'Standard');
      const connection = options.connection || (product.connections?.[0]?.label ?? 'Standard');

      if (product.stock <= 0) {
        return { ok: false, message: `${product.name} is out of stock` };
      }

      const currentItems = stateRef.current.items;
      const totalForProduct = currentItems
        .filter((line) => line.productId === product.id)
        .reduce((sum, line) => sum + (Number(line.qty) || 0), 0);
      const remaining = product.stock - totalForProduct;

      if (remaining <= 0) {
        return { ok: false, message: `Only ${product.stock} unit${product.stock === 1 ? '' : 's'} in stock` };
      }

      const addQty = Math.min(qty, remaining);

      if (isRemote) {
        addCartItem({ productId: product.id, qty: addQty, color, connection })
          .then((cart) => setState((prev) => ({ ...prev, items: remoteLines(cart) })))
          .catch(() => syncRemoteCart());
      }

      setState((prev) => {
        const existing = prev.items.find((line) => sameLine(line, product.id, color, connection));
        if (existing) {
          return {
            ...prev,
            items: prev.items.map((line) =>
              line === existing ? { ...line, qty: existing.qty + addQty } : line,
            ),
          };
        }
        return {
          ...prev,
          items: [...prev.items, { productId: product.id, qty: addQty, color, connection }],
        };
      });

      return { ok: true, message: `${product.name} added to cart` };
    },
    [isRemote, syncRemoteCart],
  );

  const updateQty = useCallback(
    (productId, color, connection, nextQty) => {
      const target = stateRef.current.items.find((line) => sameLine(line, productId, color, connection));
      const product = getProduct(productId);
      const otherVariantsQty = stateRef.current.items
        .filter((line) => line.productId === productId && line !== target)
        .reduce((sum, line) => sum + (Number(line.qty) || 0), 0);
      const max = product ? Math.max(1, product.stock - otherVariantsQty) : 99;
      const clamped = Math.min(max, Math.max(1, Number(nextQty) || 1));

      if (isRemote && target?.itemId) {
        updateCartItem(target.itemId, clamped)
          .then((cart) => setState((prev) => ({ ...prev, items: remoteLines(cart) })))
          .catch(() => syncRemoteCart());
      }
      setState((prev) => ({
        ...prev,
        items: prev.items.map((line) =>
          sameLine(line, productId, color, connection) ? { ...line, qty: clamped } : line,
        ),
      }));
    },
    [getProduct, isRemote, syncRemoteCart],
  );

  const removeItem = useCallback(
    (productId, color, connection) => {
      const target = stateRef.current.items.find((line) => sameLine(line, productId, color, connection));
      if (isRemote && target?.itemId) {
        removeCartItem(target.itemId)
          .then((cart) => setState((prev) => ({ ...prev, items: remoteLines(cart) })))
          .catch(() => syncRemoteCart());
      }
      setState((prev) => ({
        ...prev,
        items: prev.items.filter((line) => !sameLine(line, productId, color, connection)),
      }));
    },
    [isRemote, syncRemoteCart],
  );

  const saveForLater = useCallback(
    (productId, color, connection) => {
      const target = stateRef.current.items.find((line) => sameLine(line, productId, color, connection));
      if (isRemote && target?.itemId) {
        removeCartItem(target.itemId).catch(() => syncRemoteCart());
      }
      setState((prev) => {
        const line = prev.items.find((item) => sameLine(item, productId, color, connection));
        if (!line) return prev;
        const { itemId: _dropId, ...savedLine } = line;
        return {
          ...prev,
          items: prev.items.filter((item) => item !== line),
          saved: [
            ...prev.saved.filter((item) => !sameLine(item, productId, color, connection)),
            savedLine,
          ],
        };
      });
    },
    [isRemote, syncRemoteCart],
  );

  const moveToCart = useCallback(
    (productId, color, connection) => {
      const saved = stateRef.current.saved.find((item) => sameLine(item, productId, color, connection));
      if (!saved) return;
      const product = getProduct(saved.productId);
      const maxStock = product ? Math.max(0, product.stock) : 99;
      if (maxStock <= 0) return;

      if (isRemote) {
        addCartItem({
          productId: saved.productId,
          qty: Math.min(saved.qty, maxStock),
          color: saved.color,
          connection: saved.connection,
        })
          .then((cart) => setState((prev) => ({ ...prev, items: remoteLines(cart) })))
          .catch(() => syncRemoteCart());
      }
      setState((prev) => {
        const line = prev.saved.find((item) => sameLine(item, productId, color, connection));
        if (!line) return prev;
        const { itemId: _dropId, ...cleanLine } = line;
        const existing = prev.items.find((item) =>
          sameLine(item, cleanLine.productId, cleanLine.color, cleanLine.connection),
        );
        return {
          ...prev,
          saved: prev.saved.filter((item) => item !== line),
          items: existing
            ? prev.items.map((item) =>
                item === existing
                  ? { ...item, qty: Math.min(maxStock, item.qty + cleanLine.qty) }
                  : item,
              )
            : [...prev.items, { ...cleanLine, qty: Math.min(maxStock, cleanLine.qty) }],
        };
      });
    },
    [getProduct, isRemote, syncRemoteCart],
  );

  const removeSaved = useCallback((productId, color, connection) => {
    setState((prev) => ({
      ...prev,
      saved: prev.saved.filter((item) => !sameLine(item, productId, color, connection)),
    }));
  }, []);

  const toggleWishlist = useCallback(
    (productId) => {
      const exists = stateRef.current.wishlist.includes(productId);
      if (isRemote) {
        toggleWishlistRemote(productId)
          .then((result) =>
            setState((prev) => ({
              ...prev,
              wishlist: Array.isArray(result?.wishlist) ? result.wishlist : prev.wishlist,
            })),
          )
          .catch(() => {
            fetchWishlist()
              .then((list) =>
                setState((prev) => ({
                  ...prev,
                  wishlist: (list || []).map((p) => (typeof p === 'string' ? p : p.id)),
                })),
              )
              .catch(() => {});
          });
      }
      setState((prev) => {
        const currentlySaved = prev.wishlist.includes(productId);
        return {
          ...prev,
          wishlist: currentlySaved
            ? prev.wishlist.filter((id) => id !== productId)
            : [productId, ...prev.wishlist],
        };
      });
      return !exists;
    },
    [isRemote],
  );

  const isWishlisted = useCallback(
    (productId) => state.wishlist.includes(productId),
    [state.wishlist],
  );

  const clearCart = useCallback(() => {
    if (isRemote) clearCartRemote().catch(() => {});
    setState((prev) => ({ ...prev, items: [], coupon: null }));
  }, [isRemote]);

  const applyCoupon = useCallback((coupon) => {
    setState((prev) => ({ ...prev, coupon }));
  }, []);

  const removeCoupon = useCallback(() => {
    setState((prev) => ({ ...prev, coupon: null }));
  }, []);

  const subtotal = useMemo(
    () => items.reduce((sum, line) => sum + line.lineTotal, 0),
    [items],
  );
  const discount = useMemo(
    () => computeCouponDiscount(state.coupon, subtotal),
    [state.coupon, subtotal],
  );
  const taxable = Math.max(0, subtotal - discount);
  const tax = useMemo(() => Math.round(taxable * TAX_RATE), [taxable]);
  const shipping = taxable >= FREE_SHIPPING_THRESHOLD ? 0 : STANDARD_SHIPPING;
  const total = taxable + tax + shipping;
  const itemCount = useMemo(() => items.reduce((sum, line) => sum + line.qty, 0), [items]);
  const wishlistCount = products.length ? wishlistProducts.length : state.wishlist.length;

  const totalsFor = useCallback(
    (deliveryCost = 0) => {
      const itemsTotal = subtotal;
      const promo = computeCouponDiscount(state.coupon, itemsTotal);
      const net = Math.max(0, itemsTotal - promo);
      const estimatedTax = Math.round(net * TAX_RATE);
      return {
        subtotal: itemsTotal,
        discount: promo,
        shipping: deliveryCost,
        tax: estimatedTax,
        total: net + estimatedTax + deliveryCost,
        net,
      };
    },
    [subtotal, state.coupon],
  );

  const value = useMemo(
    () => ({
      items,
      savedItems,
      wishlist: state.wishlist,
      wishlistProducts,
      wishlistCount,
      itemCount,
      coupon: state.coupon,
      subtotal,
      discount,
      tax,
      shipping,
      total,
      addItem,
      updateQty,
      removeItem,
      saveForLater,
      moveToCart,
      removeSaved,
      toggleWishlist,
      isWishlisted,
      clearCart,
      applyCoupon,
      removeCoupon,
      totalsFor,
    }),
    [
      items,
      savedItems,
      state.wishlist,
      wishlistProducts,
      wishlistCount,
      itemCount,
      state.coupon,
      subtotal,
      discount,
      tax,
      shipping,
      total,
      addItem,
      updateQty,
      removeItem,
      saveForLater,
      moveToCart,
      removeSaved,
      toggleWishlist,
      isWishlisted,
      clearCart,
      applyCoupon,
      removeCoupon,
      totalsFor,
    ],
  );

  return <CartContext.Provider value={value}>{children}</CartContext.Provider>;
}

export function useCart() {
  const context = useContext(CartContext);
  if (!context) throw new Error('useCart must be used inside CartProvider');
  return context;
}
