import { Navigate, createBrowserRouter } from 'react-router-dom';

import StoreLayout from '@/layouts/StoreLayout';
import DashboardLayout from '@/layouts/DashboardLayout';
import RoleRoute from '@/routes/RoleRoute';
import { ADMIN_ROLES, SALES_ROLES, SECURITY_ROLES } from '@/constants/roles';

import LandingPage from '@/features/landing/pages/LandingPage';
import ShopPage from '@/features/shop/pages/ShopPage';
import SalePage from '@/features/shop/pages/SalePage';
import ProductDetailPage from '@/features/products/pages/ProductDetailPage';
import CartPage from '@/features/cart/pages/CartPage';
import WishlistPage from '@/features/cart/pages/WishlistPage';
import LoginPage from '@/features/auth/pages/LoginPage';
import RegisterPage from '@/features/auth/pages/RegisterPage';
import AboutPage from '@/pages/AboutPage';
import ContactPage from '@/pages/ContactPage';
import CheckoutPage from '@/features/checkout/pages/CheckoutPage';
import AdminDashboardPage from '@/features/admin/pages/AdminDashboardPage';
import SalesDashboardPage from '@/features/sales/pages/SalesDashboardPage';
import SecurityDashboardPage from '@/features/security/pages/SecurityDashboardPage';
import NotFoundPage from '@/components/common/NotFoundPage';

import AccountLayout from '@/features/account/components/AccountLayout';
import OrdersPage from '@/features/account/pages/OrdersPage';
import OrderDetailPage from '@/features/account/pages/OrderDetailPage';
import AddressesPage from '@/features/account/pages/AddressesPage';
import ProfilePage from '@/features/account/pages/ProfilePage';
import AccountWishlistPage from '@/features/account/pages/WishlistPage';
import OrderSuccessPage from '@/features/checkout/pages/OrderSuccessPage';
import UnsubscribePage from '@/features/auth/pages/UnsubscribePage';

export const router = createBrowserRouter([
  // Public storefront customer pages
  {
    element: <StoreLayout />,
    children: [
      { path: '/', element: <LandingPage /> },
      { path: '/shop', element: <ShopPage /> },
      { path: '/sale', element: <SalePage /> },
      { path: '/sales-deals', element: <SalePage /> },
      { path: '/explore', element: <ShopPage /> },
      { path: '/men', element: <ShopPage /> },
      { path: '/women', element: <ShopPage /> },
      { path: '/shoes', element: <ShopPage /> },
      { path: '/accessories', element: <ShopPage /> },
      { path: '/product/:slug', element: <ProductDetailPage /> },
      { path: '/cart', element: <CartPage /> },
      { path: '/wishlist', element: <WishlistPage /> },
      { path: '/about', element: <AboutPage /> },
      { path: '/contact', element: <ContactPage /> },
      { path: '/unsubscribe', element: <UnsubscribePage /> },
      { path: '/orders', element: <Navigate to="/account/orders" replace /> },
      { path: '/profile', element: <Navigate to="/account/profile" replace /> },
      {
        element: <RoleRoute />,
        children: [
          {
            path: '/account',
            element: <AccountLayout />,
            children: [
              { index: true, element: <Navigate to="/account/orders" replace /> },
              { path: 'orders', element: <OrdersPage /> },
              { path: 'orders/:id', element: <OrderDetailPage /> },
              { path: 'addresses', element: <AddressesPage /> },
              { path: 'profile', element: <ProfilePage /> },
              { path: 'wishlist', element: <AccountWishlistPage /> },
            ],
          },
          { path: '/order/success/:id', element: <OrderSuccessPage /> },
          { path: '/checkout/success/:id', element: <OrderSuccessPage /> },
        ],
      },
    ],
  },
  { path: '/checkout', element: <CheckoutPage /> },
  { path: '/payment', element: <CheckoutPage /> },
  { path: '/login', element: <LoginPage /> },
  { path: '/register', element: <RegisterPage /> },
  { path: '/signup', element: <RegisterPage /> },

  // Sales dashboard: sales, admin, super admin
  {
    element: <RoleRoute allowedRoles={SALES_ROLES} />,
    children: [
      {
        path: '/sales',
        element: <DashboardLayout title="Sales" />,
        children: [{ index: true, element: <SalesDashboardPage /> }],
      },
    ],
  },

  // Admin dashboard: admin, super admin
  {
    element: <RoleRoute allowedRoles={ADMIN_ROLES} />,
    children: [
      {
        path: '/admin',
        element: <DashboardLayout title="Admin" />,
        children: [{ index: true, element: <AdminDashboardPage /> }],
      },
    ],
  },

  // Security Surveillance dashboard: security, admin, super admin
  {
    element: <RoleRoute allowedRoles={SECURITY_ROLES} />,
    children: [
      {
        path: '/security',
        element: <DashboardLayout title="Security" />,
        children: [{ index: true, element: <SecurityDashboardPage /> }],
      },
    ],
  },

  { path: '*', element: <NotFoundPage /> },
]);
