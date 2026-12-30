import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import EmptyState from '../components/EmptyState';
import FilterSidebar from '../components/FilterSidebar';
import Icon from '../components/Icon';
import LoadingSkeleton from '../components/LoadingSkeleton';
import ProductCard from '../components/ProductCard';
import { useCatalog } from '../context/CatalogContext';
import { fetchProducts } from '../services/api';
import { formatNumber, formatPrice } from '../utils/formatters';

const ARRAY_KEYS = ['category', 'connectivity', 'type', 'brand', 'connector', 'feature'];
const SORT_OPTIONS = [
  { value: 'featured', label: 'Featured' },
  { value: 'price-asc', label: 'Price: Low to High' },
  { value: 'price-desc', label: 'Price: High to Low' },
  { value: 'rating', label: 'Highest Rated' },
  { value: 'newest', label: 'Newest Arrivals' },
];
const PAGE_SIZE = 9;

const FILTER_LABELS = {
  category: 'Category',
  connectivity: 'Connectivity',
  type: 'Type',
  brand: 'Brand',
  connector: 'Connector',
  feature: 'Feature',
};

function readFilters(params) {
  const filters = {
    q: params.get('q') || '',
    sort: params.get('sort') || 'featured',
    page: Number(params.get('page')) || 1,
    minPrice: params.get('minPrice') || '',
    maxPrice: params.get('maxPrice') || '',
    rating: params.get('rating') || '',
    signature: params.get('signature') || 'all',
    deals: params.get('deals') === 'true',
  };
  ARRAY_KEYS.forEach((key) => {
    const raw = params.get(key);
    filters[key] = raw ? raw.split(',').filter(Boolean) : [];
  });
  return filters;
}

export default function CatalogPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const { activeProducts } = useCatalog();
  const [result, setResult] = useState({ items: [], total: 0, page: 1, pages: 1 });
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [retryCount, setRetryCount] = useState(0);
  const [filtersOpen, setFiltersOpen] = useState(false);

  const filters = useMemo(() => readFilters(searchParams), [searchParams]);

  useEffect(() => {
    let alive = true;
    setLoading(true);
    setLoadError('');
    fetchProducts({
      q: filters.q,
      category: filters.category,
      connectivity: filters.connectivity,
      type: filters.type,
      brand: filters.brand,
      connector: filters.connector,
      feature: filters.feature,
      signature: filters.signature,
      minPrice: filters.minPrice,
      maxPrice: filters.maxPrice,
      rating: filters.rating,
      deals: filters.deals ? 'true' : '',
      sort: filters.sort,
      page: filters.page,
      pageSize: PAGE_SIZE,
    })
      .then((data) => {
        if (alive) setResult(data);
      })
      .catch((err) => {
        if (alive) setLoadError(err?.message || 'Unable to load headphones right now.');
      })
      .finally(() => alive && setLoading(false));
    return () => {
      alive = false;
    };
  }, [filters, retryCount]);

  const updateParams = useCallback(
    (patch, { resetPage = true } = {}) => {
      const next = new URLSearchParams(searchParams);
      Object.entries(patch).forEach(([key, value]) => {
        if (Array.isArray(value)) {
          if (value.length) next.set(key, value.join(','));
          else next.delete(key);
        } else if (value === '' || value === null || value === undefined || value === 'all' || value === false) {
          next.delete(key);
        } else {
          next.set(key, String(value));
        }
      });
      if (resetPage) next.delete('page');
      setSearchParams(next, { replace: true });
    },
    [searchParams, setSearchParams],
  );

  const clearAll = () => setSearchParams(new URLSearchParams(), { replace: true });

  const removeChip = (key, value) => {
    if (ARRAY_KEYS.includes(key)) {
      updateParams({ [key]: filters[key].filter((item) => item !== value) });
    } else if (key === 'price') {
      updateParams({ minPrice: '', maxPrice: '' });
    } else {
      updateParams({ [key]: '' });
    }
  };

  const chips = useMemo(() => {
    const list = [];
    ARRAY_KEYS.forEach((key) => {
      filters[key].forEach((value) => list.push({ key, value, label: value }));
    });
    if (filters.minPrice || filters.maxPrice) {
      list.push({
        key: 'price',
        value: 'price',
        label: `${filters.minPrice ? formatPrice(filters.minPrice) : formatPrice(0)} – ${filters.maxPrice ? formatPrice(filters.maxPrice) : 'Any'}`,
      });
    }
    if (filters.rating) list.push({ key: 'rating', value: filters.rating, label: `${filters.rating}★ & Up` });
    if (filters.signature && filters.signature !== 'all') {
      list.push({ key: 'signature', value: filters.signature, label: `Tuning: ${filters.signature}` });
    }
    if (filters.q) list.push({ key: 'q', value: filters.q, label: `“${filters.q}”` });
    if (filters.deals) list.push({ key: 'deals', value: 'true', label: 'Deals only' });
    return list;
  }, [filters]);

  const activeCount =
    ARRAY_KEYS.reduce((sum, key) => sum + filters[key].length, 0) +
    (filters.minPrice || filters.maxPrice ? 1 : 0) +
    (filters.rating ? 1 : 0) +
    (filters.signature !== 'all' ? 1 : 0);

  const start = result.total === 0 ? 0 : (result.page - 1) * PAGE_SIZE + 1;
  const end = Math.min(result.page * PAGE_SIZE, result.total);

  return (
    <main className="page page--tight">
      <section className="catalog-toolbar" aria-label="Active filters and sorting">
        <div className="chips">
          <span className="chips__count">
            {loading ? 'Loading headphones…' : `Showing ${start}–${end} of ${formatNumber(result.total)} headphones`}
          </span>
          {chips.map((chip) => (
            <button
              type="button"
              key={`${chip.key}-${chip.value}`}
              className="chip"
              onClick={() => removeChip(chip.key, chip.value)}
              aria-label={`Remove filter ${chip.label}`}
            >
              {chip.label}
              <Icon name="close" size={12} />
            </button>
          ))}
          {chips.length > 0 && (
            <button type="button" className="chips__clear" onClick={clearAll}>
              Clear all
            </button>
          )}
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
          <button
            type="button"
            className="btn btn--ghost btn--sm filters-toggle"
            onClick={() => setFiltersOpen((open) => !open)}
            aria-expanded={filtersOpen}
          >
            <Icon name="filter" size={14} /> Filters ({activeCount})
          </button>
          <label className="catalog-sort">
            Sort by:
            <select
              className="select"
              value={filters.sort}
              onChange={(event) => updateParams({ sort: event.target.value }, { resetPage: true })}
              aria-label="Sort headphones"
            >
              {SORT_OPTIONS.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
          </label>
        </div>
      </section>

      <div className="catalog-layout">
        <FilterSidebar
          filters={filters}
          products={activeProducts}
          onChange={updateParams}
          onClear={clearAll}
          activeCount={activeCount}
          closed={!filtersOpen}
        />

        <div className="catalog-results">
          {loading ? (
            <LoadingSkeleton count={6} className="catalog-grid" />
          ) : loadError ? (
            <EmptyState
              icon="error"
              title="Could not load catalog"
              text={loadError}
              action={
                <button
                  type="button"
                  className="btn btn--primary btn--sm"
                  onClick={() => setRetryCount((n) => n + 1)}
                >
                  Retry
                </button>
              }
            />
          ) : result.items.length === 0 ? (
            <EmptyState
              icon="filter-off"
              title="No headphones match your filters"
              text="Try removing a brand, raising the price ceiling, or resetting all filters."
              action={
                <button type="button" className="btn btn--ghost btn--sm" onClick={clearAll}>
                  Reset Filters
                </button>
              }
            />
          ) : (
            <div className="catalog-grid">
              {result.items.map((product) => (
                <ProductCard key={product.id} product={product} />
              ))}
            </div>
          )}

          {!loading && result.items.length > 0 && (
            <nav className="pagination" aria-label="Catalog pagination">
              <span className="body-sm muted tabular">
                Page {result.page} of {result.pages} ({formatNumber(result.total)} total results)
              </span>
              <div className="pagination__pages">
                <button
                  type="button"
                  className="pagination__btn"
                  disabled={result.page <= 1}
                  onClick={() => updateParams({ page: result.page - 1 }, { resetPage: false })}
                >
                  Prev
                </button>
                {Array.from({ length: result.pages }).map((_, index) => (
                  <button
                    key={index}
                    type="button"
                    className={`pagination__btn${result.page === index + 1 ? ' pagination__btn--active' : ''}`}
                    aria-current={result.page === index + 1 ? 'page' : undefined}
                    onClick={() => updateParams({ page: index + 1 }, { resetPage: false })}
                  >
                    {index + 1}
                  </button>
                ))}
                <button
                  type="button"
                  className="pagination__btn"
                  disabled={result.page >= result.pages}
                  onClick={() => updateParams({ page: result.page + 1 }, { resetPage: false })}
                >
                  Next
                </button>
              </div>
            </nav>
          )}

          <p className="body-sm muted">
            All {formatNumber(activeProducts.length)} headphone SKUs are headphones only — no speakers, phones, or
            unrelated products. <Link to="/headphones" className="link">Browse everything →</Link>
          </p>
        </div>
      </div>
    </main>
  );
}
