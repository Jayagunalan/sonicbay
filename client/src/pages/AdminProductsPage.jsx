import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import AdminLayout from '../components/AdminLayout';
import EmptyState from '../components/EmptyState';
import Icon from '../components/Icon';
import Modal from '../components/Modal';
import ProductImage from '../components/ProductImage';
import Toast from '../components/Toast';
import { useCatalog } from '../context/CatalogContext';
import { SIGNATURES } from '../data/mockData';
import { USE_MOCK, fetchAllProducts, toggleProduct as toggleProductApi } from '../services/api';
import { discountPercent, formatPrice, stockTone } from '../utils/formatters';
import { productImage } from '../utils/images';

const CATEGORIES = [
  'Wireless ANC Over-Ear',
  'Studio Monitor',
  'Open-Back',
  'TWS Earbuds',
  'IEM',
  'Gaming',
  'Neckband',
  'Bone Conduction',
  'USB-C',
];
const CONNECTIVITY = ['Wired', 'Wireless', 'Dual-Mode (Wired + BT)', '2.4GHz Low-Latency', 'USB-C Digital'];
const TYPES = ['Over-Ear', 'On-Ear', 'TWS Earbuds', 'IEM', 'Neckband', 'Gaming Headset', 'Open-Back', 'Bone Conduction'];

const blankForm = {
  title: '',
  name: '',
  brand: '',
  category: CATEGORIES[0],
  type: TYPES[0],
  connectivity: CONNECTIVITY[1],
  connector: 'Bluetooth 5.3',
  price: '',
  mrp: '',
  stock: '',
  driver: '',
  battery: '',
  colors: 'Black',
  images: '/images/headphone-1.png',
  description: '',
  signature: 'bass',
  active: true,
};

export default function AdminProductsPage() {
  const { addProduct, updateProduct, removeProduct, refresh: refreshCatalog } = useCatalog();
  const [products, setProducts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [stockDrafts, setStockDrafts] = useState({});
  const [params, setParams] = useSearchParams();
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState('all');
  const [connectivity, setConnectivity] = useState('all');
  const [brand, setBrand] = useState('all');
  const [stockFilter, setStockFilter] = useState(params.get('stock') || 'all');
  const [drawerOpen, setDrawerOpen] = useState(params.get('new') === '1');
  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState(blankForm);
  const [formError, setFormError] = useState('');
  const [saving, setSaving] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deleting, setDeleting] = useState(false);
  const [toast, setToast] = useState('');

  const loadProducts = useCallback(async ({ silent = false } = {}) => {
    if (!silent) setLoading(true);
    setLoadError('');
    try {
      const list = await fetchAllProducts();
      setProducts(Array.isArray(list) ? list : []);
    } catch (err) {
      setLoadError(err?.message || 'Unable to load products.');
    } finally {
      if (!silent) setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadProducts();
  }, [loadProducts]);

  const urlStock = params.get('stock') || 'all';
  const urlNew = params.get('new') === '1';

  useEffect(() => {
    setStockFilter(urlStock);
  }, [urlStock]);

  useEffect(() => {
    if (urlNew) {
      setEditing(null);
      setForm(blankForm);
      setDrawerOpen(true);
      setFormError('');
    }
  }, [urlNew]);

  useEffect(() => {
    if (!drawerOpen || deleteTarget) return undefined;
    const onKey = (event) => {
      if (event.key === 'Escape') closeDrawer();
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [drawerOpen, deleteTarget]);

  const brands = useMemo(() => [...new Set(products.map((p) => p.brand))].sort(), [products]);

  const filtered = useMemo(() => {
    const query = search.trim().toLowerCase();
    return products.filter((product) => {
      if (query && !`${product.name} ${product.title} ${product.sku} ${product.brand}`.toLowerCase().includes(query)) {
        return false;
      }
      if (category !== 'all' && product.category !== category) return false;
      if (connectivity !== 'all' && product.connectivity !== connectivity) return false;
      if (brand !== 'all' && product.brand !== brand) return false;
      if (stockFilter === 'low' && !(product.stock > 0 && product.stock <= 5)) return false;
      if (stockFilter === 'out' && product.stock > 0) return false;
      if (stockFilter === 'in' && product.stock <= 0) return false;
      return true;
    });
  }, [products, search, category, connectivity, brand, stockFilter]);

  function openCreate() {
    setEditing(null);
    setForm(blankForm);
    setDrawerOpen(true);
    setFormError('');
  }

  const openEdit = (product) => {
    setEditing(product);
    setForm({
      title: product.title,
      name: product.name,
      brand: product.brand,
      category: product.category,
      type: product.type,
      connectivity: product.connectivity,
      connector: product.connector,
      price: product.price,
      mrp: product.mrp,
      stock: product.stock,
      driver: product.specs?.Driver || '',
      battery: product.specs?.['Battery / Cable'] || '',
      colors: product.colors.map((color) => color.name).join(', '),
      images: (product.images?.length ? product.images : [productImage(product)]).join(', '),
      description: product.description,
      signature: product.signature,
      active: product.active !== false,
    });
    setDrawerOpen(true);
    setFormError('');
  };

  const closeDrawer = () => {
    setDrawerOpen(false);
    setEditing(null);
    setFormError('');
    if (params.has('new')) {
      const next = new URLSearchParams(params);
      next.delete('new');
      setParams(next, { replace: true });
    }
  };

  const saveProduct = async (event) => {
    event.preventDefault();
    const numericPrice = Number(form.price);
    if (!form.title.trim() || !form.brand.trim() || form.price === '' || !Number.isFinite(numericPrice) || numericPrice < 0) {
      setFormError('Title, brand and a valid price (₹0 or more) are required');
      return;
    }
    setSaving(true);
    setFormError('');
    const palette = ['#1b192e', '#c7c4d8', '#4f46e5', '#2dd4bf', '#be123c'];
    const existingColorHex = new Map(
      (editing?.colors || []).map((c) => [String(c.name || '').toLowerCase(), c.hex]),
    );
    const parsedColors = form.colors
      .split(',')
      .map((name) => name.trim())
      .filter(Boolean)
      .map((name, index) => ({
        name,
        hex: existingColorHex.get(name.toLowerCase()) || palette[index % palette.length],
      }));
    const payload = {
      title: form.title.trim(),
      name: form.name.trim() || `${form.brand.trim()} ${form.title.trim().split(' ')[0]}`,
      brand: form.brand.trim(),
      category: form.category,
      type: form.type,
      connectivity: form.connectivity,
      connector: form.connector,
      price: numericPrice,
      mrp: form.mrp !== '' && Number.isFinite(Number(form.mrp)) ? Math.max(numericPrice, Number(form.mrp)) : numericPrice,
      stock: Math.max(0, Math.round(Number(form.stock) || 0)),
      colors: parsedColors.length ? parsedColors : [{ name: 'Black', hex: palette[0] }],
      images: form.images
        .split(',')
        .map((url) => url.trim())
        .filter(Boolean),
      description: form.description,
      signature: form.signature,
      active: form.active,
      specs: {
        ...(editing?.specs || {}),
        Driver: form.driver.trim(),
        'Battery / Cable': form.battery.trim(),
      },
    };
    payload.image = payload.images[0] || '/images/headphone-1.png';

    try {
      if (editing) {
        const saved = await updateProduct(editing.id, payload);
        setProducts((prev) => prev.map((p) => (p.id === editing.id ? saved : p)));
        setToast(`${payload.name} updated`);
      } else {
        const created = await addProduct(payload);
        setProducts((prev) => [created, ...prev]);
        setToast(`${payload.name} added to catalog`);
      }
      refreshCatalog();
      closeDrawer();
    } catch (err) {
      setFormError(err.message);
    } finally {
      setSaving(false);
    }
  };

  const toggle = async (product, field) => {
    if (field !== 'active') return;
    const nextActive = !(product.active !== false);
    try {
      const updated = await toggleProductApi(product.id, nextActive);
      setProducts((prev) => prev.map((p) => (p.id === product.id ? updated : p)));
      refreshCatalog();
      setToast(`${product.name} ${nextActive ? 'visible in' : 'hidden from'} storefront`);
    } catch (err) {
      setToast(err?.message || 'Could not update product visibility');
    }
  };

  const commitStock = async (product, rawValue) => {
    const stock = Math.max(0, Math.round(Number(rawValue) || 0));
    setStockDrafts((prev) => {
      const copy = { ...prev };
      delete copy[product.id];
      return copy;
    });
    if (stock === product.stock) return;
    try {
      const updated = await updateProduct(product.id, { stock });
      setProducts((prev) => prev.map((p) => (p.id === product.id ? updated : p)));
      refreshCatalog();
      setToast(`${product.name} stock set to ${stock}`);
    } catch (err) {
      setToast(err?.message || 'Could not update stock');
    }
  };

  const confirmDelete = async () => {
    if (!deleteTarget || deleting) return;
    setDeleting(true);
    try {
      await removeProduct(deleteTarget.id);
      setProducts((prev) => prev.filter((p) => p.id !== deleteTarget.id));
      refreshCatalog();
      setToast(`${deleteTarget.name} deleted`);
      setDeleteTarget(null);
    } catch (err) {
      setToast(err?.message || 'Could not delete product');
    } finally {
      setDeleting(false);
    }
  };

  return (
    <AdminLayout
      search={search}
      onSearch={setSearch}
      searchPlaceholder="Search headphone SKUs, brands..."
      actions={
        <button type="button" className="btn btn--primary btn--sm" onClick={openCreate}>
          <Icon name="plus" size={14} /> Add Headphone
        </button>
      }
    >
      <main className="admin__content">
        <div className="admin__page-head">
          <h1>Headphones Catalog Manager ({products.length} SKUs)</h1>
          <span className="admin__status">{filtered.length} shown • edits sync to /headphones</span>
        </div>

        <section className="admin-filters" aria-label="Product filters">
          <select className="select" value={category} onChange={(e) => setCategory(e.target.value)} aria-label="Filter by category">
            <option value="all">Category: All ({CATEGORIES.length})</option>
            {CATEGORIES.map((option) => (
              <option key={option} value={option}>
                {option}
              </option>
            ))}
          </select>
          <select
            className="select"
            value={connectivity}
            onChange={(e) => setConnectivity(e.target.value)}
            aria-label="Filter by connectivity"
          >
            <option value="all">Connectivity: All</option>
            {CONNECTIVITY.map((option) => (
              <option key={option} value={option}>
                {option}
              </option>
            ))}
          </select>
          <select className="select" value={brand} onChange={(e) => setBrand(e.target.value)} aria-label="Filter by brand">
            <option value="all">Brand: All ({brands.length})</option>
            {brands.map((option) => (
              <option key={option} value={option}>
                {option}
              </option>
            ))}
          </select>
          <select
            className="select"
            value={stockFilter}
            onChange={(e) => setStockFilter(e.target.value)}
            aria-label="Filter by stock status"
          >
            <option value="all">Stock: All</option>
            <option value="in">In Stock</option>
            <option value="low">Low Stock (≤5)</option>
            <option value="out">Out of Stock</option>
          </select>
          {(category !== 'all' || connectivity !== 'all' || brand !== 'all' || stockFilter !== 'all' || search) && (
            <button
              type="button"
              className="btn btn--ghost btn--sm"
              onClick={() => {
                setCategory('all');
                setConnectivity('all');
                setBrand('all');
                setStockFilter('all');
                setSearch('');
                if (params.has('stock')) {
                  const next = new URLSearchParams(params);
                  next.delete('stock');
                  setParams(next, { replace: true });
                }
              }}
            >
              Clear filters
            </button>
          )}
        </section>

        <section className="admin-panel">
          {loading ? (
            <div className="admin-panel__body">
              <div className="skeleton" style={{ height: 220 }} />
            </div>
          ) : loadError ? (
            <div className="admin-panel__body">
              <EmptyState
                icon="error"
                title="Could not load products"
                text={loadError}
                action={
                  <button type="button" className="btn btn--primary btn--sm" onClick={() => loadProducts()}>
                    Retry
                  </button>
                }
              />
            </div>
          ) : filtered.length === 0 ? (
            <div className="admin-panel__body">
              <EmptyState
                icon="filter-off"
                title="No headphone SKUs match"
                text="Adjust the filters or add a new headphone to the catalog."
                action={
                  <button type="button" className="btn btn--primary btn--sm" onClick={openCreate}>
                    Add Headphone
                  </button>
                }
              />
            </div>
          ) : (
            <div className="table-wrap">
              <table className="table">
                <thead>
                  <tr>
                    <th>Headphone / SKU</th>
                    <th>Category</th>
                    <th>Port / Tech</th>
                    <th>Price</th>
                    <th>MRP</th>
                    <th>Stock</th>
                    <th>Active</th>
                    <th className="table__actions">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {filtered.map((product) => {
                    const percent = discountPercent(product.price, product.mrp);
                    const tone = stockTone(product.stock);
                    return (
                      <tr key={product.id}>
                        <td>
                          <div className="table__product">
                            <ProductImage src={productImage(product)} alt={product.name} />
                            <div>
                              <p className="label-md">{product.name}</p>
                              <p className="mono-sm muted" style={{ whiteSpace: 'nowrap' }}>
                                {product.sku}
                              </p>
                            </div>
                          </div>
                        </td>
                        <td>{product.category}</td>
                        <td>{product.connector}</td>
                        <td>
                          <span className="label-md">{formatPrice(product.price)}</span>
                          {percent > 0 && (
                            <>
                              <br />
                              <span style={{ color: 'var(--discount)', fontSize: 12 }}>-{percent}%</span>
                            </>
                          )}
                        </td>
                        <td className="muted" style={{ textDecoration: product.mrp > product.price ? 'line-through' : 'none' }}>
                          {formatPrice(product.mrp)}
                        </td>
                        <td>
                          <input
                            className="input tabular"
                            type="number"
                            min="0"
                            value={stockDrafts[product.id] ?? product.stock}
                            aria-label={`Stock for ${product.name}`}
                            style={{ width: 66, padding: '3px 6px', color: tone === 'low' ? 'var(--discount)' : undefined }}
                            onChange={(event) =>
                              setStockDrafts((prev) => ({ ...prev, [product.id]: event.target.value }))
                            }
                            onBlur={(event) => commitStock(product, event.target.value)}
                            onKeyDown={(event) => {
                              if (event.key === 'Enter') {
                                event.currentTarget.blur();
                              }
                            }}
                          />
                        </td>
                        <td>
                          <button
                            type="button"
                            className={`toggle${product.active !== false ? ' toggle--on' : ''}`}
                            aria-label={`${product.active !== false ? 'Hide' : 'Show'} ${product.name}`}
                            aria-pressed={product.active !== false}
                            onClick={() => toggle(product, 'active')}
                          />
                        </td>
                        <td className="table__actions">
                          <button type="button" className="link-action" onClick={() => openEdit(product)}>
                            Edit
                          </button>{' '}
                          <button
                            type="button"
                            className="link-action"
                            style={{ color: 'var(--discount)' }}
                            onClick={() => setDeleteTarget(product)}
                          >
                            Delete
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </section>

        <div style={{ display: 'flex', justifyContent: 'space-between', gap: 12, flexWrap: 'wrap' }}>
          <Link to="/headphones" className="btn btn--ghost btn--sm">
            View live catalog →
          </Link>
          <span className="body-sm muted">{products.filter((p) => p.active !== false).length} active SKUs on storefront</span>
        </div>
      </main>

      {drawerOpen && (
        <div className="overlay drawer-overlay" role="presentation" onMouseDown={(e) => e.target === e.currentTarget && closeDrawer()}>
          <aside className="admin-drawer" role="dialog" aria-modal="true" aria-label="Headphone editor">
            <div className="admin-drawer__head">
              <div>
                <h2>{editing ? 'Edit Headphone SKU' : 'Add Headphone SKU'}</h2>
                <p>{editing ? editing.sku : 'New record • local catalog'}</p>
              </div>
              <button type="button" className="modal__close" onClick={closeDrawer} aria-label="Close drawer">
                <Icon name="close" size={18} />
              </button>
            </div>

            <form onSubmit={saveProduct}>
              <label className="field">
                <span className="field__label">Product Title</span>
                <input
                  className="input"
                  type="text"
                  value={form.title}
                  onChange={(e) => setForm({ ...form, title: e.target.value })}
                />
              </label>

              <label className="field">
                <span className="field__label">Display Name</span>
                <input
                  className="input"
                  type="text"
                  placeholder="Sony WH-1000XM5"
                  value={form.name}
                  onChange={(e) => setForm({ ...form, name: e.target.value })}
                />
              </label>

              <div className="admin-modal-grid">
                <label className="field">
                  <span className="field__label">Brand</span>
                  <input
                    className="input"
                    type="text"
                    value={form.brand}
                    onChange={(e) => setForm({ ...form, brand: e.target.value })}
                  />
                </label>
                <label className="field">
                  <span className="field__label">Category</span>
                  <select
                    className="select"
                    value={form.category}
                    onChange={(e) => setForm({ ...form, category: e.target.value })}
                  >
                    {CATEGORIES.map((option) => (
                      <option key={option}>{option}</option>
                    ))}
                  </select>
                </label>
              </div>

              <div className="admin-modal-grid">
                <label className="field">
                  <span className="field__label">Type</span>
                  <select className="select" value={form.type} onChange={(e) => setForm({ ...form, type: e.target.value })}>
                    {TYPES.map((option) => (
                      <option key={option}>{option}</option>
                    ))}
                  </select>
                </label>
                <label className="field">
                  <span className="field__label">Connectivity</span>
                  <select
                    className="select"
                    value={form.connectivity}
                    onChange={(e) => setForm({ ...form, connectivity: e.target.value })}
                  >
                    {CONNECTIVITY.map((option) => (
                      <option key={option}>{option}</option>
                    ))}
                  </select>
                </label>
              </div>

              <label className="field">
                <span className="field__label">Connector / Port</span>
                <input
                  className="input"
                  type="text"
                  value={form.connector}
                  onChange={(e) => setForm({ ...form, connector: e.target.value })}
                />
              </label>

              <div className="admin-modal-grid admin-modal-grid--3">
                <label className="field">
                  <span className="field__label">Price (₹)</span>
                  <input
                    className="input tabular"
                    type="number"
                    min="0"
                    step="0.01"
                    value={form.price}
                    onChange={(e) => setForm({ ...form, price: e.target.value })}
                  />
                </label>
                <label className="field">
                  <span className="field__label">MRP (₹)</span>
                  <input
                    className="input tabular"
                    type="number"
                    min="0"
                    step="0.01"
                    value={form.mrp}
                    onChange={(e) => setForm({ ...form, mrp: e.target.value })}
                  />
                </label>
                <label className="field">
                  <span className="field__label">Stock Qty</span>
                  <input
                    className="input tabular"
                    type="number"
                    min="0"
                    value={form.stock}
                    onChange={(e) => setForm({ ...form, stock: e.target.value })}
                  />
                </label>
              </div>

              <div className="admin-modal-grid">
                <label className="field">
                  <span className="field__label">Driver Size</span>
                  <input
                    className="input"
                    type="text"
                    value={form.driver}
                    onChange={(e) => setForm({ ...form, driver: e.target.value })}
                  />
                </label>
                <label className="field">
                  <span className="field__label">Battery / Cable</span>
                  <input
                    className="input"
                    type="text"
                    value={form.battery}
                    onChange={(e) => setForm({ ...form, battery: e.target.value })}
                  />
                </label>
              </div>

              <label className="field">
                <span className="field__label">Sound Signature</span>
                <select
                  className="select"
                  value={form.signature}
                  onChange={(e) => setForm({ ...form, signature: e.target.value })}
                >
                  {SIGNATURES.filter((item) => item.id !== 'all').map((item) => (
                    <option key={item.id} value={item.id}>
                      {item.label}
                    </option>
                  ))}
                </select>
              </label>

              <label className="field">
                <span className="field__label">Color Variants</span>
                <input
                  className="input"
                  type="text"
                  placeholder="Matte Black, Platinum Silver"
                  value={form.colors}
                  onChange={(e) => setForm({ ...form, colors: e.target.value })}
                />
              </label>

              <label className="field">
                <span className="field__label">Image Paths (comma separated)</span>
                <input
                  className="input mono-sm"
                  type="text"
                  value={form.images}
                  onChange={(e) => setForm({ ...form, images: e.target.value })}
                />
              </label>

              <label className="field">
                <span className="field__label">Description</span>
                <textarea
                  className="textarea"
                  rows={3}
                  value={form.description}
                  onChange={(e) => setForm({ ...form, description: e.target.value })}
                />
              </label>

              <label className="check">
                <input
                  type="checkbox"
                  checked={form.active}
                  onChange={(e) => setForm({ ...form, active: e.target.checked })}
                />
                Visible on storefront
              </label>

              {formError && <p className="field__error">{formError}</p>}

              <button type="submit" className="btn btn--primary btn--block" disabled={saving}>
                {saving ? 'Saving…' : 'Save Product'}
              </button>
            </form>
          </aside>
        </div>
      )}

      <Modal
        open={Boolean(deleteTarget)}
        onClose={() => !deleting && setDeleteTarget(null)}
        title="Delete this headphone?"
        footer={
          <>
            <button type="button" className="btn btn--ghost btn--sm" onClick={() => setDeleteTarget(null)} disabled={deleting}>
              Keep product
            </button>
            <button type="button" className="btn btn--danger btn--sm" onClick={confirmDelete} disabled={deleting}>
              {deleting ? 'Deleting…' : 'Delete'}
            </button>
          </>
        }
      >
        <p className="body-sm muted">
          {deleteTarget?.name} ({deleteTarget?.sku}) will be removed from the catalog and from /headphones
          immediately.{' '}
          {USE_MOCK
            ? 'In demo mode, this can be reset by clearing local storage.'
            : 'This permanently deletes the SKU from the database and removes it from active carts and wishlists.'}
        </p>
      </Modal>

      <Toast message={toast} onClose={() => setToast('')} />
    </AdminLayout>
  );
}
