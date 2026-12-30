import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import EmptyState from '../components/EmptyState';
import Icon from '../components/Icon';
import ProductCard from '../components/ProductCard';
import ProductImage from '../components/ProductImage';
import QtyStepper from '../components/QtyStepper';
import RatingStars from '../components/RatingStars';
import Toast from '../components/Toast';
import { useAuth } from '../context/AuthContext';
import { useCart } from '../context/CartContext';
import { useCatalog } from '../context/CatalogContext';
import { FREE_SHIPPING_THRESHOLD } from '../data/mockData';
import { createReview, fetchProduct, fetchRelated, fetchReviews } from '../services/api';
import {
  discountPercent,
  formatDate,
  formatNumber,
  formatPrice,
  stockLabel,
  stockTone,
} from '../utils/formatters';
import { productImage } from '../utils/images';

export default function ProductDetailPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { user, isAuthenticated } = useAuth();
  const { addItem, toggleWishlist, isWishlisted } = useCart();
  const { markViewed, refresh: refreshCatalog } = useCatalog();

  const [product, setProduct] = useState(null);
  const [related, setRelated] = useState([]);
  const [reviews, setReviews] = useState([]);
  const [loading, setLoading] = useState(true);
  const [notFound, setNotFound] = useState(false);
  const [colorIndex, setColorIndex] = useState(0);
  const [connectionIndex, setConnectionIndex] = useState(0);
  const [qty, setQty] = useState(1);
  const [mainImage, setMainImage] = useState(0);
  const [toast, setToast] = useState('');
  const [reviewRating, setReviewRating] = useState(5);
  const [reviewTitle, setReviewTitle] = useState('');
  const [reviewBody, setReviewBody] = useState('');
  const [reviewFilter, setReviewFilter] = useState('all');
  const [reviewBusy, setReviewBusy] = useState(false);

  useEffect(() => {
    let alive = true;
    setLoading(true);
    setNotFound(false);
    setColorIndex(0);
    setConnectionIndex(0);
    setQty(1);
    setMainImage(0);
    fetchProduct(id)
      .then((data) => {
        if (!alive) return;
        setProduct(data);
        markViewed(data.id);
        Promise.all([
          fetchReviews(data.id).catch(() => []),
          fetchRelated(data.id).catch(() => []),
        ]).then(([reviewList, relatedList]) => {
          if (!alive) return;
          setReviews(reviewList || []);
          setRelated(relatedList || []);
        });
      })
      .catch(() => alive && setNotFound(true))
      .finally(() => alive && setLoading(false));
    return () => {
      alive = false;
    };
  }, [id, markViewed]);

  const color = product?.colors?.[colorIndex] || { name: 'Standard', hex: '#1b192e' };
  const connection = product?.connections?.[connectionIndex] || { label: 'Standard', delta: 0 };
  const unitPrice = (product?.price || 0) + (connection.delta || 0);
  const variantStock = product ? Math.max(0, Number(product.stock) || 0) : 0;

  useEffect(() => {
    if (variantStock > 0 && qty > variantStock) setQty(variantStock);
  }, [variantStock, qty]);
  const sku = product
    ? `${product.sku}-${color.name.slice(0, 3).toUpperCase().replace(/\s/g, '')}`
    : '';

  const histogram = useMemo(() => {
    const total = reviews.length || 1;
    return [5, 4, 3, 2, 1].map((star) => {
      const count = reviews.filter((review) => review.rating === star).length;
      return { star, count, percent: Math.round((count / total) * 100) };
    });
  }, [reviews]);

  const filteredReviews = useMemo(() => {
    if (reviewFilter === 'all') return reviews;
    if (reviewFilter === 'low') return reviews.filter((review) => review.rating <= 3);
    return reviews.filter((review) => review.rating === Number(reviewFilter));
  }, [reviews, reviewFilter]);

  const wishlisted = product ? isWishlisted(product.id) : false;

  const handleAdd = useCallback(() => {
    const result = addItem(product, { qty, color: color.name, connection: connection.label });
    setToast(result.message);
    return result.ok;
  }, [addItem, product, qty, color.name, connection.label]);

  const handleBuyNow = () => {
    if (handleAdd()) navigate('/checkout');
  };

  const submitReview = async (event) => {
    event.preventDefault();
    if (!isAuthenticated) {
      navigate('/login?redirect=/product/' + id);
      return;
    }
    if (!reviewTitle.trim() || !reviewBody.trim()) {
      setToast('Add a headline and review text');
      return;
    }
    setReviewBusy(true);
    try {
      const safeParts = String(user?.name || 'Customer')
        .trim()
        .split(/\s+/)
        .filter(Boolean);
      const authorLabel = safeParts
        .map((part, index) => (index === 0 ? part : `${part[0]}.`))
        .join(' ');
      const review = await createReview({
        productId: product.id,
        author: authorLabel || 'Customer',
        rating: reviewRating,
        title: reviewTitle.trim(),
        body: reviewBody.trim(),
        variantLabel: `${color.name} / ${connection.label}`,
        verified: true,
      });
      setReviews((prev) => [review, ...prev]);
      setReviewTitle('');
      setReviewBody('');
      setReviewRating(5);
      setToast('Review published');
      fetchProduct(product.id)
        .then((fresh) => fresh && setProduct(fresh))
        .catch(() => {});
      refreshCatalog();
    } catch (err) {
      setToast(err.message);
    } finally {
      setReviewBusy(false);
    }
  };

  if (loading) {
    return (
      <main className="page">
        <div className="skeleton" style={{ height: 16, width: 320 }} />
        <div className="pdp-grid">
          <div className="skeleton" style={{ height: 460 }} />
          <div className="skeleton" style={{ height: 460 }} />
          <div className="skeleton" style={{ height: 460 }} />
        </div>
      </main>
    );
  }

  if (notFound || !product) {
    return (
      <main className="page">
        <EmptyState
          icon="headphones"
          title="This headphone is not in the catalog"
          text="The SKU may have been removed by an administrator. Browse the full headphone catalog instead."
          action={
            <Link to="/headphones" className="btn btn--primary btn--sm">
              Browse Headphones
            </Link>
          }
        />
      </main>
    );
  }

  const percent = discountPercent(unitPrice, product.mrp);
  const tone = stockTone(variantStock);

  return (
    <main className="page">
      <nav className="crumbs" aria-label="Breadcrumb">
        <Link to="/">Home</Link>
        <span>/</span>
        <Link to="/headphones">Headphones</Link>
        <span>/</span>
        <Link to={`/headphones?category=${encodeURIComponent(product.category)}`}>{product.category}</Link>
        <span>/</span>
        <span className="crumbs__current">{product.name}</span>
      </nav>

      <section className="pdp-grid">
        <div className="pdp-gallery">
          <div className="pdp-thumbs">
            {(product.images?.length ? product.images : [productImage(product)]).map((image, index) => (
              <button
                type="button"
                key={`${image}-${index}`}
                className={`pdp-thumb${mainImage === index ? ' pdp-thumb--active' : ''}`}
                onClick={() => setMainImage(index)}
                aria-label={`View image ${index + 1}`}
                aria-pressed={mainImage === index}
              >
                <ProductImage src={image} alt={`${product.name} view ${index + 1}`} />
              </button>
            ))}
          </div>
          <div className="pdp-main">
            <ProductImage
              src={product.images?.[mainImage] || productImage(product)}
              alt={`${product.brand} ${product.name}`}
            />
          </div>
        </div>

        <div className="pdp-info">
          <div className="pdp-head">
            <div className="pdp-head__row">
              <Link to={`/headphones?brand=${encodeURIComponent(product.brand)}`} className="label-md link">
                Visit the {product.brand} Store
              </Link>
              <span className="mono-sm muted">SKU: {sku}</span>
            </div>
            <h1>{product.title}</h1>
            <div className="pdp-rating">
              <span>{product.rating.toFixed(1)}</span>
              <RatingStars value={product.rating} size={14} />
              <a href="#reviews" className="link">
                {formatNumber(product.reviewsCount)} ratings
              </a>
            </div>
          </div>

          <div className="pdp-price-row">
            {percent > 0 && <span className="badge badge--discount">-{percent}%</span>}
            <span className="pdp-price">{formatPrice(unitPrice)}</span>
            {product.mrp > unitPrice && <span className="pdp-price-was">{formatPrice(product.mrp)}</span>}
          </div>

          <div className="variants">
            <div>
              <span className="variants__label">
                Color: <strong>{color.name}</strong>
              </span>
              <div className="variants__row">
                {product.colors.map((option, index) => (
                  <button
                    type="button"
                    key={option.name}
                    className={`variant${colorIndex === index ? ' variant--active' : ''}`}
                    onClick={() => setColorIndex(index)}
                    aria-pressed={colorIndex === index}
                  >
                    <span className="variant__swatch" style={{ background: option.hex }} />
                    {option.name}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <span className="variants__label">
                Connection Edition: <strong>{connection.label}</strong>
              </span>
              <div className="variants__row">
                {product.connections.map((option, index) => (
                  <button
                    type="button"
                    key={option.label}
                    className={`variant${connectionIndex === index ? ' variant--active' : ''}`}
                    onClick={() => setConnectionIndex(index)}
                    aria-pressed={connectionIndex === index}
                  >
                    {option.label}
                    {option.delta > 0 && !option.label.includes('₹') ? ` (+${formatPrice(option.delta)})` : ''}
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div>
            <h2 className="headline-sm" style={{ marginBottom: 8 }}>
              Technical Specifications
            </h2>
            <table className="specs">
              <tbody>
                {Object.entries(product.specs).map(([key, value]) => (
                  <tr key={key}>
                    <th scope="row">{key}</th>
                    <td className={key === 'Impedance' || key === 'Frequency' ? 'mono' : undefined}>{value}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <p className="body-sm muted">{product.description}</p>
        </div>

        <aside className="buybox" aria-label="Purchase options">
          <div className="buybox__price">
            <strong>{formatPrice(unitPrice)}</strong>
            {unitPrice >= FREE_SHIPPING_THRESHOLD && (
              <span className="badge badge--success">FREE 1-Day Delivery</span>
            )}
          </div>

          <p className={`buybox__stock${tone === 'low' ? ' buybox__stock--low' : ''}`}>
            {variantStock === 0 ? 'Out of stock — restocking' : stockLabel(variantStock)}
          </p>
          <p className="mono-sm muted">Variant SKU: {sku}</p>

          <div className="buybox__qty">
            <span>Quantity:</span>
            <QtyStepper
              value={qty}
              min={1}
              max={Math.max(1, variantStock)}
              onChange={setQty}
              label="Purchase quantity"
            />
          </div>

          <div className="buybox__actions">
            <button type="button" className="btn btn--primary btn--block" onClick={handleAdd} disabled={variantStock === 0}>
              <Icon name="cart" size={16} />
              Add to Cart
            </button>
            <button
              type="button"
              className="btn btn--secondary btn--block"
              onClick={handleBuyNow}
              disabled={variantStock === 0}
            >
              Buy Now
            </button>
            <button
              type="button"
              className="btn btn--ghost btn--block"
              onClick={() => {
                const added = toggleWishlist(product.id);
                setToast(added ? 'Added to wishlist' : 'Removed from wishlist');
              }}
              aria-pressed={wishlisted}
            >
              <Icon name="heart" size={15} filled={wishlisted} style={wishlisted ? { color: 'var(--discount)' } : undefined} />
              {wishlisted ? 'In Wishlist' : 'Add to Wishlist'}
            </button>
          </div>

          <div className="buybox__meta">
            <div>
              <span>Ships from</span>
              <span>SonicBay Fulfillment</span>
            </div>
            <div>
              <span>Warranty</span>
              <span>1-Year {product.brand} Official</span>
            </div>
            <div>
              <span>Returns</span>
              <span>
                <a href="#reviews">30-Day Audio Trial</a>
              </span>
            </div>
          </div>
        </aside>
      </section>

      <section className="reviews-grid" id="reviews">
        <div className="reviews-summary">
          <div>
            <h2 className="headline-md">Customer Reviews</h2>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginTop: 4 }}>
              <RatingStars value={product.rating} size={16} />
              <span className="label-lg tabular">{product.rating.toFixed(1)} out of 5</span>
            </div>
            <p className="body-sm muted tabular" style={{ marginTop: 2 }}>
              {formatNumber(product.reviewsCount)} verified headphone buyers
            </p>
          </div>

          <div className="rating-bars">
            {histogram.map((row) => (
              <div className="rating-bar" key={row.star}>
                <span className="rating-bar__label">{row.star}★</span>
                <div className="rating-bar__track">
                  <div className="rating-bar__fill" style={{ width: `${row.percent}%` }} />
                </div>
                <span className="rating-bar__value">{row.percent}%</span>
              </div>
            ))}
          </div>

          <form className="review-form" onSubmit={submitReview}>
            <h3>Write a Review</h3>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <span className="label-md muted">Rating:</span>
              <div className="star-picker" role="group" aria-label="Star rating picker">
                {[1, 2, 3, 4, 5].map((star) => (
                  <button
                    type="button"
                    key={star}
                    className="star-picker"
                    style={{ border: 0, background: 'none', padding: 0 }}
                    onClick={() => setReviewRating(star)}
                    aria-label={`${star} star${star > 1 ? 's' : ''}`}
                    aria-pressed={reviewRating === star}
                  >
                    <span className={star <= reviewRating ? 'on' : ''}>
                      <Icon name="star" size={18} filled={star <= reviewRating} />
                    </span>
                  </button>
                ))}
              </div>
            </div>
            <input
              className="input"
              type="text"
              placeholder="Review headline (e.g., Unmatched ANC on flights)"
              value={reviewTitle}
              onChange={(event) => setReviewTitle(event.target.value)}
              maxLength={80}
            />
            <textarea
              className="textarea"
              rows={3}
              placeholder="Share sound signature, comfort, and ANC performance..."
              value={reviewBody}
              onChange={(event) => setReviewBody(event.target.value)}
              maxLength={600}
            />
            <button type="submit" className="btn btn--primary btn--sm" disabled={reviewBusy}>
              {reviewBusy ? 'Submitting…' : 'Submit Review'}
            </button>
            {!isAuthenticated && (
              <p className="body-sm muted">
                Sign in to publish a verified review.{' '}
                <Link to={`/login?redirect=${encodeURIComponent(`/product/${id}`)}`} className="link">
                  Sign In →
                </Link>
              </p>
            )}
          </form>
        </div>

        <div className="review-list">
          <div className="review-list__head">
            <h3>Top Verified Reviews</h3>
            <select
              className="select"
              style={{ width: 'auto' }}
              aria-label="Filter reviews by rating"
              value={reviewFilter}
              onChange={(event) => setReviewFilter(event.target.value)}
            >
              <option value="all">All Ratings ({reviews.length})</option>
              <option value="5">5 Stars Only</option>
              <option value="4">4 Stars Only</option>
              <option value="low">3 Stars &amp; Below</option>
            </select>
          </div>

          {filteredReviews.length === 0 ? (
            <EmptyState
              icon="reviews"
              title="No reviews match this filter"
              text="Change the rating filter or write the first review for this SKU."
            />
          ) : (
            filteredReviews.map((review) => (
              <article className="review-item" key={review.id}>
                <div className="review-item__top">
                  <div className="review-item__author">
                    <span>{review.author}</span>
                    {review.verified && <span className="badge badge--success">Verified Purchase</span>}
                  </div>
                  <span className="review-item__date">{formatDate(review.date)}</span>
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                  <RatingStars value={review.rating} size={13} />
                  <h4 className="review-item__title">{review.title}</h4>
                </div>
                <p className="review-item__body">{review.body}</p>
              </article>
            ))
          )}
        </div>
      </section>

      {related.length > 0 && (
        <section aria-label="Similar headphones">
          <div className="section-head">
            <h2>Similar Headphones</h2>
            <Link to={`/headphones?category=${encodeURIComponent(product.category)}`}>Compare category →</Link>
          </div>
          <div className="product-grid">
            {related.map((item) => (
              <ProductCard key={item.id} product={item} />
            ))}
          </div>
        </section>
      )}

      <Toast message={toast} onClose={() => setToast('')} />
    </main>
  );
}
