import { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useCatalog } from '../context/CatalogContext';
import { filterProducts } from '../services/api';
import { formatPrice } from '../utils/formatters';
import { productImage } from '../utils/images';
import Icon from './Icon';
import ProductImage from './ProductImage';

const SCOPES = [
  { label: 'All Headphones', params: {} },
  { label: 'Wireless ANC', params: { category: 'Wireless ANC Over-Ear' } },
  { label: 'Wired 3.5mm', params: { connectivity: 'Wired' } },
  { label: 'USB-C', params: { connectivity: 'USB-C Digital' } },
  { label: 'TWS Earbuds', params: { type: 'TWS Earbuds' } },
  { label: 'Studio Monitor', params: { category: 'Studio Monitor' } },
  { label: 'IEMs', params: { type: 'IEM' } },
];

export default function SearchAutocomplete({ compact = false }) {
  const { activeProducts } = useCatalog();
  const navigate = useNavigate();
  const wrapRef = useRef(null);
  const inputRef = useRef(null);
  const [query, setQuery] = useState('');
  const [scope, setScope] = useState(0);
  const [open, setOpen] = useState(false);

  const allMatches = useMemo(() => {
    const q = query.trim();
    if (!q) return [];
    return filterProducts(activeProducts, { q, ...SCOPES[scope].params });
  }, [activeProducts, query, scope]);

  const results = allMatches.slice(0, 4);
  const matchCount = allMatches.length;

  useEffect(() => {
    function onClick(event) {
      if (wrapRef.current && !wrapRef.current.contains(event.target)) setOpen(false);
    }
    document.addEventListener('mousedown', onClick);
    return () => document.removeEventListener('mousedown', onClick);
  }, []);

  const goToResults = () => {
    const params = new URLSearchParams();
    if (query.trim()) params.set('q', query.trim());
    Object.entries(SCOPES[scope].params).forEach(([key, value]) => params.set(key, value));
    setOpen(false);
    navigate(`/headphones?${params.toString()}`);
  };

  const onSubmit = (event) => {
    event.preventDefault();
    goToResults();
  };

  return (
    <div className="search" ref={wrapRef}>
      <form className="search__form" onSubmit={onSubmit} role="search">
        {!compact && (
          <select
            className="search__select"
            aria-label="Headphone category"
            value={scope}
            onChange={(event) => setScope(Number(event.target.value))}
          >
            {SCOPES.map((item, index) => (
              <option key={item.label} value={index}>
                {item.label}
              </option>
            ))}
          </select>
        )}
        <input
          ref={inputRef}
          className="search__input"
          type="search"
          value={query}
          placeholder="Search headphones, IEMs, studio monitors, drivers..."
          autoComplete="off"
          aria-label="Search headphones"
          onChange={(event) => {
            setQuery(event.target.value);
            setOpen(true);
          }}
          onFocus={() => setOpen(true)}
          onKeyDown={(event) => {
            if (event.key === 'Escape') setOpen(false);
            if (event.key === 'Enter') {
              event.preventDefault();
              goToResults();
            }
          }}
        />
        <button type="submit" className="search__submit" aria-label="Search headphones">
          <Icon name="search" size={18} />
        </button>
      </form>

      {open && query.trim() && (
        <div className="search__dropdown">
          <div className="search__dropdown-head">
            <span>
              Live matches for “{query.trim()}” ({matchCount})
            </span>
            <button type="button" onClick={() => setOpen(false)}>
              Close
            </button>
          </div>
          {results.length === 0 ? (
            <p className="search__empty">
              No headphones match “{query.trim()}”. Try a driver size, codec, or brand.
            </p>
          ) : (
            <>
              {results.map((product) => (
                <button
                  type="button"
                  key={product.id}
                  className="search__result"
                  onClick={() => {
                    setOpen(false);
                    navigate(`/product/${product.id}`);
                  }}
                >
                  <ProductImage src={productImage(product)} alt={product.name} />
                  <span style={{ minWidth: 0 }}>
                    <span className="search__result-title truncate" style={{ display: 'block' }}>
                      {product.name}
                    </span>
                    <span className="search__result-meta">
                      {product.type} • {product.connectivity} • {product.connector}
                    </span>
                  </span>
                  <span className="search__result-price">{formatPrice(product.price)}</span>
                </button>
              ))}
              <button type="button" className="search__all" onClick={goToResults}>
                View all {matchCount} matching headphones in Catalog →
              </button>
            </>
          )}
        </div>
      )}
    </div>
  );
}
