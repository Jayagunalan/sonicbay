import { useEffect, useState } from 'react';
import { Link, NavLink, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { fetchAdminUsers } from '../services/api';
import { initials } from '../utils/formatters';
import Icon from './Icon';

const NAV = [
  { label: 'Overview', to: '/admin', icon: 'dashboard', end: true },
  { label: 'Products (Headphones)', to: '/admin/products', icon: 'headphones' },
  { label: 'Orders', to: '/admin/orders', icon: 'receipt' },
  { label: 'Users', to: '/admin/users', icon: 'user-check', badge: 'pending' },
];

export default function AdminLayout({ children, search, onSearch, searchPlaceholder, actions }) {
  const { adminUser, adminLogout } = useAuth();
  const navigate = useNavigate();
  const [pendingCount, setPendingCount] = useState(0);

  useEffect(() => {
    let active = true;
    const loadPending = async () => {
      try {
        const data = await fetchAdminUsers({ status: 'pending', limit: 1 });
        if (active) setPendingCount(Number(data?.summary?.pendingCount) || 0);
      } catch {
        /* keep previous count on transient errors */
      }
    };
    loadPending();
    const onUpdated = (event) => {
      if (typeof event?.detail?.pendingCount === 'number') {
        setPendingCount(event.detail.pendingCount);
      } else {
        loadPending();
      }
    };
    const onFocus = () => loadPending();
    const onVisibility = () => {
      if (document.visibilityState === 'visible') loadPending();
    };
    window.addEventListener('sb:users-updated', onUpdated);
    window.addEventListener('focus', onFocus);
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      active = false;
      window.removeEventListener('sb:users-updated', onUpdated);
      window.removeEventListener('focus', onFocus);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, []);

  return (
    <div className="admin">
      <aside className="admin__sidebar" aria-label="Admin navigation">
        <div>
          <Link to="/admin" className="admin__brand">
            <Icon name="headphones" size={24} />
            <span>
              <strong>SonicBay</strong>
              <span>ADMIN / LIVE DATA</span>
            </span>
          </Link>
          <nav className="admin__nav">
            {NAV.map((item) => (
              <NavLink
                key={item.label}
                to={item.to}
                end={item.end}
                title={item.label}
                className={({ isActive }) => `admin__nav-link${isActive ? ' admin__nav-link--active' : ''}`}
              >
                <Icon name={item.icon} size={18} />
                <span>{item.label}</span>
                {item.badge === 'pending' && pendingCount > 0 && (
                  <span className={`admin__nav-badge${pendingCount > 0 ? ' admin__nav-badge--alert' : ''}`} aria-label={`${pendingCount} accounts pending approval`}>
                    {pendingCount > 99 ? '99+' : pendingCount}
                  </span>
                )}
              </NavLink>
            ))}
          </nav>
        </div>
        <div className="admin__sidebar-foot">
          <Link to="/" className="admin__nav-link">
            <Icon name="storefront" size={18} />
            <span>Back to Storefront</span>
          </Link>
          <button
            type="button"
            className="admin__nav-link"
            style={{ width: '100%', background: 'none', border: 0, textAlign: 'left' }}
            onClick={() => {
              adminLogout();
              navigate('/admin/login');
            }}
          >
            <Icon name="logout" size={18} />
            <span>Sign out</span>
          </button>
        </div>
      </aside>

      <div className="admin__main">
        <header className="admin__topbar">
          <div className="admin__search">
            <Icon name="search" size={16} />
            <input
              className="input"
              type="search"
              placeholder={searchPlaceholder || 'Search SKUs, order IDs, customers...'}
              value={search || ''}
              onChange={(event) => onSearch?.(event.target.value)}
              aria-label="Admin search"
            />
          </div>
          <div className="admin__top-actions">
            {actions}
            <div className="admin__user">
              <span className="admin__avatar">{initials(adminUser?.name || 'Store Admin')}</span>
              <div>
                <strong>{adminUser?.name || 'Store Admin'}</strong>
                <span>Store Admin</span>
              </div>
            </div>
          </div>
        </header>
        {children}
      </div>
    </div>
  );
}
