import { useEffect, useState } from 'react';
import RatingStars from './RatingStars';

const CONNECTIVITY = [
  'Wired',
  'Wireless',
  'Dual-Mode (Wired + BT)',
  '2.4GHz Low-Latency',
  'USB-C Digital',
];
const TYPES = [
  'Over-Ear',
  'On-Ear',
  'TWS Earbuds',
  'IEM',
  'Neckband',
  'Gaming Headset',
  'Open-Back',
  'Bone Conduction',
];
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

const PRICE_BUCKETS = [
  { label: 'Under ₹5,000', min: '', max: 5000 },
  { label: '₹5,000–₹15,000', min: 5000, max: 15000 },
  { label: '₹15,000–₹30,000', min: 15000, max: 30000 },
  { label: 'Over ₹30,000', min: 30000, max: '' },
];

function toggle(list, value) {
  return list.includes(value) ? list.filter((item) => item !== value) : [...list, value];
}

export default function FilterSidebar({
  filters,
  onChange,
  onClear,
  activeCount,
  products = [],
  closed = false,
}) {
  const connectors = [...new Set(products.map((p) => p.connector).filter(Boolean))].sort();
  const features = [...new Set(products.flatMap((p) => p.features || []).filter(Boolean))].sort();
  const brands = [...new Set(products.map((p) => p.brand).filter(Boolean))].sort();
  const [minDraft, setMinDraft] = useState(filters.minPrice);
  const [maxDraft, setMaxDraft] = useState(filters.maxPrice);

  useEffect(() => {
    setMinDraft(filters.minPrice);
    setMaxDraft(filters.maxPrice);
  }, [filters.minPrice, filters.maxPrice]);

  useEffect(() => {
    if (minDraft === filters.minPrice && maxDraft === filters.maxPrice) return undefined;
    const timer = window.setTimeout(() => {
      onChange({ minPrice: minDraft, maxPrice: maxDraft });
    }, 300);
    return () => window.clearTimeout(timer);
  }, [minDraft, maxDraft, filters.minPrice, filters.maxPrice, onChange]);

  return (
    <aside className={`filters${closed ? ' filters--closed' : ''}`} aria-label="Headphone filters">
      <div className="filters__head">
        <h2>Filters</h2>
        <span className="filters__count">{activeCount} active</span>
      </div>

      <fieldset className="filter-group">
        <legend>Connectivity</legend>
        {CONNECTIVITY.map((option) => (
          <label className="check" key={option}>
            <input
              type="checkbox"
              checked={filters.connectivity.includes(option)}
              onChange={() => onChange({ connectivity: toggle(filters.connectivity, option) })}
            />
            {option}
          </label>
        ))}
      </fieldset>

      <fieldset className="filter-group">
        <legend>Type</legend>
        {TYPES.map((option) => (
          <label className="check" key={option}>
            <input
              type="checkbox"
              checked={filters.type.includes(option)}
              onChange={() => onChange({ type: toggle(filters.type, option) })}
            />
            {option === 'IEM' ? 'IEM (In-Ear Monitor)' : option}
          </label>
        ))}
      </fieldset>

      <fieldset className="filter-group">
        <legend>Category</legend>
        {CATEGORIES.map((option) => (
          <label className="check" key={option}>
            <input
              type="checkbox"
              checked={filters.category.includes(option)}
              onChange={() => onChange({ category: toggle(filters.category, option) })}
            />
            {option}
          </label>
        ))}
      </fieldset>

      <fieldset className="filter-group">
        <legend>Connector / Port</legend>
        {connectors.map((option) => (
          <label className="check" key={option}>
            <input
              type="checkbox"
              checked={filters.connector.includes(option)}
              onChange={() => onChange({ connector: toggle(filters.connector, option) })}
            />
            {option}
          </label>
        ))}
      </fieldset>

      <fieldset className="filter-group">
        <legend>Features</legend>
        {features.map((option) => (
          <label className="check" key={option}>
            <input
              type="checkbox"
              checked={filters.feature.includes(option)}
              onChange={() => onChange({ feature: toggle(filters.feature, option) })}
            />
            {option}
          </label>
        ))}
      </fieldset>

      <fieldset className="filter-group">
        <legend>Price Range (₹)</legend>
        <div className="chips" style={{ gap: 6 }}>
          {PRICE_BUCKETS.map((bucket) => (
            <button
              key={bucket.label}
              type="button"
              className="chip"
              style={{ fontSize: 11, padding: '3px 8px' }}
              onClick={() => {
                setMinDraft(String(bucket.min));
                setMaxDraft(String(bucket.max));
                onChange({ minPrice: bucket.min, maxPrice: bucket.max });
              }}
            >
              {bucket.label}
            </button>
          ))}
        </div>
        <div className="filter-price">
          <input
            className="input tabular"
            type="number"
            min="0"
            placeholder="Min"
            aria-label="Minimum price"
            value={minDraft}
            onChange={(event) => {
              const raw = event.target.value;
              setMinDraft(raw === '' ? '' : String(Math.max(0, Number(raw) || 0)));
            }}
          />
          <input
            className="input tabular"
            type="number"
            min="0"
            placeholder="Max"
            aria-label="Maximum price"
            value={maxDraft}
            onChange={(event) => {
              const raw = event.target.value;
              setMaxDraft(raw === '' ? '' : String(Math.max(0, Number(raw) || 0)));
            }}
          />
        </div>
      </fieldset>

      <fieldset className="filter-group">
        <legend>Customer Rating</legend>
        {[4, 3].map((option) => (
          <label className="check" key={option}>
            <input
              type="radio"
              name="rating"
              checked={String(filters.rating) === String(option)}
              onChange={() => onChange({ rating: option })}
            />
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
              <RatingStars value={option} size={13} /> &amp; Up ({option}.0+)
            </span>
          </label>
        ))}
        <label className="check">
          <input
            type="radio"
            name="rating"
            checked={!filters.rating}
            onChange={() => onChange({ rating: '' })}
          />
          Any rating
        </label>
      </fieldset>

      <fieldset className="filter-group">
        <legend>Brand</legend>
        {brands.map((option) => (
          <label className="check" key={option}>
            <input
              type="checkbox"
              checked={filters.brand.includes(option)}
              onChange={() => onChange({ brand: toggle(filters.brand, option) })}
            />
            {option} ({products.filter((p) => p.brand === option).length})
          </label>
        ))}
      </fieldset>

      <button type="button" className="btn btn--ghost btn--sm filters__reset" onClick={onClear}>
        Reset Filters
      </button>
    </aside>
  );
}
