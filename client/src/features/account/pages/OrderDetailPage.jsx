import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowLeft, Check, Download, Package, RotateCcw } from 'lucide-react';
import { toast } from 'sonner';
import { Badge, Button, Card, ErrorState, Modal, OrderStatusBadge, PageLoader, PaymentBadge, Select, Textarea, useConfirm } from '@/components/ui';
import { api, get, post, getErrorMessage } from '@/lib/api';
import { dateLong, dateTime, imageUrl, money } from '@/lib/format';

const STEPS = [
  ['pending', 'Placed'],
  ['confirmed', 'Confirmed'],
  ['processing', 'Packing'],
  ['shipped', 'Shipped'],
  ['out_for_delivery', 'Out for delivery'],
  ['delivered', 'Delivered'],
];

export default function OrderDetailPage() {
  const { id } = useParams();
  const queryClient = useQueryClient();
  const confirm = useConfirm();
  const [exchangeOpen, setExchangeOpen] = useState(false);

  // Check the authenticated order after the redirect. The return URL never proves payment.
  const checkout = useMutation({
    mutationFn: () => post('/orders/mine/' + id + '/checkout'),
    onSuccess: ({ data }) => window.location.assign(data.url),
    onError: (err) => { toast.error(getErrorMessage(err)); order.refetch(); },
  });
  const order = useQuery({
    refetchInterval: ({ state }) => state.data?.payment?.method === 'card' &&
      state.data.payment.status === 'pending' && state.dataUpdateCount < 10 ? 4000 : false,
    queryKey: ['orders', id], queryFn: async () => (await get(`/orders/mine/${id}`)).data });

  const exchangesQuery = useQuery({
    queryKey: ['exchanges', 'mine'],
    queryFn: async () => {
      try {
        const res = await get('/exchanges/mine');
        return res?.data || [];
      } catch {
        return [];
      }
    },
  });

  const orderExchanges = (exchangesQuery.data || []).filter(
    (ex) => String(ex.order?._id || ex.order) === String(id)
  );

  const cancel = useMutation({
    mutationFn: () => post(`/orders/mine/${id}/cancel`, {}),
    onSuccess: () => {
      toast.success('Order cancelled');
      queryClient.invalidateQueries({ queryKey: ['orders'] });
    },
    onError: (e) => toast.error(getErrorMessage(e)),
  });

  if (order.isPending) return <PageLoader />;
  if (order.isError) return <ErrorState error={order.error} onRetry={order.refetch} />;
  const o = order.data;

  const reached = STEPS.findIndex(([s]) => s === o.status);
  const ended = ['cancelled', 'returned'].includes(o.status);
  const cardPending = o.payment.method === 'card' && o.payment.status === 'pending' && !ended;
  const canCancel = ['pending', 'confirmed'].includes(o.status) &&
    (o.payment.method !== 'card' || o.payment.status === 'refunded');
  const canExchange = o.status === 'delivered' && Date.now() - new Date(o.tracking?.deliveredAt || o.updatedAt).getTime() < 14 * 86400000;

  // The invoice is a PDF behind a sign-in, so it is fetched with the token and opened as a blob.
  const downloadInvoice = async () => {
    try {
      const res = await api.get(`/orders/mine/${id}/invoice`, { responseType: 'blob' });
      window.open(URL.createObjectURL(res.data), '_blank', 'noopener');
    } catch (e) {
      toast.error(getErrorMessage(e));
    }
  };

  const askCancel = async () => {
    if (await confirm({ title: 'Cancel this order?', description: 'The items go back on the shelf and any payment is refunded.', confirmLabel: 'Cancel order', cancelLabel: 'Keep order', tone: 'danger' })) {
      cancel.mutate();
    }
  };

  return (
    <section aria-labelledby="order-title" className="space-y-5">
      <Link to="/account/orders" className="inline-flex items-center gap-1.5 text-sm font-semibold text-caramel hover:underline"><ArrowLeft className="h-4 w-4" aria-hidden /> All orders</Link>

      {/* A customer returning from a closed checkout tab can resume the original reservation. */}
      {cardPending && <Card>
        <h2 className="font-serif text-xl font-bold">Awaiting card payment</h2>
        <p className="my-3 text-sm text-ink-muted">If you already paid, allow a moment for confirmation. Unpaid reservations expire after an hour.</p>
        <Button onClick={() => checkout.mutate()} disabled={checkout.isPending}>Continue to Stripe</Button>
      </Card>}
      <Card>
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <h2 id="order-title" className="font-serif text-2xl font-bold text-forest">{/* Preserve the demo label after switching to live sales. */}{o.isDemo && 'Demo · '}{o.orderNumber}</h2>
            <p className="text-sm text-ink-muted">Placed {dateLong(o.createdAt)}</p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <OrderStatusBadge status={o.status} />
            <PaymentBadge status={o.payment.status} />
          </div>
        </div>

        {!ended ? (
          <ol className="mt-7 grid grid-cols-3 gap-y-5 sm:grid-cols-6" aria-label="Order progress">
            {STEPS.map(([key, label], i) => {
              const done = i <= reached;
              return (
                <li key={key} className="flex flex-col items-center gap-2 text-center">
                  <span className={`grid h-9 w-9 place-items-center rounded-full text-sm font-bold ${done ? 'bg-forest text-white' : 'bg-cream-surface text-ink-light'}`}>
                    {done ? <Check className="h-4 w-4" aria-hidden /> : i + 1}
                  </span>
                  <span className={`text-xs ${done ? 'font-semibold text-forest' : 'text-ink-light'}`}>{label}</span>
                </li>
              );
            })}
          </ol>
        ) : (
          <p className="mt-5 rounded-xl bg-cream p-4 text-sm text-ink-muted">
            This order was {o.status}.{o.cancelReason ? ` Reason: ${o.cancelReason}.` : ''}
          </p>
        )}

        {o.tracking?.trackingNumber && (
          <p className="mt-5 flex items-center gap-2 rounded-xl bg-info-soft px-4 py-3 text-sm text-info">
            <Package className="h-4 w-4" aria-hidden /> {o.tracking.courier}: <strong>{o.tracking.trackingNumber}</strong>
          </p>
        )}
      </Card>

      <Card>
        <h3 className="font-serif text-lg font-bold text-forest">Items</h3>
        <ul className="mt-2 divide-y divide-line">
          {o.items.map((i) => (
            <li key={i._id} className="flex items-center gap-4 py-4">
              <img src={imageUrl(i.image)} alt="" className="h-16 w-16 rounded-xl bg-cream-surface object-cover" />
              <div className="min-w-0 flex-1">
                <Link to={`/product/${i.slug}`} className="font-semibold text-forest hover:text-caramel">{i.name}</Link>
                <p className="text-sm text-ink-muted">{[i.color, i.size].filter(Boolean).join(' · ')} · Qty {i.quantity}</p>
              </div>
              <p className="font-semibold tabular text-forest">{money(i.price * i.quantity)}</p>
            </li>
          ))}
        </ul>
        <dl className="mt-4 space-y-2 border-t border-line pt-4 text-sm">
          <Line label="Subtotal" value={money(o.subtotal)} />
          {o.discount > 0 && <Line label={`Discount${o.couponCode ? ` (${o.couponCode})` : ''}`} value={`−${money(o.discount)}`} />}
          <Line label="Delivery" value={o.shippingFee ? money(o.shippingFee) : 'Free'} />
          <div className="flex justify-between pt-2 text-base font-bold text-forest"><dt>Total</dt><dd className="tabular">{money(o.total)}</dd></div>
        </dl>
      </Card>

      {/* Customer Return & Exchange History (CL-022) */}
      {orderExchanges.length > 0 && (
        <Card>
          <div className="flex items-center gap-2 mb-3">
            <RotateCcw className="h-5 w-5 text-forest" aria-hidden />
            <h3 className="font-serif text-lg font-bold text-forest">Returns & Exchanges</h3>
          </div>
          <div className="divide-y divide-line">
            {orderExchanges.map((ex) => (
              <div key={ex._id} className="py-3 flex flex-wrap items-center justify-between gap-3 text-sm">
                <div>
                  <div className="flex items-center gap-2">
                    <span className="font-semibold text-forest uppercase">{ex.ticketNumber}</span>
                    <Badge variant={ex.type === 'return' ? 'warning' : 'default'} className="capitalize">
                      {ex.type}
                    </Badge>
                    <Badge
                      variant={
                        ex.status === 'completed'
                          ? 'success'
                          : ex.status === 'rejected'
                          ? 'danger'
                          : 'warning'
                      }
                      className="capitalize"
                    >
                      {ex.status}
                    </Badge>
                  </div>
                  <p className="text-xs text-ink-muted mt-1">
                    Requested on {dateLong(ex.createdAt)}
                    {ex.desiredSize ? ` · Desired size: ${ex.desiredSize}` : ''}
                  </p>
                  <p className="text-xs text-ink-muted mt-0.5">Reason: {ex.reason}</p>
                </div>
              </div>
            ))}
          </div>
        </Card>
      )}

      <div className="grid gap-5 sm:grid-cols-2">
        <Card>
          <h3 className="font-serif text-lg font-bold text-forest">Delivery address</h3>
          <p className="mt-2 text-sm leading-relaxed text-ink-muted">{o.shippingAddress.fullName}<br />{o.shippingAddress.line1}{o.shippingAddress.line2 ? `, ${o.shippingAddress.line2}` : ''}<br />{o.shippingAddress.city}<br />{o.shippingAddress.phone}</p>
        </Card>
        <Card>
          <h3 className="font-serif text-lg font-bold text-forest">History</h3>
          <ul className="mt-2 space-y-2 text-sm">
            {[...o.statusHistory].reverse().map((h, i) => (
              <li key={i} className="flex justify-between gap-3"><span className="capitalize text-forest">{h.status.replace(/_/g, ' ')}</span><span className="text-ink-muted">{dateTime(h.at)}</span></li>
            ))}
          </ul>
        </Card>
      </div>

      <div className="flex flex-wrap gap-3">
        <Button variant="outline" onClick={downloadInvoice}><Download className="h-4 w-4" aria-hidden /> Invoice</Button>
        {canExchange && <Button variant="outline" onClick={() => setExchangeOpen(true)}>Return or exchange</Button>}
        {canCancel && <Button variant="danger" onClick={askCancel} loading={cancel.isPending}>Cancel order</Button>}
      </div>

      <ExchangeModal open={exchangeOpen} onClose={() => setExchangeOpen(false)} order={o} />
    </section>
  );
}

const Line = ({ label, value }) => <div className="flex justify-between"><dt className="text-ink-muted">{label}</dt><dd className="font-semibold tabular text-forest">{value}</dd></div>;

function ExchangeModal({ open, onClose, order }) {
  const queryClient = useQueryClient();
  const [type, setType] = useState('exchange');
  const [selected, setSelected] = useState({});
  const [reason, setReason] = useState('');
  const [desiredSize, setDesiredSize] = useState('');
  const [error, setError] = useState('');

  const send = useMutation({
    mutationFn: () =>
      post('/exchanges', {
        orderId: order._id,
        type,
        reason,
        desiredSize: type === 'exchange' && desiredSize ? desiredSize : undefined,
        items: Object.entries(selected).filter(([, on]) => on).map(([orderItemId]) => ({ orderItemId, quantity: 1 })),
      }),
    onSuccess: () => {
      toast.success('Request sent. We will reply within a day');
      queryClient.invalidateQueries({ queryKey: ['exchanges', 'mine'] });
      onClose();
    },
    onError: (e) => setError(getErrorMessage(e)),
  });

  const submit = () => {
    setError('');
    if (!Object.values(selected).some(Boolean)) return setError('Choose at least one item');
    if (reason.trim().length < 5) return setError('Tell us what went wrong');
    return send.mutate();
  };

  return (
    <Modal open={open} onClose={onClose} title="Return or exchange" description="You have 14 days from delivery." footer={<><Button variant="outline" onClick={onClose}>Cancel</Button><Button onClick={submit} loading={send.isPending}>Send request</Button></>}>
      <div className="space-y-5">
        <Select label="What would you like?" value={type} onChange={(e) => setType(e.target.value)}>
          <option value="exchange">Exchange for another size</option>
          <option value="return">Return for a refund</option>
        </Select>
        <fieldset>
          <legend className="mb-2 text-sm font-semibold text-forest">Which items?</legend>
          <ul className="space-y-2">
            {order.items.map((i) => (
              <li key={i._id}>
                <label className="flex cursor-pointer items-center gap-3 rounded-xl border border-line p-3 hover:border-forest/50">
                  <input type="checkbox" checked={Boolean(selected[i._id])} onChange={(e) => setSelected((s) => ({ ...s, [i._id]: e.target.checked }))} className="h-5 w-5 accent-forest" />
                  <img src={imageUrl(i.image)} alt="" className="h-10 w-10 rounded-lg object-cover" />
                  <span className="text-sm font-semibold text-forest">{i.name} <span className="font-normal text-ink-muted">· {i.size}</span></span>
                </label>
              </li>
            ))}
          </ul>
        </fieldset>
        {type === 'exchange' && <Select label="Size you would like instead" value={desiredSize} onChange={(e) => setDesiredSize(e.target.value)}><option value="">Not sure yet</option>{['XS', 'S', 'M', 'L', 'XL', 'XXL', 'US 7', 'US 8', 'US 9', 'US 10', 'US 11', 'US 12'].map((s) => <option key={s}>{s}</option>)}</Select>}
        <Textarea label="What went wrong?" value={reason} onChange={(e) => setReason(e.target.value)} rows={3} required />
        {error && <p role="alert" className="text-sm font-medium text-danger">{error}</p>}
      </div>
    </Modal>
  );
}
