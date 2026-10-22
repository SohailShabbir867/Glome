import { lazy, Suspense } from 'react';
import { createBrowserRouter, Navigate } from 'react-router-dom';

import RootLayout from '@/app/RootLayout';
import StoreLayout from '@/layouts/StoreLayout';
import RoleRoute from '@/routes/RoleRoute';
import { ROLES } from '@/constants/roles';
import { PageLoader } from '@/components/ui';

// Every page is loaded on demand, so a shopper never downloads the dashboards and vice versa.
const page = (loader) => {
  const Page = lazy(loader);
  return (
    <Suspense fallback={<PageLoader />}>
      <Page />
    </Suspense>
  );
};

const DashboardLayout = lazy(() => import('@/layouts/DashboardLayout'));
const AccountLayout = lazy(() => import('@/features/account/components/AccountLayout'));
const dashboard = (
  <Suspense fallback={<PageLoader />}>
    <DashboardLayout />
  </Suspense>
);
const account = (
  <Suspense fallback={<PageLoader />}>
    <AccountLayout />
  </Suspense>
);

const ADMIN = [ROLES.ADMIN];
const STAFF = [ROLES.SALES, ROLES.ADMIN];

// Screens the owner and the sales team both use. Each decides for itself what a role may do,
// and the server enforces it again on every request.
const shared = (base) => [
  { path: 'orders', element: page(() => import('@/features/orders/pages/StaffOrdersPage')) },
  { path: 'exchanges', element: page(() => import('@/features/community/pages/ExchangesPage')) },
  { path: 'messages', element: page(() => import('@/features/community/pages/MessagesPage')) },
  { path: 'customers', element: page(() => import('@/features/customers/pages/CustomersPage')) },
  { path: 'inventory', element: page(() => import('@/features/inventory/pages/InventoryPage')) },
  { path: '*', element: <Navigate to={base} replace /> },
];

export const router = createBrowserRouter([
  {
    element: <RootLayout />,
    children: [
      // ---- Storefront ------------------------------------------------------------------
      {
        element: <StoreLayout />,
        children: [
          { path: '/', element: page(() => import('@/features/landing/pages/LandingPage')) },
          ...['/shop', '/explore', '/men', '/women', '/shoes', '/accessories'].map((path) => ({
            path,
            element: page(() => import('@/features/shop/pages/ShopPage')),
          })),
          { path: '/product/:slug', element: page(() => import('@/features/products/pages/ProductDetailPage')) },
          { path: '/cart', element: page(() => import('@/features/cart/pages/CartPage')) },
          { path: '/about', element: page(() => import('@/pages/AboutPage')) },
          { path: '/contact', element: page(() => import('@/pages/ContactPage')) },
          ...['/shipping', '/returns', '/faqs', '/privacy', '/terms'].map((path) => ({
            path,
            element: page(() => import('@/pages/InfoPage')),
          })),
          { path: '/wishlist', element: <Navigate to="/account/wishlist" replace /> },
          { path: '/track-order', element: <Navigate to="/account/orders" replace /> },

          // Signed-in customers (staff can shop too)
          {
            element: <RoleRoute />,
            children: [
              {
                path: '/account',
                element: account,
                children: [
                  { index: true, element: <Navigate to="orders" replace /> },
                  { path: 'orders', element: page(() => import('@/features/account/pages/OrdersPage')) },
                  { path: 'orders/:id', element: page(() => import('@/features/account/pages/OrderDetailPage')) },
                  { path: 'wishlist', element: page(() => import('@/features/account/pages/WishlistPage')) },
                  { path: 'addresses', element: page(() => import('@/features/account/pages/AddressesPage')) },
                  { path: 'profile', element: page(() => import('@/features/account/pages/ProfilePage')) },
                ],
              },
            ],
          },
        ],
      },

      // Checkout has its own focused layout (no store navigation), and needs a signed-in user.
      {
        element: <RoleRoute />,
        children: [
          { path: '/checkout', element: page(() => import('@/features/checkout/pages/CheckoutPage')) },
          { path: '/order-success/:id', element: page(() => import('@/features/checkout/pages/OrderSuccessPage')) },
        ],
      },

      // ---- Sign in / account recovery --------------------------------------------------------
      { path: '/login', element: page(() => import('@/features/auth/pages/LoginPage')) },
      { path: '/register', element: page(() => import('@/features/auth/pages/RegisterPage')) },
      { path: '/signup', element: <Navigate to="/register" replace /> },
      { path: '/forgot-password', element: page(() => import('@/features/auth/pages/RecoveryPages').then((m) => ({ default: m.ForgotPasswordPage }))) },
      { path: '/reset-password/:token', element: page(() => import('@/features/auth/pages/RecoveryPages').then((m) => ({ default: m.ResetPasswordPage }))) },
      { path: '/unsubscribe/:token', element: page(() => import('@/features/auth/pages/UnsubscribePage')) },

      // ---- Sales team --------------------------------------------------------------------------
      {
        element: <RoleRoute allowedRoles={STAFF} />,
        children: [
          {
            path: '/sales',
            element: dashboard,
            children: [{ index: true, element: page(() => import('@/features/sales/pages/SalesOverviewPage')) }, ...shared('/sales')],
          },
        ],
      },

      // ---- Owner -----------------------------------------------------------------------------------
      {
        element: <RoleRoute allowedRoles={ADMIN} />,
        children: [
          {
            path: '/admin',
            element: dashboard,
            children: [
              { index: true, element: page(() => import('@/features/admin/pages/AdminOverviewPage')) },
              { path: 'products', element: page(() => import('@/features/products/pages/ProductsAdminPage')) },
              { path: 'reviews', element: page(() => import('@/features/community/pages/ReviewsAdminPage')) },
              { path: 'campaigns', element: page(() => import('@/features/marketing/pages/CampaignsPage')) },
              { path: 'automations', element: page(() => import('@/features/marketing/pages/AutomationsPage')) },
              { path: 'coupons', element: page(() => import('@/features/marketing/pages/CouponsPage')) },
              { path: 'reports', element: page(() => import('@/features/admin/pages/ReportsPage')) },
              { path: 'team', element: page(() => import('@/features/admin/pages/TeamPage')) },
              { path: 'activity', element: page(() => import('@/features/admin/pages/ActivityPage')) },
              { path: 'settings', element: page(() => import('@/features/admin/pages/SettingsPage')) },
              ...shared('/admin'),
            ],
          },
        ],
      },

      { path: '*', element: page(() => import('@/components/common/NotFoundPage')) },
    ],
  },
]);
