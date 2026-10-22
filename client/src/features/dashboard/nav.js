import {
  BarChart3,
  Boxes,
  ClipboardList,
  History,
  LayoutDashboard,
  Mail,
  MessageSquare,
  Package,
  RefreshCcw,
  Settings,
  ShoppingBag,
  Star,
  Tag,
  Users,
  UserCog,
  Workflow,
} from 'lucide-react';

// The sidebar for each role. `end` makes the link active only on the exact path (for the overview).
export const ADMIN_NAV = [
  {
    items: [
      { to: '/admin', label: 'Overview', icon: LayoutDashboard, end: true },
      { to: '/admin/orders', label: 'Orders', icon: ShoppingBag },
      { to: '/admin/exchanges', label: 'Exchanges', icon: RefreshCcw },
    ],
  },
  {
    title: 'Catalog',
    items: [
      { to: '/admin/products', label: 'Products', icon: Package },
      { to: '/admin/inventory', label: 'Inventory', icon: Boxes },
      { to: '/admin/reviews', label: 'Reviews', icon: Star },
    ],
  },
  {
    title: 'Customers',
    items: [
      { to: '/admin/customers', label: 'Customers', icon: Users },
      { to: '/admin/messages', label: 'Messages', icon: MessageSquare },
    ],
  },
  {
    title: 'Marketing',
    items: [
      { to: '/admin/campaigns', label: 'Email campaigns', icon: Mail },
      { to: '/admin/automations', label: 'Automations', icon: Workflow },
      { to: '/admin/coupons', label: 'Coupons', icon: Tag },
    ],
  },
  {
    title: 'Store',
    items: [
      { to: '/admin/reports', label: 'Reports and exports', icon: BarChart3 },
      { to: '/admin/team', label: 'Team', icon: UserCog },
      { to: '/admin/activity', label: 'Activity log', icon: History },
      { to: '/admin/settings', label: 'Settings', icon: Settings },
    ],
  },
];

export const SALES_NAV = [
  {
    items: [
      { to: '/sales', label: 'Today', icon: LayoutDashboard, end: true },
      { to: '/sales/orders', label: 'Orders', icon: ClipboardList },
      { to: '/sales/exchanges', label: 'Exchanges', icon: RefreshCcw },
    ],
  },
  {
    title: 'Customers',
    items: [
      { to: '/sales/messages', label: 'Messages', icon: MessageSquare },
      { to: '/sales/customers', label: 'Customers', icon: Users },
    ],
  },
  {
    title: 'Stock',
    items: [{ to: '/sales/inventory', label: 'Inventory', icon: Boxes }],
  },
];
