import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import AdminLayout from '../components/AdminLayout';
import EmptyState from '../components/EmptyState';
import Icon from '../components/Icon';
import ProductImage from '../components/ProductImage';
import { USE_MOCK, fetchAdminStats } from '../services/api';
import { formatCompactPrice, formatDate, formatNumber, formatPrice, statusTone } from '../utils/formatters';
import { productImage } from '../utils/images';

export default function AdminDashboardPage() {
  const navigate = useNavigate();
  const [stats, setStats] = useState(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [search, setSearch] = useState('');

  const loadStats = useCallback(async ({ silent = false } = {}) => {
    if (!silent) setLoading(true);
    setLoadError('');
    try {
      const data = await fetchAdminStats();
      setStats(data);
    } catch (err) {
      if (!silent) setLoadError(err?.message || 'Unable to load dashboard metrics.');
    } finally {
      if (!silent) setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadStats();
    const onFocus = () => loadStats({ silent: true });
    const onVisibility = () => {
      if (document.visibilityState === 'visible') loadStats({ silent: true });
    };
    window.addEventListener('focus', onFocus);
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      window.removeEventListener('focus', onFocus);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [loadStats]);

  const maxRevenue = useMemo(
    () => (stats?.chart ? Math.max(...stats.chart.map((day) => day.revenue), 1) : 1),
    [stats],
  );
  const maxOrders = useMemo(
    () => (stats?.chart ? Math.max(...stats.chart.map((day) => day.orders), 1) : 1),
    [stats],
  );

  const query = search.trim().toLowerCase();
  const recentOrders = (stats?.orders || []).filter(
    (order) =>
      !query ||
      order.id.toLowerCase().includes(query) ||
      order.customerName.toLowerCase().includes(query) ||
      order.status.toLowerCase().includes(query),
  );
  const lowStock = (stats?.lowStock || []).filter(
    (product) => !query || product.name.toLowerCase().includes(query) || product.sku.toLowerCase().includes(query),
  );

  return (
    <AdminLayout
      search={search}
      onSearch={setSearch}
      searchPlaceholder="Search SKUs, order IDs, customers..."
      actions={
        <div style={{ display: 'flex', gap: 8 }}>
          <button type="button" className="btn btn--ghost btn--sm" onClick={() => loadStats()}>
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
          <h1>Operations Overview</h1>
          <span className="admin__status">
            {USE_MOCK ? 'DATA STATUS: DEMO • Local mock catalog' : 'DATA STATUS: LIVE • MongoDB catalog & order stream'}
          </span>
        </div>

        {loading ? (
          <div className="kpis">
            {Array.from({ length: 4 }).map((_, index) => (
              <div className="skeleton" key={index} style={{ height: 96 }} />
            ))}
          </div>
        ) : loadError || !stats ? (
          <div className="admin-panel">
            <div className="admin-panel__body">
              <EmptyState
                icon="error"
                title="Could not load dashboard metrics"
                text={loadError || 'Check that the API server is running and try again.'}
                action={
                  <button type="button" className="btn btn--primary btn--sm" onClick={() => loadStats()}>
                    Retry
                  </button>
                }
              />
            </div>
          </div>
        ) : (
          <>
            <section className="kpis" aria-label="Key metrics">
              <article className="kpi">
                <span className="kpi__label">Total Revenue</span>
                <span className="kpi__value">{formatPrice(stats.revenue)}</span>
                <span className="kpi__hint tabular">
                  {formatNumber((stats.orders || []).filter((o) => o.status !== 'Cancelled').length)} non-cancelled orders
                </span>
              </article>
              <article className="kpi">
                <span className="kpi__label">Active Orders</span>
                <span className="kpi__value">{formatNumber(stats.activeOrders)}</span>
                <span className="kpi__hint kpi__hint--info tabular">{stats.awaitingDispatch} awaiting dispatch</span>
              </article>
              <article className="kpi">
                <span className="kpi__label">Total Headphone SKUs</span>
                <span className="kpi__value">{formatNumber(stats.skuCount)}</span>
                <span className="kpi__hint kpi__hint--muted tabular">
                  {stats.categories} categories • {stats.brands} brands
                </span>
              </article>
              <article className="kpi">
                <span className="kpi__label">Low Stock Alerts</span>
                <span className="kpi__value kpi__value--alert">
                  {stats.lowStockCount ?? stats.lowStock.length} SKUs
                </span>
                <span className="kpi__hint" style={{ color: 'var(--discount)' }}>
                  {stats.outOfStockCount ?? stats.outOfStock.length} out of stock
                </span>
              </article>
            </section>

            <section className="admin-panel" aria-label="Revenue and orders chart">
              <div className="admin-panel__head">
                <div>
                  <h2>Revenue &amp; Headphone Order Volume (Last 7 Days)</h2>
                  <p>Daily gross merchandise value vs fulfilled units</p>
                </div>
                <div className="chart__legend">
                  <span>
                    <span className="chart__swatch" style={{ background: 'var(--link)' }} /> Revenue (₹)
                  </span>
                  <span>
                    <span className="chart__swatch" style={{ background: 'var(--primary)' }} /> Orders
                  </span>
                </div>
              </div>
              <div className="chart-wrap">
                <div className="chart">
                {stats.chart.map((day) => (
                  <div className="chart__col" key={day.date}>
                    <span className="chart__value">{day.revenue > 0 ? formatCompactPrice(day.revenue) : '—'}</span>
                    <div className="chart__bars">
                      <div
                        className="chart__bar chart__bar--revenue"
                        style={{ height: `${Math.max(4, (day.revenue / maxRevenue) * 100)}%` }}
                        title={`Revenue ${formatPrice(day.revenue)}`}
                      />
                      <div
                        className="chart__bar chart__bar--orders"
                        style={{ height: `${Math.max(4, (day.orders / maxOrders) * 100)}%` }}
                        title={`${day.orders} orders`}
                      />
                    </div>
                    <span className="chart__label">{day.label}</span>
                  </div>
                ))}
                </div>
              </div>
            </section>

            <div className="admin-split">
              <section className="admin-panel" aria-label="Recent orders">
                <div className="admin-panel__head">
                  <h2>Recent Orders</h2>
                  <Link to="/admin/orders" className="label-md link">
                    View all →
                  </Link>
                </div>
                <div className="table-wrap">
                  <table className="table">
                    <thead>
                      <tr>
                        <th>Order ID</th>
                        <th>Customer</th>
                        <th>Date</th>
                        <th>Total</th>
                        <th>Status</th>
                      </tr>
                    </thead>
                    <tbody>
                      {recentOrders.slice(0, 6).map((order) => (
                        <tr key={order.id}>
                          <td className="mono-sm">#{order.id}</td>
                          <td>{order.customerName}</td>
                          <td className="muted">{formatDate(order.placedAt)}</td>
                          <td>{formatPrice(order.total)}</td>
                          <td>
                            <span className={`badge ${statusTone(order.status)}`}>{order.status}</span>
                          </td>
                        </tr>
                      ))}
                      {recentOrders.length === 0 && (
                        <tr>
                          <td colSpan={5} className="muted">
                            {query ? `No orders match “${search}”.` : 'No orders yet.'}
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>
              </section>

              <section className="admin-panel" aria-label="Low stock headphones">
                <div className="admin-panel__head">
                  <h2>Low Stock Headphones</h2>
                  <Link to="/admin/products?stock=low" className="label-md link">
                    Restock →
                  </Link>
                </div>
                <div className="table-wrap">
                  <table className="table">
                    <thead>
                      <tr>
                        <th>Model</th>
                        <th>SKU</th>
                        <th>Stock</th>
                      </tr>
                    </thead>
                    <tbody>
                      {lowStock.map((product) => (
                        <tr key={product.id}>
                          <td>
                            <div className="table__product">
                              <ProductImage src={productImage(product)} alt={product.name} />
                              <span>{product.name}</span>
                            </div>
                          </td>
                          <td className="mono-sm">{product.sku}</td>
                          <td>
                            <span className="badge badge--discount-soft">{product.stock} left</span>
                          </td>
                        </tr>
                      ))}
                      {lowStock.length === 0 && (
                        <tr>
                          <td colSpan={3} className="muted">
                            No low-stock headphones. Stock levels are healthy.
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>
              </section>
            </div>
          </>
        )}

        <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap' }}>
          <button type="button" className="btn btn--ghost btn--sm" onClick={() => navigate('/admin/products')}>
            Manage Catalog
          </button>
          <button type="button" className="btn btn--ghost btn--sm" onClick={() => navigate('/admin/orders')}>
            Manage Orders
          </button>
          <Link to="/" className="btn btn--ghost btn--sm">
            View Storefront
          </Link>
        </div>
      </main>
    </AdminLayout>
  );
}
