import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import EmptyState from '../components/EmptyState';
import Icon from '../components/Icon';
import ProductImage from '../components/ProductImage';
import QtyStepper from '../components/QtyStepper';
import Toast from '../components/Toast';
import { useCart } from '../context/CartContext';
import { FREE_SHIPPING_THRESHOLD } from '../data/mockData';
import { validateCoupon } from '../services/api';
import { formatNumber, formatPrice, stockTone } from '../utils/formatters';
import { productImage } from '../utils/images';

export default function CartPage() {
  const navigate = useNavigate();
  const {
    items,
    savedItems,
    itemCount,
    subtotal,
    discount,
    tax,
    shipping,
    total,
    coupon,
    updateQty,
    removeItem,
    saveForLater,
    moveToCart,
    removeSaved,
    applyCoupon,
    removeCoupon,
  } = useCart();
  const [code, setCode] = useState('');
  const [couponError, setCouponError] = useState('');
  const [couponBusy, setCouponBusy] = useState(false);
  const [toast, setToast] = useState('');

  const applyCode = async (event) => {
    event.preventDefault();
    setCouponError('');
    setCouponBusy(true);
    try {
      const valid = await validateCoupon(code, subtotal);
      applyCoupon(valid);
      setCode('');
      const desc =
        valid.type === 'flat'
          ? `${formatPrice(valid.value)} off`
          : `${valid.percent}% off${valid.maxDiscount ? ` (up to ${formatPrice(valid.maxDiscount)})` : ''}`;
      setToast(`${valid.code} applied — ${desc}`);
    } catch (err) {
      setCouponError(err.message);
    } finally {
      setCouponBusy(false);
    }
  };

  if (items.length === 0) {
    return (
      <main className="page">
        <EmptyState
          icon="cart"
          title="Your cart is empty"
          text="Add a pair of headphones to start an order. Saved items stay in your session."
          action={
            <Link to="/headphones" className="btn btn--primary">
              Browse Headphones
            </Link>
          }
        />
        {savedItems.length > 0 && (
          <section className="panel">
            <div className="panel__head">
              <h2>Saved for later ({savedItems.length})</h2>
            </div>
            {savedItems.map((line) => (
              <div className="cart-item" key={`${line.productId}-${line.color}-${line.connection}`}>
                <ProductImage src={productImage(line)} alt={line.title} />
                <div className="cart-item__body">
                  <Link to={`/product/${line.productId}`} className="cart-item__title">
                    {line.title}
                  </Link>
                  <p className="cart-item__meta">
                    Color: {line.color} • Edition: {line.connection} • Qty: {line.qty}
                  </p>
                  <div className="cart-item__actions">
                    <button
                      type="button"
                      className="link-action"
                      onClick={() => moveToCart(line.productId, line.color, line.connection)}
                    >
                      Move to cart
                    </button>
                    <button
                      type="button"
                      className="link-action"
                      onClick={() => {
                        removeSaved(line.productId, line.color, line.connection);
                        setToast('Removed from saved items');
                      }}
                    >
                      Remove
                    </button>
                  </div>
                </div>
                <span className="cart-item__price">{formatPrice(line.lineTotal)}</span>
              </div>
            ))}
          </section>
        )}
        <Toast message={toast} onClose={() => setToast('')} />
      </main>
    );
  }

  return (
    <main className="page">
      <div className="cart-layout">
        <div className="cart-main">
          <section className="panel" aria-label="Shopping cart">
            <div className="panel__head">
              <h1>Shopping Cart ({itemCount} {itemCount === 1 ? 'item' : 'items'})</h1>
              <span className="panel__note">Prices &amp; stock verified in real time</span>
            </div>

            {items.map((line) => {
              const tone = stockTone(line.stock);
              return (
                <div className="cart-item" key={`${line.productId}-${line.color}-${line.connection}`}>
                  <ProductImage src={productImage(line)} alt={line.title} />
                  <div className="cart-item__body">
                    <div className="cart-item__top">
                      <Link to={`/product/${line.productId}`} className="cart-item__title">
                        {line.title}
                      </Link>
                      <span className="cart-item__price">{formatPrice(line.lineTotal)}</span>
                    </div>
                    <p className="cart-item__meta">
                      Color: {line.color} • Edition: {line.connection} • Unit price:{' '}
                      {formatPrice(line.unitPrice)} each
                    </p>
                    {tone === 'low' && (
                      <p className="label-md tabular" style={{ color: 'var(--discount)' }}>
                        Real-time stock warning: Only {line.stock} left in warehouse
                      </p>
                    )}
                    {tone === 'out' && (
                      <p className="label-md tabular" style={{ color: 'var(--discount)' }}>
                        Out of stock — remove this line to place the order
                      </p>
                    )}
                    {tone === 'ok' && (
                      <p className="label-md tabular" style={{ color: 'var(--in-stock)' }}>
                        In Stock ({line.stock} available)
                      </p>
                    )}

                    <div className="cart-item__actions">
                      <QtyStepper
                        value={line.qty}
                        min={1}
                        max={Math.max(1, line.stock)}
                        onChange={(next) => updateQty(line.productId, line.color, line.connection, next)}
                        label={`Quantity for ${line.product?.name}`}
                      />
                      <button
                        type="button"
                        className="link-action"
                        onClick={() => {
                          removeItem(line.productId, line.color, line.connection);
                          setToast('Item removed from cart');
                        }}
                      >
                        Remove
                      </button>
                      <span className="cart-item__divider">|</span>
                      <button
                        type="button"
                        className="link-action"
                        onClick={() => {
                          saveForLater(line.productId, line.color, line.connection);
                          setToast('Saved for later');
                        }}
                      >
                        Save for later
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}

            <div style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: 10 }}>
              <Link to="/headphones" className="btn btn--ghost btn--sm">
                <Icon name="chevron-left" size={13} /> Continue Shopping
              </Link>
              <span className="body-sm muted">
                {itemCount} {itemCount === 1 ? 'unit' : 'units'} • Free returns within 30 days
              </span>
            </div>
          </section>

          {savedItems.length > 0 && (
            <section className="panel" aria-label="Saved for later">
              <div className="panel__head">
                <h2>Saved for later ({savedItems.length})</h2>
                <span className="panel__note">Not included in the total</span>
              </div>
              {savedItems.map((line) => (
                <div className="cart-item" key={`${line.productId}-${line.color}-${line.connection}`}>
                  <ProductImage src={productImage(line)} alt={line.title} />
                  <div className="cart-item__body">
                    <Link to={`/product/${line.productId}`} className="cart-item__title">
                      {line.title}
                    </Link>
                    <p className="cart-item__meta">
                      Color: {line.color} • Edition: {line.connection} • Qty: {line.qty}
                    </p>
                    <div className="cart-item__actions">
                      <button
                        type="button"
                        className="link-action"
                        onClick={() => {
                          moveToCart(line.productId, line.color, line.connection);
                          setToast('Moved to cart');
                        }}
                      >
                        Move to cart
                      </button>
                      <button
                        type="button"
                        className="link-action"
                        onClick={() => {
                          removeSaved(line.productId, line.color, line.connection);
                          setToast('Removed from saved items');
                        }}
                      >
                        Remove
                      </button>
                    </div>
                  </div>
                  <span className="cart-item__price">{formatPrice(line.lineTotal)}</span>
                </div>
              ))}
            </section>
          )}
        </div>

        <aside className="summary" aria-label="Order summary">
          <h2>Order Summary</h2>

          {coupon ? (
            <div className="alert alert--success" style={{ alignItems: 'center' }}>
              <Icon name="tag" size={16} />
              <div style={{ flex: 1 }}>
                <strong>{coupon.code}</strong>
                <span>
                  {coupon.type === 'flat'
                    ? `${formatPrice(coupon.value)} off applied`
                    : `${coupon.percent}% off${coupon.maxDiscount ? ` (max ${formatPrice(coupon.maxDiscount)})` : ''} applied`}
                </span>
              </div>
              <button
                type="button"
                className="link-action"
                onClick={() => {
                  removeCoupon();
                  setToast('Promo removed');
                }}
              >
                Remove
              </button>
            </div>
          ) : (
            <form className="summary__coupon" onSubmit={applyCode}>
              <input
                className="input input--mono"
                type="text"
                placeholder="Promo code (AUDIO10)"
                aria-label="Promo code"
                value={code}
                onChange={(event) => setCode(event.target.value)}
              />
              <button type="submit" className="btn btn--ghost btn--sm" disabled={couponBusy}>
                {couponBusy ? '…' : 'Apply'}
              </button>
            </form>
          )}
          {couponError && <p className="field__error">{couponError}</p>}

          <div className="summary__rows">
            <div className="summary__row">
              <span>Items ({itemCount}):</span>
              <span>{formatPrice(subtotal)}</span>
            </div>
            {discount > 0 && (
              <div className="summary__row summary__row--discount">
                <span>Promo ({coupon?.code} -{coupon?.percent}%):</span>
                <span>-{formatPrice(discount)}</span>
              </div>
            )}
            <div className="summary__row">
              <span>Shipping &amp; handling:</span>
              <span>{shipping === 0 ? 'FREE' : formatPrice(shipping)}</span>
            </div>
            <div className="summary__row">
              <span>GST (18%):</span>
              <span>{formatPrice(tax)}</span>
            </div>
          </div>

          <p className="summary__fine" style={{ textAlign: 'left' }}>
            {shipping === 0
              ? `Free delivery unlocked on orders over ${formatPrice(FREE_SHIPPING_THRESHOLD)}.`
              : `Add ${formatPrice(FREE_SHIPPING_THRESHOLD - Math.max(0, subtotal - discount))} more for free delivery.`}
          </p>

          <div className="summary__total">
            <span>Order Total:</span>
            <strong>{formatPrice(total)}</strong>
          </div>

          <button type="button" className="btn btn--secondary btn--block btn--lg" onClick={() => navigate('/checkout')}>
            Proceed to Checkout
          </button>

          <p className="summary__fine">
            By placing your order, you agree to SonicBay&apos;s 30-day headphone return policy.
          </p>
          <p className="summary__fine tabular">
            {formatNumber(itemCount)} units • Est. delivery tomorrow by 8 PM
          </p>
        </aside>
      </div>

      <Toast message={toast} onClose={() => setToast('')} />
    </main>
  );
}
