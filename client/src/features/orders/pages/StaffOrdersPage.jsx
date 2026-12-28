import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useSelector } from 'react-redux';
import { useQuery } from '@tanstack/react-query';
import { Download, ShoppingBag } from 'lucide-react';
import { Card, EmptyState, ErrorState, OrderStatusBadge, PaymentBadge, Pagination, SearchBox, Skeleton, Table, Tabs } from '@/components/ui';
import { get } from '@/lib/api';
import { dateTime, money } from '@/lib/format';
import { selectCurrentUser } from '@/features/auth/authSlice';
import { OWNER_ROLES } from '@/constants/roles';
import { downloadFile } from '@/features/dashboard/download';
import OrderDrawer from '../components/OrderDrawer';
import { staffOrdersQueryParams } from '../queryParams';

const TABS = [
  { value: '', label: 'All' },
  { value: 'pending', label: 'To confirm' },
  { value: 'confirmed', label: 'To pack' },
  { value: 'processing', label: 'Packing' },
  { value: 'shipped,out_for_delivery', label: 'On the way' },
  { value: 'delivered', label: 'Delivered' },
  { value: 'cancelled,returned', label: 'Cancelled' },
];

// Debounce so the table does not refetch on every keystroke.
const useDebounced = (value, ms = 350) => {
  const [v, setV] = useState(value);
  useEffect(() => {
    const t = setTimeout(() => setV(value), ms);
    return () => clearTimeout(t);
  }, [value, ms]);
  return v;
};

export default function StaffOrdersPage() {
  const user = useSelector(selectCurrentUser);
  const [params, setParams] = useSearchParams();
  const status = params.get('status') || '';
  const page = Number(params.get('page') || 1);
  const mine = params.get('mine') === 'true';
  const openId = params.get('open');
  const [search, setSearch] = useState(params.get('q') || '');
  const q = useDebounced(search);

  const update = (patch) => {
    const next = new URLSearchParams(params);
    Object.entries(patch).forEach(([k, v]) => (v === '' || v == null || v === false ? next.delete(k) : next.set(k, String(v))));
    if (!('page' in patch) && !('open' in patch)) next.delete('page');
    setParams(next, { replace: true });
  };

  useEffect(() => {
    update({ q });
  }, [q]);

  const orders = useQuery({
    queryKey: ['staff-orders', { status, q, page, mine }],
    queryFn: () => get('/staff/orders', { params: staffOrdersQueryParams({ status, q, page, mine }) }),
    placeholderData: (p) => p,
    refetchInterval: 45 * 1000,
  });
  const counts = useQuery({ queryKey: ['staff-orders', 'counts'], queryFn: async () => (await get('/staff/orders/status-counts')).data, refetchInterval: 45 * 1000 });

  // Tab badges are the sum of the statuses each tab covers.
  const tabCounts = Object.fromEntries(
    TABS.map((t) => [t.value, t.value ? t.value.split(',').reduce((s, k) => s + (counts.data?.[k] || 0), 0) : Object.values(counts.data || {}).reduce((a, b) => a + b, 0)]),
  );

  const rows = orders.data?.data || [];

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="font-serif text-3xl font-bold text-forest">Orders</h1>
          <p className="mt-1 text-ink-muted">Confirm, pack and ship. Click an order to work on it.</p>
        </div>
        {OWNER_ROLES.includes(user.role) && (
          <button onClick={() => downloadFile('/staff/export/orders', 'orders.csv')} className="flex h-11 items-center gap-2 rounded-full border border-line bg-white px-5 text-sm font-semibold text-forest hover:border-forest">
            <Download className="h-4 w-4" aria-hidden /> Export CSV
          </button>
        )}
      </div>

      <Tabs tabs={TABS} value={status} onChange={(v) => update({ status: v })} counts={tabCounts} label="Order status" />

      <div className="flex flex-wrap items-center gap-3">
        <SearchBox value={search} onChange={setSearch} placeholder="Search by order, customer, email or phone" className="min-w-64 flex-1 sm:max-w-md" />
        <label className="flex h-11 cursor-pointer items-center gap-2.5 rounded-full bg-white px-4 text-sm font-semibold text-forest ring-1 ring-line">
          <input type="checkbox" checked={mine} onChange={(e) => update({ mine: e.target.checked })} className="h-4 w-4 accent-forest" />
          Assigned to me
        </label>
      </div>

      <Card padded={false}>
        {orders.isError ? (
          <ErrorState error={orders.error} onRetry={orders.refetch} />
        ) : orders.isPending ? (
          <div className="space-y-3 p-5">{Array.from({ length: 6 }, (_, i) => <Skeleton key={i} className="h-12" />)}</div>
        ) : rows.length === 0 ? (
          <EmptyState icon={ShoppingBag} title="No orders here" description={q || status || mine ? 'Try a different filter or search.' : 'New orders will appear as soon as customers place them.'} />
        ) : (
          <div className={`px-2 pb-2 ${orders.isPlaceholderData ? 'opacity-60' : ''}`}>
            <div className="hidden md:block">
              <Table
                caption="Orders"
                rows={rows}
                onRowClick={(o) => update({ open: o._id })}
                columns={[
                  { key: 'orderNumber', header: 'Order', render: (o) => <span className="font-semibold text-forest">{/* Preserve the demo label after switching to live sales. */}{o.isDemo && 'Demo · '}{o.orderNumber}</span> },
                  { key: 'customer', header: 'Customer', render: (o) => <span><span className="block font-semibold text-forest">{o.user?.name || o.shippingAddress.fullName}</span><span className="text-xs text-ink-muted">{o.shippingAddress.city}</span></span> },
                  { key: 'createdAt', header: 'Placed', render: (o) => <span className="text-ink-muted">{dateTime(o.createdAt)}</span> },
                  { key: 'items', header: 'Items', align: 'right', render: (o) => o.items.reduce((s, i) => s + i.quantity, 0) },
                  { key: 'total', header: 'Total', align: 'right', render: (o) => <strong className="text-forest">{money(o.total)}</strong> },
                  { key: 'payment', header: 'Payment', render: (o) => <PaymentBadge status={o.payment.status} /> },
                  { key: 'status', header: 'Status', render: (o) => <OrderStatusBadge status={o.status} /> },
                  { key: 'assignedTo', header: 'Handled by', render: (o) => <span className="text-ink-muted">{o.assignedTo?.name || '—'}</span> },
                ]}
              />
            </div>
            <ul aria-label="Orders" className="divide-y divide-line/70 md:hidden">
              {rows.map((o) => {
                const itemCount = o.items.reduce((s, i) => s + i.quantity, 0);
                return (
                  <li key={o._id}>
                    <button
                      type="button"
                      onClick={() => update({ open: o._id })}
                      className="block w-full rounded-xl px-2.5 py-3.5 text-left transition-colors hover:bg-cream focus-visible:bg-cream focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-forest/30"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <p className="break-words font-semibold text-forest">
                            {o.isDemo && 'Demo · '}
                            {o.orderNumber}
                          </p>
                          <p className="mt-0.5 truncate text-sm font-medium text-forest">
                            {o.user?.name || o.shippingAddress.fullName}
                            {o.shippingAddress.city && <span className="font-normal text-ink-muted"> · {o.shippingAddress.city}</span>}
                          </p>
                        </div>
                        <strong className="shrink-0 text-sm text-forest tabular">{money(o.total)}</strong>
                      </div>
                      <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
                        <OrderStatusBadge status={o.status} />
                        <PaymentBadge status={o.payment.status} />
                      </div>
                      <dl className="mt-2.5 grid grid-cols-2 gap-x-3 gap-y-1 text-xs">
                        <div className="min-w-0">
                          <dt className="inline text-ink-muted">Placed: </dt>
                          <dd className="inline text-forest tabular">{dateTime(o.createdAt)}</dd>
                        </div>
                        <div className="min-w-0 text-right">
                          <dt className="inline text-ink-muted">Items: </dt>
                          <dd className="inline font-semibold text-forest tabular">{itemCount}</dd>
                        </div>
                        <div className="col-span-2 min-w-0">
                          <dt className="inline text-ink-muted">Handled by: </dt>
                          <dd className="inline break-words text-forest">{o.assignedTo?.name || '—'}</dd>
                        </div>
                      </dl>
                    </button>
                  </li>
                );
              })}
            </ul>
            <div className="px-3 pb-3"><Pagination meta={orders.data?.meta} onPage={(p) => update({ page: p })} /></div>
          </div>
        )}
      </Card>

      <OrderDrawer orderId={openId} onClose={() => update({ open: '' })} />
    </div>
  );
}
