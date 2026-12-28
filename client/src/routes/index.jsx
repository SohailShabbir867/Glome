import { Navigate, createBrowserRouter } from 'react-router-dom';
import RootLayout from '@/app/RootLayout';
import StoreLayout from '@/layouts/StoreLayout';
import DashboardLayout from '@/layouts/DashboardLayout';
import RoleRoute from '@/routes/RoleRoute';
import AdminPermissionRoute from '@/routes/AdminPermissionRoute';
import { ADMIN_ROLES } from '@/constants/roles';
import LandingPage from '@/features/landing/pages/LandingPage';
import ShopPage from '@/features/shop/pages/ShopPage';
import { ForgotPasswordPage, ResetPasswordPage } from '@/features/auth/pages/RecoveryPages';
import NotFoundPage from '@/components/common/NotFoundPage';
import ErrorBoundaryPage from '@/components/common/ErrorBoundaryPage';

// Defer secondary routes so shoppers can browse the homepage before loading account or checkout code.
const asPage = (module) => ({ Component: module.default });
const SalePage = () => import('@/features/shop/pages/SalePage').then(asPage);
const ProductDetailPage = () => import('@/features/products/pages/ProductDetailPage').then(asPage);
const CartPage = () => import('@/features/cart/pages/CartPage').then(asPage);
const WishlistPage = () => import('@/features/cart/pages/WishlistPage').then(asPage);
const LoginPage = () => import('@/features/auth/pages/LoginPage').then(asPage);
const RegisterPage = () => import('@/features/auth/pages/RegisterPage').then(asPage);
const FirstLoginPage = () => import('@/features/auth/pages/FirstLoginPage').then(asPage);
const VerifyEmailPage = () => import('@/features/auth/pages/VerifyEmailPage').then(asPage);
const UnsubscribePage = () => import('@/features/auth/pages/UnsubscribePage').then(asPage);
const NewsletterConfirmPage = () => import('@/features/auth/pages/NewsletterConfirmPage').then(asPage);
const AboutPage = () => import('@/pages/AboutPage').then(asPage);
const ContactPage = () => import('@/pages/ContactPage').then(asPage);
const InfoPage = () => import('@/pages/InfoPage').then(asPage);
const TrackOrderPage = () => import('@/pages/TrackOrderPage').then(asPage);
const CheckoutPage = () => import('@/features/checkout/pages/CheckoutPage').then(asPage);
const OrderSuccessPage = () => import('@/features/checkout/pages/OrderSuccessPage').then(asPage);
const AccountLayout = () => import('@/features/account/components/AccountLayout').then(asPage);
const OrdersPage = () => import('@/features/account/pages/OrdersPage').then(asPage);
const OrderDetailPage = () => import('@/features/account/pages/OrderDetailPage').then(asPage);
const AddressesPage = () => import('@/features/account/pages/AddressesPage').then(asPage);
const ProfilePage = () => import('@/features/account/pages/ProfilePage').then(asPage);
const AccountWishlistPage = () => import('@/features/account/pages/WishlistPage').then(asPage);
// Fetch dashboard code and charts on admin navigation only.
const AdminOverviewPage = () => import('@/features/admin/pages/AdminOverviewPage').then(asPage);
const StaffOrdersPage = () => import('@/features/orders/pages/StaffOrdersPage').then(asPage);
const ExchangesPage = () => import('@/features/community/pages/ExchangesPage').then(asPage);
const ProductsAdminPage = () => import('@/features/products/pages/ProductsAdminPage').then(asPage);
const InventoryPage = () => import('@/features/inventory/pages/InventoryPage').then(asPage);
const ReviewsAdminPage = () => import('@/features/community/pages/ReviewsAdminPage').then(asPage);
const CustomersPage = () => import('@/features/customers/pages/CustomersPage').then(asPage);
const MessagesPage = () => import('@/features/community/pages/MessagesPage').then(asPage);
const CampaignsPage = () => import('@/features/marketing/pages/CampaignsPage').then(asPage);
const AutomationsPage = () => import('@/features/marketing/pages/AutomationsPage').then(asPage);
const CouponsPage = () => import('@/features/marketing/pages/CouponsPage').then(asPage);
const ReportsPage = () => import('@/features/admin/pages/ReportsPage').then(asPage);
const TeamPage = () => import('@/features/admin/pages/TeamPage').then(asPage);
const ActivityPage = () => import('@/features/admin/pages/ActivityPage').then(asPage);
const SettingsPage = () => import('@/features/admin/pages/SettingsPage').then(asPage);

export const router = createBrowserRouter([
  {
    element: <RootLayout />,
    hydrateFallbackElement: <div className="grid min-h-screen place-items-center bg-cream text-forest" role="status">Loading Glome…</div>,
    errorElement: <ErrorBoundaryPage />,
    children: [
      // Public storefront customer pages
      {
        element: <StoreLayout />,
        errorElement: <ErrorBoundaryPage />,
        children: [
          { path: '/', element: <LandingPage /> },
          { path: '/shop', element: <ShopPage /> },
          { path: '/sale', lazy: SalePage },
          { path: '/sales-deals', lazy: SalePage },
          { path: '/explore', element: <ShopPage /> },
          { path: '/men', element: <ShopPage /> },
          { path: '/women', element: <ShopPage /> },
          { path: '/shoes', element: <ShopPage /> },
          { path: '/accessories', element: <ShopPage /> },
          { path: '/product/:slug', lazy: ProductDetailPage },
          { path: '/products/:slug', lazy: ProductDetailPage },
          { path: '/cart', lazy: CartPage },
          { path: '/wishlist', lazy: WishlistPage },
          { path: '/about', lazy: AboutPage },
          { path: '/contact', lazy: ContactPage },
          { path: '/track-order', lazy: TrackOrderPage },
          { path: '/shipping', lazy: InfoPage },
          { path: '/returns', lazy: InfoPage },
          { path: '/faqs', lazy: InfoPage },
          { path: '/privacy', lazy: InfoPage },
          { path: '/terms', lazy: InfoPage },
          { path: '/unsubscribe/:token', lazy: UnsubscribePage },
          { path: '/unsubscribe', lazy: UnsubscribePage },
          { path: '/newsletter/confirm/:token', lazy: NewsletterConfirmPage },
          { path: '/verify-email/:token', lazy: VerifyEmailPage },
          { path: '/orders', element: <Navigate to="/account/orders" replace /> },
          { path: '/profile', element: <Navigate to="/account/profile" replace /> },
          {
            element: <RoleRoute />,
            children: [
              {
                path: '/account',
                lazy: AccountLayout,
                children: [
                  { index: true, element: <Navigate to="/account/orders" replace /> },
                  { path: 'orders', lazy: OrdersPage },
                  { path: 'orders/:id', lazy: OrderDetailPage },
                  { path: 'addresses', lazy: AddressesPage },
                  { path: 'profile', lazy: ProfilePage },
                  { path: 'wishlist', lazy: AccountWishlistPage },
                ],
              },
              { path: '/order/success/:id', lazy: OrderSuccessPage },
              { path: '/checkout/success/:id', lazy: OrderSuccessPage },
            ],
          },
        ],
      },
      { path: '/checkout', lazy: CheckoutPage },
      { path: '/payment', lazy: CheckoutPage },
      { path: '/login', lazy: LoginPage },
      { path: '/register', lazy: RegisterPage },
      { path: '/signup', lazy: RegisterPage },
      { path: '/forgot-password', element: <ForgotPasswordPage /> },
      { path: '/reset-password/:token', element: <ResetPasswordPage /> },
      { path: '/reset-password', element: <ResetPasswordPage /> },
      { path: '/first-login', lazy: FirstLoginPage },
      { path: '/force-change-password', lazy: FirstLoginPage },

      // Unified Admin dashboard: admin, super admin
      {
        element: <RoleRoute allowedRoles={ADMIN_ROLES} />,
        children: [
          {
            path: '/admin',
            element: <DashboardLayout title="Admin" />,
            children: [
              { index: true, lazy: AdminOverviewPage },
              { path: 'orders', element: <AdminPermissionRoute section="orders" />, children: [{ index: true, lazy: StaffOrdersPage }] },
              { path: 'exchanges', element: <AdminPermissionRoute section="exchanges" />, children: [{ index: true, lazy: ExchangesPage }] },
              { path: 'products', element: <AdminPermissionRoute section="products" />, children: [{ index: true, lazy: ProductsAdminPage }] },
              { path: 'inventory', element: <AdminPermissionRoute section="inventory" />, children: [{ index: true, lazy: InventoryPage }] },
              { path: 'reviews', element: <AdminPermissionRoute section="reviews" />, children: [{ index: true, lazy: ReviewsAdminPage }] },
              { path: 'customers', element: <AdminPermissionRoute section="customers" />, children: [{ index: true, lazy: CustomersPage }] },
              { path: 'messages', element: <AdminPermissionRoute section="messages" />, children: [{ index: true, lazy: MessagesPage }] },
              { path: 'campaigns', element: <AdminPermissionRoute section="campaigns" />, children: [{ index: true, lazy: CampaignsPage }] },
              { path: 'automations', element: <AdminPermissionRoute section="automations" />, children: [{ index: true, lazy: AutomationsPage }] },
              { path: 'offers', element: <AdminPermissionRoute section="offers" />, children: [{ index: true, lazy: CouponsPage }] },
              { path: 'coupons', element: <AdminPermissionRoute section="offers" />, children: [{ index: true, lazy: CouponsPage }] },
              { path: 'reports', element: <AdminPermissionRoute section="reports" />, children: [{ index: true, lazy: ReportsPage }] },
              { path: 'team', element: <AdminPermissionRoute section="team" />, children: [{ index: true, lazy: TeamPage }] },
              { path: 'activity', element: <AdminPermissionRoute section="activity" />, children: [{ index: true, lazy: ActivityPage }] },
              { path: 'settings', element: <AdminPermissionRoute section="settings" />, children: [{ index: true, lazy: SettingsPage }] },
            ],
          },
        ],
      },

      { path: '*', element: <NotFoundPage /> },
    ],
  },
]);
