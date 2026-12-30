import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useCart } from '../context/CartContext';
import { formatPrice, discountPercent, stockLabel, stockTone } from '../utils/formatters';
import { productImage } from '../utils/images';
import Icon from './Icon';
import ProductImage from './ProductImage';
import RatingStars from './RatingStars';

const CONNECTION_SHORT = {
  Wireless: 'BT 5.3',
  'Dual-Mode (Wired + BT)': 'Dual-Mode',
  '2.4GHz Low-Latency': '2.4GHz',
  'USB-C Digital': 'USB-C',
};

export default function ProductCard({ product, showRating = true, highlight = false }) {
  const { addItem, toggleWishlist, isWishlisted } = useCart();
  const [added, setAdded] = useState(false);
  const [blocked, setBlocked] = useState('');

  const percent = discountPercent(product.price, product.mrp);
  const tone = stockTone(product.stock);
  const wished = isWishlisted(product.id);

  useEffect(() => {
    if (!added) return undefined;
    const timer = setTimeout(() => setAdded(false), 1200);
    return () => clearTimeout(timer);
  }, [added]);

  useEffect(() => {
    if (!blocked) return undefined;
    const timer = setTimeout(() => setBlocked(''), 2200);
    return () => clearTimeout(timer);
  }, [blocked]);

  const handleAdd = () => {
    const result = addItem(product, { qty: 1 });
    if (result.ok) setAdded(true);
    else setBlocked(result.message);
  };

  return (
    <article
      className="pcard"
      style={highlight ? { borderColor: 'var(--primary)', boxShadow: '0 0 0 1px var(--primary)' } : undefined}
    >
      <div className="pcard__body">
        <div className="pcard__media">
          <Link to={`/product/${product.id}`} aria-label={product.title} style={{ width: '100%', height: '100%' }}>
            <ProductImage src={productImage(product)} alt={product.name} />
          </Link>
          <button
            type="button"
            className={`pcard__wish${wished ? ' pcard__wish--on' : ''}`}
            aria-label={wished ? 'Remove from wishlist' : 'Add to wishlist'}
            aria-pressed={wished}
            onClick={() => toggleWishlist(product.id)}
          >
            <Icon name="heart" size={14} filled={wished} />
          </button>
        </div>

        <div className="pcard__meta">
          <span className="pcard__brand">{product.brand}</span>
          <span className="badge badge--neutral">
            {product.type} •{' '}
            {CONNECTION_SHORT[product.connectivity] || product.connectivity}
          </span>
        </div>

        <Link to={`/product/${product.id}`}>
          <h3 className="pcard__title line-clamp-2">{product.title}</h3>
        </Link>

        {showRating && (
          <div className="pcard__rating">
            <RatingStars value={product.rating} size={13} />
            <span>{product.rating.toFixed(1)}</span>
            <Link to={`/product/${product.id}#reviews`} className="pcard__reviews">
              ({product.reviewsCount.toLocaleString('en-IN')})
            </Link>
          </div>
        )}

        <div className="pcard__price">
          <span className="pcard__price-now">{formatPrice(product.price)}</span>
          {percent > 0 && (
            <>
              <span className="pcard__price-was">{formatPrice(product.mrp)}</span>
              <span className="badge badge--discount">-{percent}%</span>
            </>
          )}
        </div>

        <span
          className={`pcard__stock${tone === 'low' ? ' pcard__stock--low' : tone === 'out' ? ' pcard__stock--out' : ''}`}
        >
          {stockLabel(product.stock)}
        </span>
      </div>

      <footer>
        <button
          type="button"
          className="btn btn--primary btn--block"
          onClick={handleAdd}
          disabled={product.stock <= 0}
        >
          {product.stock <= 0 ? 'Out of Stock' : added ? 'Added to Cart ✓' : blocked || 'Add to Cart'}
        </button>
      </footer>
    </article>
  );
}
