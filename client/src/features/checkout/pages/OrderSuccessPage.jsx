import { Link, useLocation, useParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { CheckCircle2 } from 'lucide-react';
import { Button, Card, PageLoader } from '@/components/ui';
import { get } from '@/lib/api';
import { imageUrl, money } from '@/lib/format';

export default function OrderSuccessPage() {
  const { id } = useParams();
  const { state } = useLocation();
  // The order arrives with the navigation; reloading the page fetches it again.
  const { data, isLoading } = useQuery({
    queryKey: ['orders', id],
    queryFn: async () => {
      try {
        const res = await get(`/orders/mine/${id}`);
        return res?.data;
      } catch {
        return null;
      }
    },
    initialData: state?.order,
  });

  if (isLoading && !state?.order) return <PageLoader />;

  if (!data) {
    return (
      <main id="main" className="min-h-screen bg-cream px-4 py-16 flex items-center justify-center">
        <div className="mx-auto max-w-md text-center bg-white p-8 rounded-3xl shadow-sm border border-line">
          <CheckCircle2 className="mx-auto h-12 w-12 text-forest" aria-hidden />
          <h1 className="mt-4 font-serif text-2xl font-bold text-forest">Order Confirmation</h1>
          <p className="mt-2 text-sm text-ink-muted">
            Your order has been recorded. You can view all your orders in your account portal.
          </p>
          <div className="mt-6 flex flex-col gap-2.5">
            <Button to="/account/orders" size="md">View My Orders</Button>
            <Button to="/shop" variant="outline" size="md">Continue Shopping</Button>
          </div>
        </div>
      </main>
    );
  }

  // Returning from a card provider does not establish payment. Refer to the stored status.
  const message = data.isDemo ? 'Demo order saved. No payment is due.'
    : data.payment?.method === 'card' ? 'See your order for the current Stripe payment status.'
    : data.payment?.method === 'bank_transfer' ? 'Use the transfer instructions shown at checkout.'
    : 'Pay the courier on delivery.';

  return (
    <main id="main" className="min-h-screen bg-cream px-4 py-14">
      <div className="mx-auto max-w-xl text-center">
        <CheckCircle2 className="mx-auto h-14 w-14 text-success" aria-hidden />
        <h1 className="mt-4 font-serif text-4xl font-bold text-forest">Thank you for your order</h1>
        <p className="mt-2 text-ink-muted">
          Order <strong className="text-forest">{data.orderNumber}</strong> has been recorded.
        </p>

        <Card className="mt-8 text-left">
          <ul className="divide-y divide-line">
            {data.items.map((i) => (
              <li key={i._id} className="flex items-center gap-3 py-3">
                <img src={imageUrl(i.image)} alt="" className="h-14 w-14 rounded-lg bg-cream-surface object-cover" />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-semibold text-forest">{i.name}</p>
                  <p className="text-xs text-ink-muted">{[i.color, i.size].filter(Boolean).join(' · ')} · Qty {i.quantity}</p>
                </div>
                <p className="text-sm font-semibold tabular text-forest">{money(i.price * i.quantity)}</p>
              </li>
            ))}
          </ul>
          <div className="mt-3 flex justify-between border-t border-line pt-4 text-base font-bold text-forest">
            <span>Total</span>
            <span className="tabular">{money(data.total)}</span>
          </div>
          <p className="mt-4 text-sm text-ink-muted">
            {message}
          </p>
        </Card>

        <div className="mt-8 flex flex-wrap justify-center gap-3">
          <Button to={`/account/orders/${data._id}`} size="lg">Track your order</Button>
          <Button to="/shop" variant="outline" size="lg">Keep shopping</Button>
        </div>
        <p className="mt-6 text-sm text-ink-muted">
          Questions? <Link to="/contact" className="font-semibold text-caramel hover:underline">Contact us</Link>
        </p>
      </div>
    </main>
  );
}
