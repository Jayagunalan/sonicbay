import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import EmptyState from '../components/EmptyState';
import Icon from '../components/Icon';
import Modal from '../components/Modal';
import PhoneInput from '../components/PhoneInput';
import ProductImage from '../components/ProductImage';
import Toast from '../components/Toast';
import { useAuth } from '../context/AuthContext';
import { useCart } from '../context/CartContext';
import { useCatalog } from '../context/CatalogContext';
import { DELIVERY_OPTIONS, PAYMENT_METHODS } from '../data/mockData';
import { createOrder, fetchAddresses, saveAddress } from '../services/api';
import { formatPrice } from '../utils/formatters';
import { INDIAN_MOBILE_ERROR, isValidIndianMobile, toNationalDigits } from '../utils/phone';
import { productImage } from '../utils/images';

const emptyAddress = { name: '', line1: '', city: '', state: 'KA', zip: '', phone: '' };

export default function CheckoutPage() {
  const navigate = useNavigate();
  const { user, isCustomer, adminUser } = useAuth();
  const { items, itemCount, coupon, totalsFor, clearCart } = useCart();
  const { refresh: refreshCatalog } = useCatalog();

  const [addresses, setAddresses] = useState([]);
  const [addressId, setAddressId] = useState('');
  const [deliveryId, setDeliveryId] = useState(DELIVERY_OPTIONS[0].id);
  const [payment, setPayment] = useState(PAYMENT_METHODS[0]);
  const [modalOpen, setModalOpen] = useState(false);
  const [newAddress, setNewAddress] = useState(emptyAddress);
  const [addressError, setAddressError] = useState('');
  const [phoneError, setPhoneError] = useState('');
  const [savingAddress, setSavingAddress] = useState(false);
  const [orderError, setOrderError] = useState('');
  const [placing, setPlacing] = useState(false);
  const [toast, setToast] = useState('');

  const openAddressModal = () => {
    setAddressError('');
    setPhoneError('');
    setNewAddress((prev) => ({
      ...emptyAddress,
      ...prev,
      name: prev.name || user?.name || '',
      phone: toNationalDigits(prev.phone || user?.phone || ''),
    }));
    setModalOpen(true);
  };

  useEffect(() => {
    if (!user) return undefined;
    let alive = true;
    fetchAddresses(user.id)
      .then((list) => {
        if (!alive) return;
        const safeList = Array.isArray(list) ? list : [];
        setAddresses(safeList);
        const preferred = safeList.find((addr) => addr.isDefault) || safeList[0];
        setAddressId(preferred?.id || '');
      })
      .catch(() => {
        if (!alive) return;
        setAddresses([]);
        setAddressId('');
      });
    return () => {
      alive = false;
    };
  }, [user]);

  const delivery = DELIVERY_OPTIONS.find((option) => option.id === deliveryId) || DELIVERY_OPTIONS[0];
  const baseTotals = totalsFor(0);
  const feeFor = (option) =>
    option.freeOver && baseTotals.net >= option.freeOver ? 0 : option.cost;
  const deliveryFee = feeFor(delivery);
  const totals = totalsFor(deliveryFee);
  const selectedAddress = addresses.find((address) => address.id === addressId);

  if (!isCustomer || !user) {
    return (
      <main className="page">
        <EmptyState
          icon="user"
          title="Sign in to check out"
          text={
            adminUser
              ? 'You are signed in to the Admin Portal. Sign in with a customer account on the login page to place an order.'
              : 'Your cart is saved. Sign in with a customer account to pick a delivery address and place the order.'
          }
          action={
            <Link to="/login?redirect=/checkout" className="btn btn--primary">
              Sign In
            </Link>
          }
        />
      </main>
    );
  }

  if (items.length === 0) {
    return (
      <main className="page">
        <EmptyState
          icon="cart"
          title="There is nothing to check out"
          text="Add headphones to your cart, then return to checkout."
          action={
            <Link to="/headphones" className="btn btn--primary">
              Browse Headphones
            </Link>
          }
        />
      </main>
    );
  }

  const addAddress = async (event) => {
    event.preventDefault();
    const trimmed = (value) => String(value ?? '').trim();
    if (
      !trimmed(newAddress.name) ||
      !trimmed(newAddress.line1) ||
      !trimmed(newAddress.city) ||
      !trimmed(newAddress.state) ||
      !trimmed(newAddress.zip)
    ) {
      setAddressError('Name, street, city, state and PIN/ZIP code are required');
      return;
    }
    if (newAddress.phone && !isValidIndianMobile(newAddress.phone)) {
      setPhoneError(INDIAN_MOBILE_ERROR);
      return;
    }
    setSavingAddress(true);
    setAddressError('');
    setPhoneError('');
    try {
      const data = await saveAddress(user.id, newAddress);
      const list = Array.isArray(data) ? data : [];
      const street = trimmed(newAddress.line1);
      setAddresses(list);
      setAddressId(
        list.find((address) => address.line1 === street)?.id ||
          list[list.length - 1]?.id ||
          list[0]?.id ||
          '',
      );
      setNewAddress(emptyAddress);
      setOrderError('');
      setPhoneError('');
      setModalOpen(false);
      setToast('Shipping address saved');
    } catch (err) {
      setAddressError(err.message || 'Could not save address');
    } finally {
      setSavingAddress(false);
    }
  };

  const placeOrder = async () => {
    setOrderError('');
    if (!isCustomer || !user) {
      setOrderError('Sign in with a customer account to place an order.');
      return;
    }
    if (!selectedAddress) {
      setOrderError('Add a shipping address first to place your order.');
      setToast('Add a shipping address to continue');
      openAddressModal();
      return;
    }
    const qtyByProduct = items.reduce((map, line) => {
      map.set(line.productId, (map.get(line.productId) || 0) + line.qty);
      return map;
    }, new Map());
    const outOfStock = items.find(
      (line) => line.stock <= 0 || (qtyByProduct.get(line.productId) || 0) > line.stock,
    );
    if (outOfStock) {
      const msg = `${outOfStock.product.name} exceeds available stock`;
      setOrderError(msg);
      setToast(msg);
      return;
    }
    setPlacing(true);
    try {
      const order = await createOrder({
        userId: user.id,
        customerName: user.name,
        email: user.email,
        items: items.map((line) => ({
          productId: line.productId,
          title: line.title,
          brand: line.brand,
          image: line.image,
          sku: line.sku,
          price: line.unitPrice,
          qty: line.qty,
          color: line.color,
          connection: line.connection,
        })),
        subtotal: totals.subtotal,
        discount: totals.discount,
        shipping: totals.shipping,
        tax: totals.tax,
        total: totals.total,
        payment,
        deliverySpeed: delivery.label,
        address: selectedAddress,
        coupon: coupon?.code || '',
      });
      clearCart();
      refreshCatalog();
      navigate(`/orders?placed=${order.id}`);
    } catch (err) {
      setOrderError(err.message || 'Could not place order');
      setToast(err.message || 'Could not place order');
    } finally {
      setPlacing(false);
    }
  };

  return (
    <main className="page">
      <div className="cart-layout">
        <div className="cart-main">
          <section className="panel" aria-label="Checkout items">
            <div className="panel__head">
              <h1>Checkout ({itemCount} {itemCount === 1 ? 'item' : 'items'})</h1>
              <Link to="/cart" className="panel__note link">
                Edit cart
              </Link>
            </div>
            {items.map((line) => (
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
                    Qty: {line.qty} • {line.color} • {line.connection}
                  </p>
                </div>
              </div>
            ))}
          </section>

          <section className="panel" aria-label="Checkout details">
            <div className="panel__head">
              <h2>Checkout &amp; Delivery</h2>
            </div>

            <div className="checkout-step">
              <div className="checkout-step__head">
                <h3>1. Shipping Address</h3>
                <button type="button" className="link-action" onClick={openAddressModal}>
                  + Add new address
                </button>
              </div>
              {addresses.length === 0 ? (
                <div className="alert" role="status" style={{ alignItems: 'center', justifyContent: 'space-between' }}>
                  <div>
                    <strong>Shipping address required</strong>
                    <span>Add a delivery address before placing your order.</span>
                  </div>
                  <button type="button" className="btn btn--primary btn--sm" onClick={openAddressModal}>
                    + Add Address
                  </button>
                </div>
              ) : (
                addresses.map((address) => (
                  <label
                    key={address.id}
                    className={`radio-card${addressId === address.id ? ' radio-card--active' : ''}`}
                  >
                    <span className="radio-card__left">
                      <input
                        type="radio"
                        name="address"
                        checked={addressId === address.id}
                        onChange={() => setAddressId(address.id)}
                      />
                      <span>
                        <span className="radio-card__title">
                          {address.label || address.name} {address.isDefault ? '(Default)' : ''}
                        </span>
                        <span className="radio-card__text">
                          {address.line1}, {address.city}, {address.state} {address.zip}
                          {address.phone ? ` • ${address.phone}` : ''}
                        </span>
                      </span>
                    </span>
                  </label>
                ))
              )}
            </div>

            <div className="checkout-step">
              <div className="checkout-step__head">
                <h3>2. Delivery Speed</h3>
              </div>
              <div className="radio-grid">
                {DELIVERY_OPTIONS.map((option) => (
                  <label
                    key={option.id}
                    className={`radio-card${deliveryId === option.id ? ' radio-card--active' : ''}`}
                  >
                    <span className="radio-card__left">
                      <input
                        type="radio"
                        name="delivery"
                        checked={deliveryId === option.id}
                        onChange={() => setDeliveryId(option.id)}
                      />
                      <span>
                        <span className="radio-card__title">{option.label}</span>
                        <span
                          className="radio-card__text"
                          style={{ color: feeFor(option) === 0 ? 'var(--in-stock)' : undefined }}
                        >
                          {option.eta}
                        </span>
                      </span>
                    </span>
                    <span className="label-md tabular">
                      {feeFor(option) === 0 ? 'FREE' : formatPrice(feeFor(option))}
                    </span>
                  </label>
                ))}
              </div>
            </div>

            <div className="checkout-step">
              <div className="checkout-step__head">
                <h3>3. Payment Method</h3>
              </div>
              <div className="radio-grid radio-grid--3">
                {PAYMENT_METHODS.map((method) => (
                  <label
                    key={method}
                    className={`radio-card${payment === method ? ' radio-card--active' : ''}`}
                  >
                    <span className="radio-card__left">
                      <input
                        type="radio"
                        name="payment"
                        checked={payment === method}
                        onChange={() => setPayment(method)}
                      />
                      <span className="radio-card__title">{method}</span>
                    </span>
                  </label>
                ))}
              </div>
            </div>
          </section>
        </div>

        <aside className="summary" aria-label="Order summary">
          <h2>Order Summary</h2>
          <div className="summary__rows">
            <div className="summary__row">
              <span>Items ({itemCount}):</span>
              <span>{formatPrice(totals.subtotal)}</span>
            </div>
            {totals.discount > 0 && (
              <div className="summary__row summary__row--discount">
                <span>Promo ({coupon?.code} -{coupon?.percent}%):</span>
                <span>-{formatPrice(totals.discount)}</span>
              </div>
            )}
            <div className="summary__row">
              <span>{delivery.label}:</span>
              <span>{deliveryFee === 0 ? 'FREE' : formatPrice(deliveryFee)}</span>
            </div>
            <div className="summary__row">
              <span>GST (18%):</span>
              <span>{formatPrice(totals.tax)}</span>
            </div>
          </div>

          <div className="summary__total">
            <span>Order Total:</span>
            <strong>{formatPrice(totals.total)}</strong>
          </div>

          <p className="body-sm" role="status" style={{ marginBottom: 10 }}>
            <strong>Ordering as:</strong> {user.name} ({user.email})
          </p>

          <button
            type="button"
            className="btn btn--secondary btn--block btn--lg"
            onClick={placeOrder}
            disabled={placing}
          >
            {placing ? 'Placing order…' : `Place Order (${formatPrice(totals.total)})`}
          </button>
          {orderError && (
            <p className="field__error" role="alert" style={{ marginTop: 8 }}>
              {orderError}
            </p>
          )}

          <p className="summary__fine">
            By placing your order, you agree to SonicBay&apos;s 30-day headphone return policy. All amounts are in
            INR (₹).
          </p>
          <div className="summary__fine" style={{ display: 'flex', justifyContent: 'center', gap: 16 }}>
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
              <Icon name="card" size={13} /> Secure payment
            </span>
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
              <Icon name="shield" size={13} /> 1-year warranty
            </span>
          </div>
        </aside>
      </div>

      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title="Add New Shipping Address"
      >
        <form onSubmit={addAddress} style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          <input
            className="input"
            placeholder="Full name"
            value={newAddress.name}
            onChange={(event) => setNewAddress({ ...newAddress, name: event.target.value })}
          />
          <input
            className="input"
            placeholder="Street address & Apt"
            value={newAddress.line1}
            onChange={(event) => setNewAddress({ ...newAddress, line1: event.target.value })}
          />
          <div className="filter-price">
            <input
              className="input"
              placeholder="City"
              value={newAddress.city}
              onChange={(event) => setNewAddress({ ...newAddress, city: event.target.value })}
            />
            <input
              className="input"
              placeholder="State (e.g. KA, TN)"
              value={newAddress.state}
              onChange={(event) => setNewAddress({ ...newAddress, state: event.target.value })}
            />
          </div>
          <div className="filter-price">
            <input
              className="input"
              placeholder="PIN / ZIP Code"
              maxLength={10}
              value={newAddress.zip}
              onChange={(event) => setNewAddress({ ...newAddress, zip: event.target.value })}
            />
            <div className="field">
              <PhoneInput
                value={newAddress.phone}
                ariaLabel="Mobile Number (optional)"
                onChange={(digits) => {
                  setNewAddress((prev) => ({ ...prev, phone: digits }));
                  if (phoneError) setPhoneError('');
                }}
                onBlur={(digits) => {
                  if (digits && !isValidIndianMobile(digits)) setPhoneError(INDIAN_MOBILE_ERROR);
                  else setPhoneError('');
                }}
                error={phoneError}
              />
            </div>
          </div>
          {addressError && <p className="field__error">{addressError}</p>}
          <button type="submit" className="btn btn--primary btn--block" disabled={savingAddress}>
            {savingAddress ? 'Saving…' : 'Save Address'}
          </button>
        </form>
      </Modal>

      <Toast message={toast} onClose={() => setToast('')} />
    </main>
  );
}
