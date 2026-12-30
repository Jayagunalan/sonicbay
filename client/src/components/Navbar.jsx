import { useEffect, useRef, useState } from 'react';
import { Link, NavLink, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { useCart } from '../context/CartContext';
import Icon from './Icon';
import SearchAutocomplete from './SearchAutocomplete';

const LOCATIONS = [
  'Bengaluru 560001',
  'Chennai 600001',
  'Madurai 625001',
  'Puducherry 605001',
  'Mumbai 400001',
  'New Delhi 110001',
  'Hyderabad 500001',
  'Pune 411001',
];

const LOCATION_KEY = 'sb_location_inr_v2';

export default function Navbar() {
  const { user, isAdmin, logout } = useAuth();
  const { itemCount } = useCart();
  const navigate = useNavigate();
  const [location, setLocation] = useState(() => {
    try {
      return window.localStorage.getItem(LOCATION_KEY) || 'Bengaluru 560001';
    } catch {
      return 'Bengaluru 560001';
    }
  });
  const [locationOpen, setLocationOpen] = useState(false);
  const [accountOpen, setAccountOpen] = useState(false);
  const locationRef = useRef(null);
  const accountRef = useRef(null);

  useEffect(() => {
    const onClick = (event) => {
      if (locationRef.current && !locationRef.current.contains(event.target)) setLocationOpen(false);
      if (accountRef.current && !accountRef.current.contains(event.target)) setAccountOpen(false);
    };
    document.addEventListener('mousedown', onClick);
    return () => document.removeEventListener('mousedown', onClick);
  }, []);

  const pickLocation = (next) => {
    setLocation(next);
    try {
      window.localStorage.setItem(LOCATION_KEY, next);
    } catch {
      /* ignore storage errors */
    }
    setLocationOpen(false);
  };

  return (
    <header className="header">
      <div className="header__inner">
        <div className="header__left">
          <Link to="/" className="brand" aria-label="SonicBay home">
            <span className="brand__mark">
              <Icon name="headphones" size={26} />
            </span>
            <span className="brand__name">SonicBay</span>
          </Link>

          <div style={{ position: 'relative' }} ref={locationRef}>
            <button
              type="button"
              className="delivery"
              aria-haspopup="listbox"
              aria-expanded={locationOpen}
              onClick={() => setLocationOpen((open) => !open)}
            >
              <Icon name="location" size={18} style={{ color: 'var(--on-subnav)' }} />
              <span>
                <span className="delivery__label">Deliver to</span>
                <span className="delivery__value">{location}</span>
              </span>
            </button>
            {locationOpen && (
              <ul
                className="search__dropdown"
                role="listbox"
                aria-label="Delivery location"
                style={{ width: 220, left: 0, right: 'auto', maxHeight: '60vh', overflowY: 'auto' }}
              >
                <li className="search__dropdown-head">Set delivery PIN</li>
                {LOCATIONS.map((item) => (
                  <li key={item}>
                    <button type="button" className="search__result" onClick={() => pickLocation(item)}>
                      <Icon name="location" size={14} />
                      <span className="search__result-title">{item}</span>
                      {item === location && <Icon name="check" size={14} style={{ marginLeft: 'auto' }} />}
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>

        <SearchAutocomplete />

        <div className="header__actions">
          <div style={{ position: 'relative' }} ref={accountRef}>
            <button
              type="button"
              className="header__link"
              aria-haspopup="menu"
              aria-expanded={accountOpen}
              onClick={() => setAccountOpen((open) => !open)}
            >
              <span className="header__link-top">
                {user ? `Hello, ${String(user.name || 'Customer').trim().split(/\s+/)[0]}` : 'Hello, sign in'}
              </span>
              <span className="header__link-bottom">
                Account &amp; Lists <Icon name="chevron-down" size={11} />
              </span>
            </button>
            {accountOpen && (
              <div
                className="search__dropdown header__account-menu"
                role="menu"
              >
                <div className="search__dropdown-head">
                  {user ? user.email : 'Guest session'}
                </div>
                <button
                  type="button"
                  className="search__result"
                  onClick={() => {
                    setAccountOpen(false);
                    navigate(user ? '/orders' : '/login?redirect=%2Forders');
                  }}
                >
                  <Icon name="receipt" size={16} /> <span className="search__result-title">Your Orders</span>
                </button>
                <button
                  type="button"
                  className="search__result"
                  onClick={() => {
                    setAccountOpen(false);
                    navigate(user ? '/orders?tab=wishlist' : '/login?redirect=%2Forders%3Ftab%3Dwishlist');
                  }}
                >
                  <Icon name="heart" size={16} /> <span className="search__result-title">Wishlist</span>
                </button>
                {isAdmin ? (
                  <button
                    type="button"
                    className="search__result"
                    onClick={() => {
                      setAccountOpen(false);
                      navigate('/admin');
                    }}
                  >
                    <Icon name="dashboard" size={16} /> <span className="search__result-title">Admin Console</span>
                  </button>
                ) : user?.role === 'admin' ? (
                  <button
                    type="button"
                    className="search__result"
                    onClick={() => {
                      setAccountOpen(false);
                      navigate('/admin');
                    }}
                  >
                    <Icon name="dashboard" size={16} /> <span className="search__result-title">Admin Portal</span>
                  </button>
                ) : (
                  <button
                    type="button"
                    className="search__result"
                    onClick={() => {
                      setAccountOpen(false);
                      navigate('/admin/login');
                    }}
                  >
                    <Icon name="dashboard" size={16} /> <span className="search__result-title">Admin Console</span>
                  </button>
                )}
                {user ? (
                  <button
                    type="button"
                    className="search__result"
                    onClick={() => {
                      logout();
                      setAccountOpen(false);
                      navigate('/');
                    }}
                  >
                    <Icon name="logout" size={16} /> <span className="search__result-title">Sign out</span>
                  </button>
                ) : (
                  <button
                    type="button"
                    className="search__result"
                    onClick={() => {
                      setAccountOpen(false);
                      navigate('/login');
                    }}
                  >
                    <Icon name="user" size={16} /> <span className="search__result-title">Sign in</span>
                  </button>
                )}
              </div>
            )}
          </div>

          <NavLink
            to="/orders"
            className={({ isActive }) => `header__link${isActive ? ' header__link--active' : ''}`}
          >
            <span className="header__link-top">Returns</span>
            <span className="header__link-bottom">&amp; Orders</span>
          </NavLink>

          <NavLink
            to="/cart"
            className={({ isActive }) => `header__cart${isActive ? ' header__cart--active' : ''}`}
            aria-label={`Cart with ${itemCount} items`}
          >
            <Icon name="cart" size={24} />
            <span className="header__cart-count badge badge--numeric">{itemCount}</span>
            <span className="header__cart-label">Cart</span>
          </NavLink>
        </div>
      </div>
    </header>
  );
}
