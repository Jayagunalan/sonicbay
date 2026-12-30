import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { useCatalog } from '../context/CatalogContext';
import { discountPercent, formatPrice } from '../utils/formatters';
import Icon from './Icon';
import ProductImage from './ProductImage';
import { productImage } from '../utils/images';

const SLIDES = [
  {
    sku: 'SNY-XM5-BLK-BT',
    headline: 'Flagship ANC & Studio Reference Markdown',
    blurb: 'Save up to ₹14,000 on the WH-1000XM5, HD 650 and DT 770 Pro. Live warehouse inventory, same-day dispatch.',
    specs: ['4Hz–40kHz Hi-Res', 'LDAC 990kbps', '300Ω Reference'],
    cta: 'Shop Active Deals',
    to: '/headphones?deals=true',
  },
  {
    sku: 'SEN-HD650-OB',
    headline: 'Open-Back Reference at 300Ω',
    blurb: 'Matched transducer pairs, detachable OFC cable and a 10 Hz–41 kHz response. Ready to ship.',
    specs: ['10Hz–41kHz', '300Ω Matched', 'Open-Back Stage'],
    cta: 'Inspect HD 650',
    toProduct: true,
  },
  {
    sku: 'TEC-AZ80-TWS',
    headline: 'TWS ANC from ₹20,499',
    blurb: 'Three-point multipoint, LDAC and IPX4. Limited units left in the Bengaluru warehouse.',
    specs: ['LDAC 990kbps', 'IPX4 Sweat', '3-Point Multipoint'],
    cta: 'Shop TWS Earbuds',
    to: '/headphones?type=TWS+Earbuds',
  },
];

const pad = (value) => String(value).padStart(2, '0');

export default function HeroStage() {
  const { products } = useCatalog();
  const [index, setIndex] = useState(0);
  const [seconds, setSeconds] = useState(4 * 3600 + 18 * 60 + 22);

  useEffect(() => {
    const timer = setInterval(() => setSeconds((s) => (s <= 0 ? 4 * 3600 : s - 1)), 1000);
    return () => clearInterval(timer);
  }, []);

  useEffect(() => {
    const timer = setInterval(() => setIndex((i) => (i + 1) % SLIDES.length), 8000);
    return () => clearInterval(timer);
  }, []);

  const slide = SLIDES[index];
  /* Match by SKU: mock products use `hp-00x` ids, MongoDB uses ObjectIds. */
  const product = products.find((item) => item.sku === slide.sku) || null;
  const percent = useMemo(
    () => (product ? discountPercent(product.price, product.mrp) : 25),
    [product],
  );

  const time = `${pad(Math.floor(seconds / 3600))}:${pad(Math.floor((seconds % 3600) / 60))}:${pad(seconds % 60)}`;

  return (
    <section className="hero" aria-label="Featured headphone deals">
      <div className="hero__copy">
        <div className="hero__eyebrow">
          <span className="badge badge--discount">LIMITED FLASH DEAL • {percent > 0 ? percent : 25}% OFF</span>
          <span className="hero__ends tabular">ENDS IN {time}</span>
          <span className="eq" aria-hidden="true">
            <span />
            <span />
            <span />
            <span />
            <span />
          </span>
        </div>

        <h1 className="hero__title">{slide.headline}</h1>
        <p className="hero__sub">{slide.blurb}</p>

        <div className="hero__specs">
          {slide.specs.map((spec, specIndex) => (
            <span key={spec} className={`hero__spec${specIndex === 0 ? ' hero__spec--mint' : ''}`}>
              {spec}
            </span>
          ))}
        </div>

        <div className="hero__actions">
          <Link
            to={slide.toProduct ? (product ? `/product/${product.id}` : '/headphones?category=Open-Back') : slide.to}
            className="btn btn--primary"
          >
            {slide.cta}
          </Link>
          <Link to={product ? `/product/${product.id}` : '/headphones'} className="hero__ghost">
            <Icon name="headphones" size={15} style={{ color: 'var(--primary)' }} />
            Inspect Acoustic Specs
          </Link>
          <div className="hero__dots" aria-label="Carousel slides">
            {SLIDES.map((item, dotIndex) => (
              <button
                key={item.sku}
                type="button"
                className={`hero__dot${dotIndex === index ? ' hero__dot--active' : ''}`}
                aria-label={`Show slide ${dotIndex + 1}`}
                aria-current={dotIndex === index}
                onClick={() => setIndex(dotIndex)}
              />
            ))}
          </div>
        </div>
      </div>

      <div className="hero__stage">
        <span className="hero__ring" aria-hidden="true" />
        <span className="hero__ring hero__ring--2" aria-hidden="true" />
        <ProductImage
          className="hero__image"
          src={productImage(product)}
          alt={product ? product.name : 'Featured headphones'}
        />
        <div className="hero__tag">
          <span className="hero__tag-dot" aria-hidden="true" />
          {product ? `${product.sku} • ${formatPrice(product.price)}` : 'SONICBAY • Live'}
        </div>
        <span className="eq eq--lg" aria-hidden="true" style={{ position: 'absolute', left: 16, bottom: 16, zIndex: 2 }}>
          <span />
          <span />
          <span />
          <span />
          <span />
        </span>
      </div>
    </section>
  );
}
