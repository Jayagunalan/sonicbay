import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import AdminLayout from '../components/AdminLayout';
import Icon from '../components/Icon';
import Modal from '../components/Modal';
import EmptyState from '../components/EmptyState';
import ProductImage from '../components/ProductImage';
import Toast from '../components/Toast';
import { fetchAllOrders, updateOrderStatus } from '../services/api';
import {
  ORDER_STATUSES,
  formatDate,
  formatPrice,
  statusTone,
} from '../utils/formatters';

const TABS = [
  { id: 'all', label: 'All' },
  { id: 'Pending', label: 'Pending' },
  { id: 'Processing', label: 'Processing' },
  { id: 'Shipped', label: 'Shipped' },
  { id: 'Delivered', label: 'Delivered' },
  { id: 'Cancelled', label: 'Cancelled' },
];

function paymentBadgeInfo(order) {
  const rawMethod = String(order.payment || '');
  const methodLabel =
    order.paymentMethod === 'cod' || rawMethod.includes('Cash on Delivery')
      ? 'COD'
      : order.paymentMethod === 'upi' || rawMethod.includes('UPI')
        ? 'UPI'
        : 'Card';

  const status = order.paymentStatus;
  if (status === 'refunded') return { tone: 'badge--neutral', label: `${methodLabel} • Refunded` };
  if (status === 'paid') return { tone: 'badge--success', label: `${methodLabel} • Paid` };
  if (status === 'failed') return { tone: 'badge--discount-soft', label: `${methodLabel} • Failed` };
  if (status === 'pending') {
    if (order.status === 'Cancelled') return { tone: 'badge--neutral', label: `${methodLabel} • Not Charged` };
    return { tone: 'badge--warning', label: `${methodLabel} • Pending` };
  }
  if (order.status === 'Cancelled') {
    return {
      tone: 'badge--neutral',
      label: methodLabel === 'COD' ? 'COD • Not Charged' : `${methodLabel} • Refunded`,
    };
  }
  if (methodLabel === 'COD') {
    return order.status === 'Delivered'
      ? { tone: 'badge--success', label: 'COD • Paid' }
      : { tone: 'badge--warning', label: 'COD • Pending' };
  }
  return { tone: 'badge--success', label: `${methodLabel} • Paid` };
}

export default function AdminOrdersPage() {
  const [orders, setOrders] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [updatingId, setUpdatingId] = useState('');
  const [search, setSearch] = useState('');
  const [tab, setTab] = useState('all');
  const [details, setDetails] = useState(null);
  const [toast, setToast] = useState('');

  const loadOrders = useCallback(async ({ silent = false } = {}) => {
    if (!silent) setLoading(true);
    setLoadError('');
    try {
      const list = await fetchAllOrders();
      setOrders(Array.isArray(list) ? list : []);
      return true;
    } catch (err) {
      if (!silent) setLoadError(err?.message || 'Unable to load orders.');
      return false;
    } finally {
      if (!silent) setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadOrders();
    const onFocus = () => loadOrders({ silent: true });
    const onVisibility = () => {
      if (document.visibilityState === 'visible') loadOrders({ silent: true });
    };
    window.addEventListener('focus', onFocus);
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      window.removeEventListener('focus', onFocus);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [loadOrders]);

  const counts = useMemo(() => {
    const result = { all: orders.length };
    TABS.slice(1).forEach((item) => {
      result[item.id] =
        item.id === 'Shipped'
          ? orders.filter((order) => ['Shipped', 'Out for Delivery'].includes(order.status)).length
          : orders.filter((order) => order.status === item.id).length;
    });
    return result;
  }, [orders]);

  const filtered = useMemo(() => {
    const query = search.trim().toLowerCase();
    return orders.filter((order) => {
      if (tab !== 'all') {
        if (tab === 'Shipped' && !['Shipped', 'Out for Delivery'].includes(order.status)) return false;
        if (tab !== 'Shipped' && order.status !== tab) return false;
      }
      if (!query) return true;
      return (
        order.id.toLowerCase().includes(query) ||
        order.customerName.toLowerCase().includes(query) ||
        order.email.toLowerCase().includes(query) ||
        order.items.some((item) => item.title.toLowerCase().includes(query))
      );
    });
  }, [orders, tab, search]);

  const changeStatus = async (order, status) => {
    const idKey = order._id || order.id;
    setUpdatingId(idKey);
    try {
      const updated = await updateOrderStatus(idKey, status);
      setOrders((prev) => prev.map((item) => (item.id === order.id ? updated : item)));
      setToast(`${order.id} marked ${status}`);
    } catch (err) {
      setToast(err?.message || 'Could not update order status');
    } finally {
      setUpdatingId('');
    }
  };

  const activeOrders = orders.filter((order) => !['Delivered', 'Cancelled'].includes(order.status)).length;

  return (
    <AdminLayout
      search={search}
      onSearch={setSearch}
      searchPlaceholder="Search by Order ID (#SB-...) or customer..."
      actions={
        <div style={{ display: 'flex', gap: 8 }}>
          <button
            type="button"
            className="btn btn--ghost btn--sm"
            onClick={async () => {
              const ok = await loadOrders();
              setToast(ok ? 'Orders refreshed' : 'Could not refresh orders');
            }}
          >
            Refresh
          </button>
          <Link to="/admin/products?new=1" className="btn btn--primary btn--sm">
            <Icon name="plus" size={14} /> Add Headphone
          </Link>
        </div>
      }
    >
      <main className="admin__content">
        <div className="admin__page-head">
          <h1>Orders Fulfillment Manager</h1>
          <span className="admin__status">{activeOrders} active orders • status edits sync to /orders</span>
        </div>

        <div className="admin-panel" style={{ overflow: 'hidden' }}>
          <div className="tabs" role="tablist" aria-label="Order status filters">
            {TABS.map((item) => (
              <button
                key={item.id}
                role="tab"
                aria-selected={tab === item.id}
                className={`tab${tab === item.id ? ' tab--active' : ''}`}
                onClick={() => setTab(item.id)}
              >
                {item.label} ({counts[item.id] ?? 0})
              </button>
            ))}
          </div>

          {loading ? (
            <div className="admin-panel__body">
              <div className="skeleton" style={{ height: 200 }} />
            </div>
          ) : loadError ? (
            <div className="admin-panel__body">
              <EmptyState
                icon="error"
                title="Could not load orders"
                text={loadError}
                action={
                  <button type="button" className="btn btn--primary btn--sm" onClick={() => loadOrders()}>
                    Retry
                  </button>
                }
              />
            </div>
          ) : filtered.length === 0 ? (
            <div className="admin-panel__body">
              <EmptyState icon="receipt" title="No orders match this view" text="Change the status tab or clear the search." />
            </div>
          ) : (
            <div className="table-wrap">
              <table className="table">
                <thead>
                  <tr>
                    <th>Order ID</th>
                    <th>Customer</th>
                    <th>Headphones</th>
                    <th>Order Date</th>
                    <th>Payment</th>
                    <th>Total</th>
                    <th>Order Status</th>
                    <th className="table__actions">Action</th>
                  </tr>
                </thead>
                <tbody>
                  {filtered.map((order) => {
                    const paymentBadge = paymentBadgeInfo(order);
                    const totalUnits = (order.items || []).reduce((sum, line) => sum + (Number(line.qty) || 1), 0);
                    const isTerminal = order.status === 'Cancelled' || order.status === 'Delivered';
                    const idKey = order._id || order.id;
                    return (
                      <tr key={order.id}>
                        <td className="mono-sm">#{order.id}</td>
                        <td>
                          <span className="label-md">{order.customerName}</span>
                          <br />
                          <span className="body-sm muted">{order.email}</span>
                        </td>
                        <td>
                          {totalUnits} item{totalUnits !== 1 ? 's' : ''}
                        </td>
                        <td className="muted">{formatDate(order.placedAt)}</td>
                        <td>
                          <span className={`badge ${paymentBadge.tone}`}>{paymentBadge.label}</span>
                        </td>
                        <td className="label-md">{formatPrice(order.total)}</td>
                        <td>
                          <select
                            className="select status-select"
                            aria-label={`Status for ${order.id}`}
                            value={order.status}
                            disabled={isTerminal || updatingId === idKey}
                            title={isTerminal ? `${order.status} orders cannot change status` : undefined}
                            onChange={(event) => changeStatus(order, event.target.value)}
                          >
                            {ORDER_STATUSES.map((status) => (
                              <option key={status} value={status}>
                                {status}
                              </option>
                            ))}
                          </select>
                        </td>
                        <td className="table__actions">
                          <button type="button" className="btn btn--ghost btn--sm" onClick={() => setDetails(order)}>
                            View Details
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>

        <div style={{ display: 'flex', justifyContent: 'space-between', gap: 12, flexWrap: 'wrap' }}>
          <Link to="/orders" className="btn btn--ghost btn--sm">
            Open customer order view →
          </Link>
          <span className="body-sm muted">{filtered.length} orders shown</span>
        </div>
      </main>

      <Modal
        open={Boolean(details)}
        onClose={() => setDetails(null)}
        title={details ? `Order #${details.id}` : 'Order details'}
        wide
      >
        {details && (
          <div className="admin-details">
            <div className="admin-details__row">
              <span>Status</span>
              <span className={`badge ${statusTone(details.status)}`}>{details.status}</span>
            </div>
            <div className="admin-details__row">
              <span>Customer</span>
              <span>
                {details.customerName} • {details.email}
              </span>
            </div>
            <div className="admin-details__row">
              <span>Ship to</span>
              <span>
                {[details.address?.line1, details.address?.city, [details.address?.state, details.address?.zip].filter(Boolean).join(' ')]
                  .filter(Boolean)
                  .join(', ') || 'No address on record'}
              </span>
            </div>
            <div className="admin-details__row">
              <span>Payment</span>
              <span>{details.payment}</span>
            </div>
            <div className="admin-details__row">
              <span>Delivery speed</span>
              <span>{details.deliverySpeed}</span>
            </div>
            <div className="admin-details__row">
              <span>Tracking</span>
              <span className="mono-sm">{details.tracking || 'Not assigned'}</span>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: 10, paddingTop: 6 }}>
              {details.items.map((item) => (
                <div
                  key={item._id || `${item.productId}-${item.color}-${item.connection}`}
                  style={{ display: 'flex', gap: 10, alignItems: 'center' }}
                >
                  <ProductImage src={item.image} alt={item.title} style={{ width: 52, height: 52, objectFit: 'contain' }} />
                  <div style={{ flex: 1 }}>
                    <p className="label-md">{item.title}</p>
                    <p className="body-sm muted">
                      Qty: {item.qty} • {item.color} • {item.connection}
                    </p>
                  </div>
                  <span className="label-md tabular">{formatPrice(item.price * item.qty)}</span>
                </div>
              ))}
            </div>

            <div className="summary__rows" style={{ paddingTop: 8 }}>
              <div className="summary__row">
                <span>Subtotal</span>
                <span>{formatPrice(details.subtotal)}</span>
              </div>
              {details.discount > 0 && (
                <div className="summary__row summary__row--discount">
                  <span>Discount {details.coupon ? `(${details.coupon})` : ''}</span>
                  <span>-{formatPrice(details.discount)}</span>
                </div>
              )}
              <div className="summary__row">
                <span>Shipping</span>
                <span>{details.shipping > 0 ? formatPrice(details.shipping) : 'FREE'}</span>
              </div>
              <div className="summary__row">
                <span>GST (18%)</span>
                <span>{formatPrice(details.tax)}</span>
              </div>
              <div className="summary__row">
                <span>
                  <strong>Order total</strong>
                </span>
                <span>
                  <strong>{formatPrice(details.total)}</strong>
                </span>
              </div>
            </div>
          </div>
        )}
      </Modal>

      <Toast message={toast} onClose={() => setToast('')} />
    </AdminLayout>
  );
}
