import { useEffect } from 'react';
import { Link, Navigate, Route, Routes, useLocation } from 'react-router-dom';
import Footer from './components/Footer';
import Navbar from './components/Navbar';
import SonicBayChatWidget from './components/SonicBayChatWidget';
import SubNav from './components/SubNav';
import WhatsAppButton from './components/WhatsAppButton';
import { useAuth } from './context/AuthContext';
import AdminDashboardPage from './pages/AdminDashboardPage';
import AdminLoginPage from './pages/AdminLoginPage';
import AdminOrdersPage from './pages/AdminOrdersPage';
import AdminProductsPage from './pages/AdminProductsPage';
import AdminUsersPage from './pages/AdminUsersPage';
import AuthPage from './pages/AuthPage';
import CartPage from './pages/CartPage';
import CatalogPage from './pages/CatalogPage';
import CheckoutPage from './pages/CheckoutPage';
import HomePage from './pages/HomePage';
import OrdersPage from './pages/OrdersPage';
import ProductDetailPage from './pages/ProductDetailPage';
import ResetPasswordPage from './pages/ResetPasswordPage';

function ScrollToTop() {
  const { pathname, hash } = useLocation();
  useEffect(() => {
    if (hash) {
      const target = document.getElementById(hash.slice(1));
      if (target) {
        target.scrollIntoView({ behavior: 'auto' });
        return;
      }
    }
    window.scrollTo({ top: 0, behavior: 'auto' });
  }, [pathname, hash]);
  return null;
}

function StorefrontChrome({ children }) {
  return (
    <>
      <Navbar />
      <SubNav />
      {children}
      <Footer />
      <WhatsAppButton />
      <SonicBayChatWidget />
    </>
  );
}

function RequireAuth({ children }) {
  const { isAuthenticated } = useAuth();
  const location = useLocation();
  if (!isAuthenticated) {
    return <Navigate to={`/login?redirect=${encodeURIComponent(location.pathname + location.search)}`} replace />;
  }
  return children;
}

function RequireAdmin({ children }) {
  const { isAdmin } = useAuth();
  const location = useLocation();
  if (!isAdmin) {
    const dest = `${location.pathname}${location.search}`;
    const redirectQuery =
      dest && dest !== '/admin' ? `?redirect=${encodeURIComponent(dest)}` : '';
    return <Navigate to={`/admin/login${redirectQuery}`} replace />;
  }
  return children;
}

export default function App() {
  return (
    <>
      <ScrollToTop />
      <Routes>
        <Route
          path="/"
          element={
            <StorefrontChrome>
              <HomePage />
            </StorefrontChrome>
          }
        />
        <Route
          path="/headphones"
          element={
            <StorefrontChrome>
              <CatalogPage />
            </StorefrontChrome>
          }
        />
        <Route
          path="/product/:id"
          element={
            <StorefrontChrome>
              <ProductDetailPage />
            </StorefrontChrome>
          }
        />
        <Route
          path="/cart"
          element={
            <StorefrontChrome>
              <CartPage />
            </StorefrontChrome>
          }
        />
        <Route
          path="/checkout"
          element={
            <StorefrontChrome>
              <RequireAuth>
                <CheckoutPage />
              </RequireAuth>
            </StorefrontChrome>
          }
        />
        <Route
          path="/orders"
          element={
            <StorefrontChrome>
              <RequireAuth>
                <OrdersPage />
              </RequireAuth>
            </StorefrontChrome>
          }
        />
        <Route path="/login" element={<AuthPage />} />
        <Route path="/register" element={<AuthPage />} />
        <Route path="/reset-password" element={<ResetPasswordPage />} />
        <Route path="/admin/login" element={<AdminLoginPage />} />
        <Route path="/admin/register" element={<AdminLoginPage />} />

        <Route
          path="/admin"
          element={
            <RequireAdmin>
              <AdminDashboardPage />
            </RequireAdmin>
          }
        />
        <Route
          path="/admin/products"
          element={
            <RequireAdmin>
              <AdminProductsPage />
            </RequireAdmin>
          }
        />
        <Route
          path="/admin/orders"
          element={
            <RequireAdmin>
              <AdminOrdersPage />
            </RequireAdmin>
          }
        />
        <Route
          path="/admin/users"
          element={
            <RequireAdmin>
              <AdminUsersPage />
            </RequireAdmin>
          }
        />
        <Route path="/admin/admin-detail" element={<Navigate to="/admin/users" replace />} />

        <Route
          path="*"
          element={
            <StorefrontChrome>
              <main className="page">
                <div className="empty">
                  <p className="empty__title">Page not found</p>
                  <p className="empty__text">The page you requested does not exist.</p>
                  <Link className="btn btn--primary btn--sm" to="/">
                    Back to Storefront
                  </Link>
                </div>
              </main>
            </StorefrontChrome>
          }
        />
      </Routes>
    </>
  );
}
