import {
  Activity,
  BarChart3,
  LayoutDashboard,
  Megaphone,
  MessageSquare,
  Package,
  Percent,
  RefreshCw,
  Settings,
  ShieldCheck,
  ShoppingBag,
  Sparkles,
  Star,
  Users,
  Warehouse,
} from 'lucide-react';

// Navigation sections rendered in the unified Admin Dashboard sidebar.
export const ADMIN_NAV_GROUPS = [
  {
    title: 'Overview & Orders',
    items: [
      { to: '/admin', end: true, label: 'Overview', icon: LayoutDashboard, permissionKey: 'dashboard' },
      { to: '/admin/orders', label: 'Orders', icon: ShoppingBag, badgeKey: 'openOrders', permissionKey: 'orders' },
      { to: '/admin/exchanges', label: 'Exchanges', icon: RefreshCw, badgeKey: 'exchanges', permissionKey: 'exchanges' },
    ],
  },
  {
    title: 'Stock & Catalog',
    items: [
      { to: '/admin/inventory', label: 'Stock & Inventory', icon: Warehouse, badgeKey: 'lowStock', permissionKey: 'inventory' },
      { to: '/admin/products', label: 'Products', icon: Package, permissionKey: 'products' },
      { to: '/admin/reviews', label: 'Reviews', icon: Star, permissionKey: 'reviews' },
    ],
  },
  {
    title: 'Offers & Growth',
    items: [
      { to: '/admin/offers', label: 'Offers & Coupons', icon: Percent, permissionKey: 'discounts' },
      { to: '/admin/campaigns', label: 'Campaigns', icon: Megaphone, permissionKey: 'marketing' },
      { to: '/admin/automations', label: 'Automations', icon: Sparkles, permissionKey: 'automations' },
    ],
  },
  {
    title: 'Store & Team',
    items: [
      { to: '/admin/customers', label: 'Customers', icon: Users, permissionKey: 'customers' },
      { to: '/admin/messages', label: 'Messages', icon: MessageSquare, badgeKey: 'unreadChat', permissionKey: 'messages' },
      { to: '/admin/reports', label: 'Reports', icon: BarChart3, permissionKey: 'reports' },
      { to: '/admin/team', label: 'Team', icon: ShieldCheck, permissionKey: 'staff' },
      { to: '/admin/activity', label: 'Activity Log', icon: Activity, permissionKey: 'dashboard' },
      { to: '/admin/settings', label: 'Settings', icon: Settings, permissionKey: 'settings' },
    ],
  },
];

export const ADMIN_NAV = ADMIN_NAV_GROUPS.flatMap((group) => group.items);
