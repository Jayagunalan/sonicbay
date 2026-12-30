import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import * as api from '../services/api';

const CatalogContext = createContext(null);
const RECENT_KEY = 'sb_recent_inr_v2';
const MAX_RECENT = 4;

function readRecent() {
  try {
    const raw = window.localStorage.getItem(RECENT_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function CatalogProvider({ children }) {
  const [products, setProducts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [recentIds, setRecentIds] = useState(readRecent);

  const refresh = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const list = await api.fetchCatalog();
      setProducts(list);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    refresh();
  }, [refresh]);

  useEffect(() => {
    try {
      window.localStorage.setItem(RECENT_KEY, JSON.stringify(recentIds));
    } catch {
      /* ignore quota errors */
    }
  }, [recentIds]);

  const markViewed = useCallback((productId) => {
    setRecentIds((prev) => [productId, ...prev.filter((id) => id !== productId)].slice(0, MAX_RECENT));
  }, []);

  const clearRecent = useCallback(() => setRecentIds([]), []);

  const addProduct = useCallback(async (payload) => {
    const product = await api.createProduct(payload);
    setProducts((prev) => [product, ...prev]);
    return product;
  }, []);

  const updateProduct = useCallback(async (id, payload) => {
    const product = await api.updateProduct(id, payload);
    setProducts((prev) => prev.map((p) => (p.id === id ? product : p)));
    return product;
  }, []);

  const removeProduct = useCallback(async (id) => {
    await api.deleteProduct(id);
    setProducts((prev) => prev.filter((p) => p.id !== id));
  }, []);

  const search = useCallback(
    (query, limit = 5) => {
      const q = String(query || '').trim().toLowerCase();
      if (!q) return [];
      return products
        .filter((p) => p.active !== false)
        .filter((p) =>
          `${p.name} ${p.title} ${p.brand} ${p.sku} ${p.category} ${p.type} ${p.connectivity}`
            .toLowerCase()
            .includes(q),
        )
        .slice(0, limit);
    },
    [products],
  );

  const activeProducts = useMemo(() => products.filter((p) => p.active !== false), [products]);
  const brands = useMemo(
    () => [...new Set(activeProducts.map((p) => p.brand))].sort(),
    [activeProducts],
  );

  const getProduct = useCallback(
    (id) => products.find((p) => p.id === id) || null,
    [products],
  );

  const recentProducts = useMemo(
    () => recentIds.map((id) => products.find((p) => p.id === id)).filter(Boolean),
    [recentIds, products],
  );

  const value = useMemo(
    () => ({
      products,
      activeProducts,
      loading,
      error,
      brands,
      recentProducts,
      markViewed,
      clearRecent,
      refresh,
      addProduct,
      updateProduct,
      removeProduct,
      search,
      getProduct,
    }),
    [
      products,
      activeProducts,
      loading,
      error,
      brands,
      recentProducts,
      markViewed,
      clearRecent,
      refresh,
      addProduct,
      updateProduct,
      removeProduct,
      search,
      getProduct,
    ],
  );

  return <CatalogContext.Provider value={value}>{children}</CatalogContext.Provider>;
}

export function useCatalog() {
  const context = useContext(CatalogContext);
  if (!context) throw new Error('useCatalog must be used inside CatalogProvider');
  return context;
}
