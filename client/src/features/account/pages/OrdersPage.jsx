import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { Package } from 'lucide-react';
import { Button, Card, EmptyState, ErrorState, OrderStatusBadge, Pagination, Skeleton } from '@/components/ui';
import { get } from '@/lib/api';
import { dateLong, imageUrl, money } from '@/lib/format';

export default function OrdersPage() {
  const [page, setPage] = useState(1);
  const orders = useQuery({
    queryKey: ['orders', 'mine', page],
    queryFn: () => get('/orders/mine', { page, limit: 6 }),
    placeholderData: (prev) => prev,
  });

  if (orders.isError) return <ErrorState error={orders.error} onRetry={orders.refetch} />;

  return (
    <section aria-labelledby="orders-title">
      <h2 id="orders-title" className="mb-4 font-serif text-2xl font-bold text-forest">Your orders</h2>

      {orders.isPending ? (
        <div className="space-y-4">{[1, 2, 3].map((n) => <Skeleton key={n} className="h-36" />)}</div>
      ) : orders.data.data.length === 0 ? (
        <Card><EmptyState icon={Package} title="No orders yet" description="When you place an order, you can track it here." action={<Button to="/shop">Start shopping</Button>} /></Card>
      ) : (
        <ul className="space-y-4">
          {orders.data.data.map((o) => (
            <li key={o._id}>
              <Card>
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <p className="font-semibold text-forest">{/* Preserve the demo label after switching to live sales. */}{o.isDemo && 'Demo · '}{o.orderNumber}</p>
                    <p className="text-sm text-ink-muted">Placed {dateLong(o.createdAt)}</p>
                  </div>
                  <div className="flex items-center gap-3">
                    <OrderStatusBadge status={o.status} />
                    <span className="font-bold tabular text-forest">{money(o.total)}</span>
                  </div>
                </div>
                <div className="mt-4 flex items-center justify-between gap-4">
                  <ul className="flex -space-x-3" aria-label={`${o.items.length} items`}>
                    {o.items.slice(0, 4).map((i) => (
                      <li key={i._id}><img src={imageUrl(i.image)} alt={i.name} className="h-14 w-14 rounded-xl border-2 border-white bg-cream-surface object-cover" /></li>
                    ))}
                    {o.items.length > 4 && <li className="grid h-14 w-14 place-items-center rounded-xl border-2 border-white bg-cream-surface text-sm font-semibold text-forest">+{o.items.length - 4}</li>}
                  </ul>
                  <Link to={`/account/orders/${o._id}`} className="rounded-full border border-line px-5 py-2.5 text-sm font-semibold text-forest hover:border-forest">View order</Link>
                </div>
              </Card>
            </li>
          ))}
        </ul>
      )}
      <Pagination meta={orders.data?.meta} onPage={setPage} />
    </section>
  );
}
