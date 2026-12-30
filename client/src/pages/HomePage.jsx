import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import EmptyState from '../components/EmptyState';
import HeroStage from '../components/HeroStage';
import LoadingSkeleton from '../components/LoadingSkeleton';
import ProductCard from '../components/ProductCard';
import SoundSignatureMatcher from '../components/SoundSignatureMatcher';
import TelemetryBar from '../components/TelemetryBar';
import { useCatalog } from '../context/CatalogContext';
import { CATEGORY_TILES, SIGNATURES } from '../data/mockData';
import { fetchHomeProducts } from '../services/api';
import { formatNumber } from '../utils/formatters';
import { productImage } from '../utils/images';
import ProductImage from '../components/ProductImage';

export default function HomePage() {
  const { activeProducts, recentProducts, loading: catalogLoading } = useCatalog();
  const [rows, setRows] = useState({ trending: [], bestSellers: [] });
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [signature, setSignature] = useState('all');

  useEffect(() => {
    let alive = true;
    setLoading(true);
    setLoadError('');
    fetchHomeProducts()
      .then((data) => {
        if (!alive) return;
        setRows({ trending: data.trending || [], bestSellers: data.bestSellers || [] });
      })
      .catch((err) => {
        if (alive) setLoadError(err?.message || 'Unable to load storefront highlights.');
      })
      .finally(() => alive && setLoading(false));
    return () => {
      alive = false;
    };
  }, []);

  const allMatches = useMemo(
    () =>
      signature === 'all'
        ? []
        : activeProducts.filter((product) => product.signature === signature),
    [signature, activeProducts],
  );
  const matches = useMemo(() => allMatches.slice(0, 3), [allMatches]);
  const matchedIds = useMemo(() => new Set(allMatches.map((p) => p.id)), [allMatches]);

  return (
    <main className="page">
      <TelemetryBar />

      <HeroStage />

      <section aria-label="Browse by headphone architecture">
        <div className="section-head">
          <h2>Shop by Headphone Architecture</h2>
          <Link to="/headphones">View full catalog ({formatNumber(activeProducts.length)} models) →</Link>
        </div>
        <div className="tiles">
          {CATEGORY_TILES.map((tile) => (
            <Link className="tile" to={tile.to} key={tile.title}>
              <ProductImage src={productImage(tile)} alt={tile.alt} />
              <div className="tile__body">
                <h3 className="tile__title">{tile.title}</h3>
                <p className="tile__meta">{tile.meta}</p>
                <span className="tile__cta">{tile.cta} →</span>
              </div>
            </Link>
          ))}
        </div>
      </section>

      <SoundSignatureMatcher
        signature={signature}
        onChange={setSignature}
        onReset={() => setSignature('all')}
        products={activeProducts}
      />

      {signature !== 'all' && (
        <section aria-label="Matching headphones">
          <div className="section-head">
            <h2>
              {SIGNATURES.find((s) => s.id === signature)?.label} matches ({allMatches.length})
            </h2>
            <Link to={`/headphones?signature=${signature}`}>Filter all matches →</Link>
          </div>
          {matches.length === 0 ? (
            <EmptyState
              title="No headphones in this tuning yet"
              text="Reset the matcher to see the full warehouse inventory."
              action={
                <button type="button" className="btn btn--ghost btn--sm" onClick={() => setSignature('all')}>
                  Reset Matcher
                </button>
              }
            />
          ) : (
            <div className="product-grid product-grid--3">
              {matches.map((product) => (
                <ProductCard key={product.id} product={product} highlight />
              ))}
            </div>
          )}
        </section>
      )}

      <section aria-label="Trending Deals">
        <div className="section-head">
          <h2>Trending Deals</h2>
          <Link to="/headphones?deals=true&sort=rating">See all deals →</Link>
        </div>
        {loading ? (
          <LoadingSkeleton count={4} />
        ) : loadError ? (
          <EmptyState icon="error" title="Could not load deals" text={loadError} />
        ) : (
          <div className="product-grid">
            {rows.trending.map((product) => (
              <ProductCard key={product.id} product={product} highlight={matchedIds.has(product.id)} />
            ))}
          </div>
        )}
      </section>

      <section aria-label="Best Sellers">
        <div className="section-head">
          <h2>Best Sellers</h2>
          <Link to="/headphones?sort=rating">Explore top rated →</Link>
        </div>
        {loading ? (
          <LoadingSkeleton count={4} />
        ) : loadError ? (
          <EmptyState icon="error" title="Could not load best sellers" text={loadError} />
        ) : (
          <div className="product-grid">
            {rows.bestSellers.map((product) => (
              <ProductCard key={product.id} product={product} highlight={matchedIds.has(product.id)} />
            ))}
          </div>
        )}
      </section>

      <section aria-label="Recently Viewed">
        <div className="section-head">
          <h2>Recently Viewed</h2>
          <span className="section-head__note">Synced to {recentProducts.length ? 'your session' : 'this device'}</span>
        </div>
        {catalogLoading ? (
          <LoadingSkeleton count={2} />
        ) : recentProducts.length === 0 ? (
          <EmptyState
            icon="headphones"
            title="No recently viewed headphones"
            text="Open a product to keep it here for quick comparison."
            action={
              <Link to="/headphones" className="btn btn--ghost btn--sm">
                Browse Headphones
              </Link>
            }
          />
        ) : (
          <div className="product-grid">
            {recentProducts.map((product) => (
              <ProductCard key={product.id} product={product} />
            ))}
          </div>
        )}
      </section>
    </main>
  );
}
