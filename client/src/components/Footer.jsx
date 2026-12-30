import { Link } from 'react-router-dom';
import Icon from './Icon';

export default function Footer() {
  return (
    <footer className="footer">
      <div className="footer__inner">
        <div className="footer__brand">
          <Icon name="headphones" size={18} />
          <span className="footer__name">SonicBay Audio Retail</span>
          <span className="footer__tag">Headphones-Only Marketplace</span>
        </div>
        <div className="footer__links">
          <Link to="/headphones">All Headphones</Link>
          <Link to="/orders">Live Order Tracking</Link>
          <Link to="/cart">Cart &amp; Checkout</Link>
          <span style={{ color: 'var(--primary)', fontVariantNumeric: 'tabular-nums' }}>INR (₹)</span>
        </div>
      </div>
    </footer>
  );
}
