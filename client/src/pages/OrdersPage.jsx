import { useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import EmptyState from '../components/EmptyState';
import Icon from '../components/Icon';
import Modal from '../components/Modal';
import PhoneInput from '../components/PhoneInput';
import ProductImage from '../components/ProductImage';
import Toast from '../components/Toast';
import { useAuth } from '../context/AuthContext';
import { useCart } from '../context/CartContext';
import { useCatalog } from '../context/CatalogContext';
import {
  cancelOrder as cancelOrderApi,
  fetchAddresses,
  fetchOrders,
  saveAddress,
} from '../services/api';
import { productImage } from '../utils/images';
import { INDIAN_MOBILE_ERROR, isValidIndianMobile, toNationalDigits } from '../utils/phone';
import {
  ORDER_STAGES,
  formatDate,
  formatPrice,
  orderStage,
  statusTone,
} from '../utils/formatters';

const TABS = [
  { id: 'all', label: 'All Orders' },
  { id: 'processing', label: 'Processing / Shipped' },
  { id: 'delivered', label: 'Delivered' },
  { id: 'cancelled', label: 'Cancelled' },
  { id: 'addresses', label: 'Saved Addresses' },
  { id: 'wishlist', label: 'Wishlist' },
];

export default function OrdersPage() {
  const { user } = useAuth();
  const { addItem, wishlistProducts, toggleWishlist } = useCart();
  const { getProduct, refresh: refreshCatalog } = useCatalog();
  const [searchParams, setSearchParams] = useSearchParams();
  const [orders, setOrders] = useState([]);
  const [addresses, setAddresses] = useState([]);
  const [loading, setLoading] = useState(true);
  const [toast, setToast] = useState('');
  const [trackOrder, setTrackOrder] = useState(null);
  const [cancelTarget, setCancelTarget] = useState(null);
  const [cancelling, setCancelling] = useState(false);
  const [addressModal, setAddressModal] = useState(false);
  const [savingAddress, setSavingAddress] = useState(false);
  const [newAddress, setNewAddress] = useState({ name: '', line1: '', city: '', state: 'KA', zip: '', phone: '' });
  const [addressError, setAddressError] = useState('');
  const [phoneError, setPhoneError] = useState('');

  const rawTab = searchParams.get('tab') || 'all';
  const tab = TABS.some((item) => item.id === rawTab) ? rawTab : 'all';
  const placedId = searchParams.get('placed');

  useEffect(() => {
    if (!user) return undefined;
    let alive = true;
    setLoading(true);
    Promise.all([
      fetchOrders(user.id).catch(() => []),
      fetchAddresses(user.id).catch(() => []),
    ])
      .then(([orderList, addressList]) => {
        if (!alive) return;
        setOrders(Array.isArray(orderList) ? orderList : []);
        setAddresses(Array.isArray(addressList) ? addressList : []);
      })
      .finally(() => alive && setLoading(false));
    return () => {
      alive = false;
    };
  }, [user]);

  const counts = useMemo(
    () => ({
      all: orders.length,
      processing: orders.filter((order) => ['Pending', 'Processing', 'Shipped', 'Out for Delivery'].includes(order.status)).length,
      delivered: orders.filter((order) => order.status === 'Delivered').length,
      cancelled: orders.filter((order) => order.status === 'Cancelled').length,
    }),
    [orders],
  );

  const visibleOrders = useMemo(() => {
    if (tab === 'processing') {
      return orders.filter((order) => ['Pending', 'Processing', 'Shipped', 'Out for Delivery'].includes(order.status));
    }
    if (tab === 'delivered') return orders.filter((order) => order.status === 'Delivered');
    if (tab === 'cancelled') return orders.filter((order) => order.status === 'Cancelled');
    return orders;
  }, [orders, tab]);

  const buyLineAgain = (line) => {
    const product = getProduct(line.productId);
    if (!product) {
      setToast('Those headphones are unavailable');
      return;
    }
    const result = addItem(product, { qty: line.qty, color: line.color, connection: line.connection });
    setToast(result.message);
  };

  const cancel = async () => {
    if (!cancelTarget || cancelling) return;
    setCancelling(true);
    try {
      await cancelOrderApi(cancelTarget.id);
      setOrders((prev) => prev.map((order) => (order.id === cancelTarget.id ? { ...order, status: 'Cancelled' } : order)));
      refreshCatalog();
      setCancelTarget(null);
      setToast('Order cancelled — stock restored');
    } catch (err) {
      setCancelTarget(null);
      setToast(err.message);
    } finally {
      setCancelling(false);
    }
  };

  const openAddressModal = () => {
    setAddressError('');
    setPhoneError('');
    setNewAddress((prev) => ({
      name: prev.name || user?.name || '',
      line1: prev.line1 || '',
      city: prev.city || '',
      state: prev.state || 'KA',
      zip: prev.zip || '',
      phone: toNationalDigits(prev.phone || user?.phone || ''),
    }));
    setAddressModal(true);
  };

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
      setAddresses(list);
      setNewAddress({ name: '', line1: '', city: '', state: 'KA', zip: '', phone: '' });
      setAddressModal(false);
      setToast('Address saved');
    } catch (err) {
      setAddressError(err.message || 'Could not save address');
    } finally {
      setSavingAddress(false);
    }
  };

  return (
    <main className="page page--tight">
      <div className="orders-head">
        <div>
          <h1>{user ? `${user.name} — Orders & Account` : 'Orders & Account'}</h1>
          <p>
            Live order tracking &amp; account history • Updated{' '}
            {new Date().toLocaleDateString('en-IN', { month: 'short', day: '2-digit', year: 'numeric' })}
          </p>
        </div>
        <Link to="/headphones" className="btn btn--primary btn--sm">
          Continue Shopping
        </Link>
      </div>

      {placedId && (
        <div className="alert alert--success" role="status">
          <Icon name="check-circle" size={18} />
          <div>
            <strong>Order {placedId} placed</strong>
            <span>Track its progress below. A packing slip is queued for dispatch.</span>
          </div>
          <button type="button" className="link-action" onClick={() => setSearchParams({ tab })}>
            Dismiss
          </button>
        </div>
      )}

      <div className="tabs-card">
        <div className="tabs" role="tablist" aria-label="Account sections">
          {TABS.map((item) => (
            <button
              key={item.id}
              role="tab"
              aria-selected={tab === item.id}
              className={`tab${tab === item.id ? ' tab--active' : ''}`}
              onClick={() => setSearchParams(item.id === 'all' ? {} : { tab: item.id })}
            >
              {item.label}
              {counts[item.id] !== undefined ? ` (${counts[item.id]})` : item.id === 'addresses' ? ` (${addresses.length})` : ` (${wishlistProducts.length})`}
            </button>
          ))}
        </div>

        <div className="tabs-card__body">
          {(tab === 'all' || tab === 'processing' || tab === 'delivered' || tab === 'cancelled') && (
            <>
              {loading ? (
                <div className="skeleton" style={{ height: 180, borderRadius: 8 }} />
              ) : visibleOrders.length === 0 ? (
                <EmptyState
                  icon="package"
                  title="No orders in this tab"
                  text="Place an order to see live status updates here."
                  action={
                    <Link to="/headphones" className="btn btn--primary btn--sm">
                      Shop Headphones
                    </Link>
                  }
                />
              ) : (
                visibleOrders.map((order) => {
                  const stage = orderStage(order.status);
                  const cancellable = ['Pending', 'Processing'].includes(order.status);
                  return (
                    <article className="order-card" key={order.id}>
                      <header className="order-card__head">
                        <div className="order-card__facts">
                          <div className="order-card__fact">
                            <span>Order Placed</span>
                            <strong>{formatDate(order.placedAt)}</strong>
                          </div>
                          <div className="order-card__fact">
                            <span>Total</span>
                            <strong>{formatPrice(order.total)}</strong>
                          </div>
                          {order.status === 'Delivered' ? (
                            <div className="order-card__fact">
                              <span>Delivered</span>
                              <strong>{formatDate(order.deliveredAt || order.placedAt)}</strong>
                            </div>
                          ) : (
                            <div className="order-card__fact">
                              <span>Ship To</span>
                              <strong>
                                {order.address?.name || order.customerName}
                                {order.address?.city ? ` (${order.address.city})` : ''}
                              </strong>
                            </div>
                          )}
                        </div>
                        <div className="order-card__end">
                          <span className="order-card__id">ORDER #{order.id}</span>
                          <span className={`badge ${statusTone(order.status)}`}>{order.status}</span>
                        </div>
                      </header>

                      <div className="order-card__body">
                        {stage >= 0 ? (
                          <div className="stepper">
                            {ORDER_STAGES.map((label, index) => (
                              <div
                                key={label}
                                className={`stepper__step${index < stage ? ' stepper__step--done' : ''}${
                                  index === stage ? ' stepper__step--current' : ''
                                }`}
                              >
                                <span className="stepper__dot" aria-hidden="true" />
                                {label}
                              </div>
                            ))}
                          </div>
                        ) : (
                          <p className="body-sm" style={{ color: 'var(--discount)' }}>
                            This order was cancelled. Any charge is refunded to the original payment method.
                          </p>
                        )}

                        <div className="order-lines">
                          {order.items.map((line) => (
                            <div
                              className="order-card__item"
                              key={line._id || `${order.id}-${line.productId}-${line.color}-${line.connection}`}
                            >
                              <div className="order-card__item-left">
                                <ProductImage src={productImage(line)} alt={line.title} />
                                <div>
                                  <Link to={`/product/${line.productId}`} className="order-card__item-title">
                                    {line.title}
                                  </Link>
                                  <p className="order-card__item-meta">
                                    Qty: {line.qty} • {line.color} • {line.connection}
                                  </p>
                                </div>
                              </div>
                              <div className="order-card__actions">
                                <span className="label-lg tabular">{formatPrice(line.price * line.qty)}</span>
                                {order.status === 'Delivered' && (
                                  <>
                                    <button
                                      type="button"
                                      className="btn btn--primary btn--sm"
                                      onClick={() => buyLineAgain(line)}
                                    >
                                      Buy Again
                                    </button>
                                    <Link to={`/product/${line.productId}#reviews`} className="btn btn--ghost btn--sm">
                                      Write a Review
                                    </Link>
                                  </>
                                )}
                              </div>
                            </div>
                          ))}
                        </div>
                        {order.status !== 'Delivered' && order.status !== 'Cancelled' && (
                          <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end', flexWrap: 'wrap', marginTop: 12 }}>
                            <button
                              type="button"
                              className="btn btn--primary btn--sm"
                              onClick={() => setTrackOrder(order)}
                            >
                              Track Package
                            </button>
                            {cancellable && (
                              <button
                                type="button"
                                className="btn btn--ghost btn--sm"
                                onClick={() => setCancelTarget(order)}
                              >
                                Cancel Order
                              </button>
                            )}
                          </div>
                        )}
                      </div>
                    </article>
                  );
                })
              )}
            </>
          )}

          {tab === 'addresses' && (
            <>
              <div className="checkout-step__head">
                <span className="body-sm muted">{addresses.length} saved shipping addresses</span>
                <button type="button" className="link-action" onClick={openAddressModal}>
                  + Add new address
                </button>
              </div>
              {addresses.length === 0 ? (
                <EmptyState icon="location" title="No saved addresses yet" />
              ) : (
                <div className="address-grid">
                  {addresses.map((address) => (
                    <div
                      key={address.id}
                      className={`address-card${address.isDefault ? ' address-card--default' : ''}`}
                    >
                      {address.isDefault && <span className="badge badge--success">Default Address</span>}
                      <p className="headline-sm">{address.label || address.name}</p>
                      <p className="body-sm muted">
                        {address.line1}, {address.city}, {address.state} {address.zip}
                      </p>
                      {address.phone && <p className="body-sm muted tabular">{address.phone}</p>}
                    </div>
                  ))}
                </div>
              )}
            </>
          )}

          {tab === 'wishlist' && (
            <>
              {wishlistProducts.length === 0 ? (
                <EmptyState
                  icon="heart"
                  title="Your wishlist is empty"
                  text="Tap the heart on any headphone card to save it here."
                />
              ) : (
                <div className="wishlist-grid">
                  {wishlistProducts.map((product) => (
                    <div className="address-card" key={product.id}>
                      <div style={{ display: 'flex', gap: 12, alignItems: 'center' }}>
                        <ProductImage
                          src={productImage(product)}
                          alt={product.name}
                          style={{ width: 72, height: 72, objectFit: 'contain' }}
                        />
                        <div style={{ flex: 1, minWidth: 0 }}>
                          <Link to={`/product/${product.id}`} className="headline-sm">
                            {product.name}
                          </Link>
                          <p className="body-sm muted">{product.category}</p>
                          <p className="label-lg tabular" style={{ marginTop: 4 }}>
                            {formatPrice(product.price)}
                          </p>
                        </div>
                      </div>
                      <div style={{ display: 'flex', gap: 8, marginTop: 8 }}>
                        <button
                          type="button"
                          className="btn btn--primary btn--sm"
                          disabled={product.stock <= 0}
                          onClick={() => {
                            const result = addItem(product, { qty: 1 });
                            setToast(result.message);
                          }}
                        >
                          {product.stock <= 0 ? 'Out of Stock' : 'Move to Cart'}
                        </button>
                        <button
                          type="button"
                          className="btn btn--ghost btn--sm"
                          onClick={() => {
                            toggleWishlist(product.id);
                            setToast('Removed from wishlist');
                          }}
                        >
                          Remove
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </>
          )}
        </div>
      </div>

      <Modal
        open={Boolean(trackOrder)}
        onClose={() => setTrackOrder(null)}
        title={trackOrder ? `Track ${trackOrder.id}` : 'Track package'}
      >
        {trackOrder && (
          <div className="admin-details">
            <p className="mono-sm">TRACKING {trackOrder.tracking || 'Pending handoff'}</p>
            <div className="stepper" style={{ gridTemplateColumns: '1fr' }}>
              {ORDER_STAGES.map((label, index) => (
                <div
                  key={label}
                  className={`stepper__step${index < orderStage(trackOrder.status) ? ' stepper__step--done' : ''}${
                    index === orderStage(trackOrder.status) ? ' stepper__step--current' : ''
                  }`}
                >
                  <span className="stepper__dot" />
                  {label}
                </div>
              ))}
            </div>
            <div className="admin-details__row">
              <span>Carrier</span>
              <span>SonicBay Express</span>
            </div>
            <div className="admin-details__row">
              <span>Delivery speed</span>
              <span>{trackOrder.deliverySpeed || 'Express 1-Day Air'}</span>
            </div>
            <div className="admin-details__row">
              <span>Ship to</span>
              <span>
                {trackOrder.address?.line1}, {trackOrder.address?.city}
              </span>
            </div>
            <div className="admin-details__row">
              <span>Status</span>
              <span className={`badge ${statusTone(trackOrder.status)}`}>{trackOrder.status}</span>
            </div>
          </div>
        )}
      </Modal>

      <Modal
        open={Boolean(cancelTarget)}
        onClose={() => !cancelling && setCancelTarget(null)}
        title="Cancel this order?"
        footer={
          <>
            <button type="button" className="btn btn--ghost btn--sm" onClick={() => setCancelTarget(null)} disabled={cancelling}>
              Keep order
            </button>
            <button type="button" className="btn btn--danger btn--sm" onClick={cancel} disabled={cancelling}>
              {cancelling ? 'Cancelling…' : 'Cancel Order'}
            </button>
          </>
        }
      >
        <p className="body-sm muted">
          {cancelTarget?.id} will be cancelled and the full amount returned to your original payment method.
        </p>
      </Modal>

      <Modal open={addressModal} onClose={() => setAddressModal(false)} title="Add New Shipping Address">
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
