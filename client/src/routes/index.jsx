import { Navigate, createBrowserRouter } from 'react-router-dom';

import RootLayout from '@/app/RootLayout';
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
import FirstLoginPage from '@/features/auth/pages/FirstLoginPage';
import { ForgotPasswordPage, ResetPasswordPage } from '@/features/auth/pages/RecoveryPages';
import VerifyEmailPage from '@/features/auth/pages/VerifyEmailPage';
import UnsubscribePage from '@/features/auth/pages/UnsubscribePage';
import NewsletterConfirmPage from '@/features/auth/pages/NewsletterConfirmPage';
import AboutPage from '@/pages/AboutPage';
import ContactPage from '@/pages/ContactPage';
import InfoPage from '@/pages/InfoPage';
import TrackOrderPage from '@/pages/TrackOrderPage';
import CheckoutPage from '@/features/checkout/pages/CheckoutPage';
import OrderSuccessPage from '@/features/checkout/pages/OrderSuccessPage';
import NotFoundPage from '@/components/common/NotFoundPage';
import ErrorBoundaryPage from '@/components/common/ErrorBoundaryPage';

import AccountLayout from '@/features/account/components/AccountLayout';
import OrdersPage from '@/features/account/pages/OrdersPage';
import OrderDetailPage from '@/features/account/pages/OrderDetailPage';
import AddressesPage from '@/features/account/pages/AddressesPage';
import ProfilePage from '@/features/account/pages/ProfilePage';
import AccountWishlistPage from '@/features/account/pages/WishlistPage';

// Real Admin & Sales Sub-Pages
import AdminOverviewPage from '@/features/admin/pages/AdminOverviewPage';
import StaffOrdersPage from '@/features/orders/pages/StaffOrdersPage';
import ExchangesPage from '@/features/community/pages/ExchangesPage';
import ProductsAdminPage from '@/features/products/pages/ProductsAdminPage';
import InventoryPage from '@/features/inventory/pages/InventoryPage';
import ReviewsAdminPage from '@/features/community/pages/ReviewsAdminPage';
import CustomersPage from '@/features/customers/pages/CustomersPage';
import MessagesPage from '@/features/community/pages/MessagesPage';
import CampaignsPage from '@/features/marketing/pages/CampaignsPage';
import AutomationsPage from '@/features/marketing/pages/AutomationsPage';
import CouponsPage from '@/features/marketing/pages/CouponsPage';
import ReportsPage from '@/features/admin/pages/ReportsPage';
import TeamPage from '@/features/admin/pages/TeamPage';
import ActivityPage from '@/features/admin/pages/ActivityPage';
import SettingsPage from '@/features/admin/pages/SettingsPage';

import SalesOverviewPage from '@/features/sales/pages/SalesOverviewPage';
import SecurityDashboardPage from '@/features/security/pages/SecurityDashboardPage';

export const router = createBrowserRouter([
  {
    element: <RootLayout />,
    errorElement: <ErrorBoundaryPage />,
    children: [
      // Public storefront customer pages
      {
        element: <StoreLayout />,
        errorElement: <ErrorBoundaryPage />,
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
          { path: '/products/:slug', element: <ProductDetailPage /> },
          { path: '/cart', element: <CartPage /> },
          { path: '/wishlist', element: <WishlistPage /> },
          { path: '/about', element: <AboutPage /> },
          { path: '/contact', element: <ContactPage /> },
          { path: '/track-order', element: <TrackOrderPage /> },
          { path: '/shipping', element: <InfoPage /> },
          { path: '/returns', element: <InfoPage /> },
          { path: '/faqs', element: <InfoPage /> },
          { path: '/privacy', element: <InfoPage /> },
          { path: '/terms', element: <InfoPage /> },
          { path: '/unsubscribe/:token', element: <UnsubscribePage /> },
          { path: '/unsubscribe', element: <UnsubscribePage /> },
          { path: '/newsletter/confirm/:token', element: <NewsletterConfirmPage /> },
          { path: '/verify-email/:token', element: <VerifyEmailPage /> },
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
      { path: '/forgot-password', element: <ForgotPasswordPage /> },
      { path: '/reset-password/:token', element: <ResetPasswordPage /> },
      { path: '/reset-password', element: <ResetPasswordPage /> },
      { path: '/first-login', element: <FirstLoginPage /> },
      { path: '/force-change-password', element: <FirstLoginPage /> },

      // Sales dashboard: sales, admin, super admin
      {
        element: <RoleRoute allowedRoles={SALES_ROLES} />,
        children: [
          {
            path: '/sales',
            element: <DashboardLayout title="Sales" />,
            children: [
              { index: true, element: <SalesOverviewPage /> },
              { path: 'orders', element: <StaffOrdersPage /> },
              { path: 'exchanges', element: <ExchangesPage /> },
              { path: 'customers', element: <CustomersPage /> },
              { path: 'messages', element: <MessagesPage /> },
              { path: 'inventory', element: <InventoryPage /> },
              { path: 'settings', element: <SettingsPage /> },
            ],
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
            children: [
              { index: true, element: <AdminOverviewPage /> },
              { path: 'orders', element: <StaffOrdersPage /> },
              { path: 'exchanges', element: <ExchangesPage /> },
              { path: 'products', element: <ProductsAdminPage /> },
              { path: 'inventory', element: <InventoryPage /> },
              { path: 'reviews', element: <ReviewsAdminPage /> },
              { path: 'customers', element: <CustomersPage /> },
              { path: 'messages', element: <MessagesPage /> },
              { path: 'campaigns', element: <CampaignsPage /> },
              { path: 'automations', element: <AutomationsPage /> },
              { path: 'coupons', element: <CouponsPage /> },
              { path: 'reports', element: <ReportsPage /> },
              { path: 'team', element: <TeamPage /> },
              { path: 'activity', element: <ActivityPage /> },
              { path: 'settings', element: <SettingsPage /> },
            ],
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
    ],
  },
]);
