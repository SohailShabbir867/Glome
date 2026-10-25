import { Link } from 'react-router-dom';
import { useSelector } from 'react-redux';
import { useQuery } from '@tanstack/react-query';
import { CheckCircle2, MessageSquare, PackageCheck, RefreshCcw, Truck } from 'lucide-react';
import { Card, CardHeader, EmptyState, ErrorState, OrderStatusBadge, Skeleton } from '@/components/ui';
import { get } from '@/lib/api';
import { money, num, timeAgo } from '@/lib/format';
import { selectCurrentUser } from '@/features/auth/authSlice';
import { RevenueChart, StatCard } from '@/features/dashboard/charts';

export default function SalesOverviewPage() {
  const user = useSelector(selectCurrentUser);
  const dash = useQuery({
    queryKey: ['sales-dashboard', '30d'],
    queryFn: async () => (await get('/staff/analytics/sales', { params: { range: '30d' } })).data,
    refetchInterval: 45 * 1000,
  });

  if (dash.isError) return <ErrorState error={dash.error} onRetry={dash.refetch} />;
  if (dash.isPending || !dash.data?.queue)
    return (
      <div className="space-y-5">
        <Skeleton className="h-12 w-72" />
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-5">
          {Array.from({ length: 5 }, (_, i) => (
            <Skeleton key={i} className="h-28" />
          ))}
        </div>
        <Skeleton className="h-80" />
      </div>
    );

  const { queue = {}, mine = {}, store = {}, series = [], needsAttention = [] } = dash.data;
  const hour = new Date().getHours();
  const greeting = hour < 12 ? 'Good morning' : hour < 18 ? 'Good afternoon' : 'Good evening';
  const todo = (queue.toConfirm || 0) + (queue.toPack || 0) + (queue.toShip || 0);

  const tiles = [
    { to: '/sales/orders?status=pending', icon: CheckCircle2, count: queue.toConfirm, label: 'To confirm', hint: 'New orders waiting for you' },
    { to: '/sales/orders?status=confirmed', icon: PackageCheck, count: queue.toPack, label: 'To pack', hint: 'Confirmed, not packed yet' },
    { to: '/sales/orders?status=processing', icon: Truck, count: queue.toShip, label: 'Ready to ship', hint: 'Packed, needs a courier' },
    { to: '/sales/exchanges', icon: RefreshCcw, count: queue.exchangesOpen, label: 'Exchanges', hint: 'Open requests' },
    { to: '/sales/messages', icon: MessageSquare, count: queue.messagesOpen, label: 'Messages', hint: 'Waiting for a reply' },
  ];

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-serif text-3xl font-bold text-forest">{greeting}, {(user?.name || 'Sales').split(' ')[0]}</h1>
        <p className="mt-1 text-ink-muted">{todo > 0 ? `${todo} order${todo > 1 ? 's' : ''} need${todo === 1 ? 's' : ''} action today.` : 'Nothing is waiting. Nice work.'}</p>
      </div>

      <section aria-label="Work queue" className="grid gap-4 sm:grid-cols-2 xl:grid-cols-5">
        {tiles.map(({ to, icon: Icon, count, label, hint }) => (
          <Link key={label} to={to} className="group rounded-2xl border border-line bg-white p-5 shadow-card transition-colors hover:border-forest">
            <div className="flex items-center justify-between">
              <span className={`grid h-10 w-10 place-items-center rounded-full ${count > 0 ? 'bg-caramel-light text-caramel' : 'bg-forest/[0.06] text-forest'}`}><Icon className="h-5 w-5" aria-hidden /></span>
              <span className={`font-serif text-4xl font-bold tabular ${count > 0 ? 'text-forest' : 'text-ink-light'}`}>{count}</span>
            </div>
            <p className="mt-3 font-semibold text-forest">{label}</p>
            <p className="text-xs text-ink-muted">{hint}</p>
          </Link>
        ))}
      </section>

      <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_380px]">
        <Card>
          <CardHeader title="Oldest orders to work on" description="Start from the top" action={<Link to="/sales/orders" className="text-sm font-semibold text-caramel hover:underline">All orders</Link>} />
          {needsAttention.length === 0 ? (
            <EmptyState icon={CheckCircle2} title="All caught up" description="There are no orders waiting to be confirmed, packed or shipped." />
          ) : (
            <ul className="divide-y divide-line">
              {needsAttention.map((o) => (
                <li key={o._id}>
                  <Link to={`/sales/orders?open=${o._id}`} className="flex items-center gap-4 py-3.5 hover:bg-cream sm:px-2">
                    <div className="min-w-0 flex-1">
                      <p className="font-semibold text-forest">{o.orderNumber}</p>
                      <p className="truncate text-sm text-ink-muted">{o.user?.name || o.shippingAddress.fullName} · {o.shippingAddress.city} · {o.items.length} item{o.items.length > 1 ? 's' : ''}</p>
                    </div>
                    <div className="hidden text-right sm:block"><p className="font-semibold tabular text-forest">{money(o.total)}</p><p className="text-xs text-ink-muted">{timeAgo(o.createdAt)}</p></div>
                    <OrderStatusBadge status={o.status} />
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </Card>

        <div className="space-y-4">
          <StatCard label="Your orders (30 days)" value={num(mine.orders)} hint={`${mine.delivered} delivered`} />
          <StatCard label="Revenue you handled" value={money(mine.revenue)} hint="Last 30 days" />
          <StatCard label="Store total (30 days)" value={money(store.revenue)} hint={`${num(store.orders)} orders · ${money(store.aov)} average`} />
        </div>
      </div>

      <Card>
        <CardHeader title="Store sales, last 30 days" />
        <RevenueChart series={series.map((r) => ({ ...r, previousRevenue: undefined }))} height={260} />
      </Card>
    </div>
  );
}
