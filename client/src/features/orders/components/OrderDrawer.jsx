import { useState } from 'react';
import { useSelector } from 'react-redux';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { CheckCircle2, FileText, Mail, MapPin, Phone, UserCheck } from 'lucide-react';
import { toast } from 'sonner';
import { Badge, Button, Drawer, ErrorState, Input, Modal, OrderStatusBadge, PaymentBadge, Select, Spinner, Textarea } from '@/components/ui';
import { get, post, put, getErrorMessage } from '@/lib/api';
import { dateTime, money, titleCase } from '@/lib/format';
import { selectCurrentUser } from '@/features/auth/authSlice';
import { OWNER_ROLES } from '@/constants/roles';
import { openPdf } from '@/features/dashboard/download';

// The next step for each status. Mirrors the server's workflow, which enforces it.
const NEXT = {
  pending: { status: 'confirmed', label: 'Confirm order', hint: 'Check the details, then confirm.' },
  confirmed: { status: 'processing', label: 'Start packing', hint: 'Pick the items and pack them.' },
  processing: { status: 'shipped', label: 'Hand to courier', hint: 'Add the courier and tracking number.', needsTracking: true },
  shipped: { status: 'out_for_delivery', label: 'Mark out for delivery' },
  out_for_delivery: { status: 'delivered', label: 'Mark delivered', hint: 'Cash on delivery orders are marked paid.' },
};

export default function OrderDrawer({ orderId, onClose }) {
  const user = useSelector(selectCurrentUser);
  const queryClient = useQueryClient();
  const [trackingOpen, setTrackingOpen] = useState(false);
  const [cancelOpen, setCancelOpen] = useState(false);
  const [refundOpen, setRefundOpen] = useState(false);

  const canManagePayments =
    OWNER_ROLES.includes(user?.role) ||
    (Array.isArray(user?.permissions) && user.permissions.includes('orders.refund'));

  const order = useQuery({ queryKey: ['staff-order', orderId], queryFn: async () => (await get(`/staff/orders/${orderId}`)).data, enabled: Boolean(orderId) });
  const staff = useQuery({ queryKey: ['team'], queryFn: async () => (await get('/staff/team')).data, enabled: Boolean(orderId) && OWNER_ROLES.includes(user.role) });

  const refresh = () => {
    queryClient.invalidateQueries({ queryKey: ['staff-orders'] });
    queryClient.invalidateQueries({ queryKey: ['staff-order', orderId] });
    queryClient.invalidateQueries({ queryKey: ['admin-dashboard'] });
  };

  const changeStatus = useMutation({
    mutationFn: (body) => post(`/staff/orders/${orderId}/status`, body),
    onSuccess: ({ message }) => { toast.success(message); refresh(); setTrackingOpen(false); setCancelOpen(false); },
    onError: (e) => toast.error(getErrorMessage(e)),
  });
  const claim = useMutation({ mutationFn: () => post(`/staff/orders/${orderId}/claim`), onSuccess: ({ message }) => { toast.success(message); refresh(); }, onError: (e) => toast.error(getErrorMessage(e)) });
  const assign = useMutation({ mutationFn: (assigneeId) => post(`/staff/orders/${orderId}/assign`, { assigneeId: assigneeId || null }), onSuccess: () => { toast.success('Order assigned'); refresh(); }, onError: (e) => toast.error(getErrorMessage(e)) });
  const markPaid = useMutation({ mutationFn: () => post(`/staff/orders/${orderId}/paid`, {}), onSuccess: ({ message }) => { toast.success(message); refresh(); }, onError: (e) => toast.error(getErrorMessage(e)) });
  const refund = useMutation({
    mutationFn: (body) => post(`/staff/orders/${orderId}/refund`, body),
    onSuccess: ({ message }) => {
      toast.success(message || 'Refund issued successfully');
      refresh();
      setRefundOpen(false);
    },
    onError: (e) => toast.error(getErrorMessage(e)),
  });

  const o = order.data;
  const next = o && NEXT[o.status];

  const advance = () => (next.needsTracking ? setTrackingOpen(true) : changeStatus.mutate({ status: next.status }));

  return (
    // Keep sample orders identifiable during fulfillment.
    <Drawer open={Boolean(orderId)} onClose={onClose} title={o ? (o.isDemo ? 'Demo · ' : '') + o.orderNumber : 'Order'} width="max-w-2xl">
      {order.isPending && <Spinner />}
      {order.isError && <ErrorState error={order.error} onRetry={order.refetch} />}
      {o && (
        <div className="space-y-6 p-5">
          <div className="flex flex-wrap items-center gap-2">
            <OrderStatusBadge status={o.status} />
            <PaymentBadge status={o.payment.status} />
            <Badge>{o.payment.method === 'cod' ? 'Cash on delivery' : titleCase(o.payment.method)}</Badge>
            <span className="ml-auto text-sm text-ink-muted">Placed {dateTime(o.createdAt)}</span>
          </div>

          {/* The one thing to do next */}
          {next && (
            <section className="rounded-2xl bg-forest p-5 text-white" aria-label="Next step">
              <p className="font-serif text-lg font-bold">{next.label}</p>
              {next.hint && <p className="mt-0.5 text-sm text-white/70">{next.hint}</p>}
              <div className="mt-4 flex flex-wrap gap-2">
                <Button variant="accent" onClick={advance} loading={changeStatus.isPending}>{next.label}</Button>
                {['pending', 'confirmed', 'processing'].includes(o.status) && (
                  <Button variant="ghost" className="!text-white hover:!bg-white/10" onClick={() => setCancelOpen(true)}>Cancel order</Button>
                )}
              </div>
            </section>
          )}
          {o.status === 'delivered' && <p className="flex items-center gap-2 rounded-xl bg-success-soft p-4 text-sm font-semibold text-success"><CheckCircle2 className="h-5 w-5" aria-hidden /> Delivered {o.tracking?.deliveredAt && dateTime(o.tracking.deliveredAt)}</p>}
          {['cancelled', 'returned'].includes(o.status) && <p className="rounded-xl bg-cream p-4 text-sm text-ink-muted">This order was {o.status}.{o.cancelReason && ` Reason: ${o.cancelReason}.`}</p>}

          <section aria-labelledby="od-items">
            <h3 id="od-items" className="mb-2 font-serif text-lg font-bold text-forest">Items to pack</h3>
            <ul className="divide-y divide-line rounded-2xl border border-line">
              {o.items.map((i) => (
                <li key={i._id} className="flex items-center gap-3 p-3">
                  <img src={i.image} alt="" className="h-14 w-14 rounded-lg bg-cream-surface object-cover" />
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-semibold text-forest">{i.name}</p>
                    <p className="text-sm text-ink-muted">{[i.color, i.size].filter(Boolean).join(' · ')} · SKU {i.sku}</p>
                  </div>
                  <p className="text-sm text-ink-muted tabular">{i.quantity} × {money(i.price)}</p>
                </li>
              ))}
            </ul>
            <dl className="mt-3 space-y-1.5 text-sm">
              <Row label="Subtotal" value={money(o.subtotal)} />
              {o.discount > 0 && <Row label={`Discount ${o.couponCode || ''}`} value={`−${money(o.discount)}`} />}
              <Row label="Delivery" value={o.shippingFee ? money(o.shippingFee) : 'Free'} />
              <div className="flex justify-between pt-1.5 text-base font-bold text-forest"><dt>Total</dt><dd className="tabular">{money(o.total)}</dd></div>
            </dl>
          </section>

          <div className="grid gap-4 sm:grid-cols-2">
            <section className="rounded-2xl border border-line p-4" aria-label="Customer">
              <h3 className="font-serif text-lg font-bold text-forest">Customer</h3>
              <p className="mt-2 font-semibold text-forest">{o.user?.name}</p>
              <p className="mt-1 flex items-center gap-2 text-sm text-ink-muted"><Mail className="h-4 w-4" aria-hidden />{o.user?.email}</p>
              <p className="mt-1 flex items-center gap-2 text-sm text-ink-muted"><Phone className="h-4 w-4" aria-hidden />{o.shippingAddress.phone}</p>
              {o.user?.stats && <p className="mt-2 text-xs text-ink-muted">{o.user.stats.orderCount} orders · {money(o.user.stats.totalSpent)} spent</p>}
            </section>
            <section className="rounded-2xl border border-line p-4" aria-label="Delivery address">
              <h3 className="font-serif text-lg font-bold text-forest">Deliver to</h3>
              <p className="mt-2 flex gap-2 text-sm leading-relaxed text-ink-muted"><MapPin className="mt-0.5 h-4 w-4 shrink-0" aria-hidden /><span>{o.shippingAddress.fullName}<br />{o.shippingAddress.line1}{o.shippingAddress.line2 ? `, ${o.shippingAddress.line2}` : ''}<br />{o.shippingAddress.city} {o.shippingAddress.postalCode}</span></p>
            </section>
          </div>

          {o.customerNote && <p className="rounded-xl bg-caramel-light p-4 text-sm text-forest"><strong>Customer note:</strong> {o.customerNote}</p>}
          {o.tracking?.trackingNumber && <p className="rounded-xl bg-info-soft p-4 text-sm text-info"><strong>{o.tracking.courier}</strong> tracking: {o.tracking.trackingNumber}</p>}

          <section aria-label="Handling" className="rounded-2xl border border-line p-4">
            <h3 className="font-serif text-lg font-bold text-forest">Handling</h3>
            <div className="mt-3 flex flex-wrap items-end gap-3">
              <p className="text-sm text-ink-muted">Handled by <strong className="text-forest">{o.assignedTo?.name || 'nobody yet'}</strong></p>
              {!o.assignedTo && <Button size="sm" variant="outline" onClick={() => claim.mutate()} loading={claim.isPending}><UserCheck className="h-4 w-4" aria-hidden /> Take this order</Button>}
              {OWNER_ROLES.includes(user.role) && staff.data && (
                <Select aria-label="Assign to" value={o.assignedTo?._id || ''} onChange={(e) => assign.mutate(e.target.value)} className="h-10 min-w-48" wrapperClassName="ml-auto">
                  <option value="">Unassigned</option>
                  {staff.data.map((s) => <option key={s._id} value={s._id}>{s.name}</option>)}
                </Select>
              )}
            </div>
            {canManagePayments && o.payment.status === 'pending' && o.payment.method !== 'cod' && (
              <Button size="sm" variant="soft" className="mt-3" onClick={() => markPaid.mutate()} loading={markPaid.isPending}>Mark payment received</Button>
            )}
            {canManagePayments && (o.payment.status === 'paid' || o.status === 'returned') && (
              <Button size="sm" variant="danger" className="mt-3 ml-2" onClick={() => setRefundOpen(true)}>Issue refund</Button>
            )}
          </section>

          <NoteEditor order={o} onSaved={refresh} />

          <section aria-label="History">
            <h3 className="mb-2 font-serif text-lg font-bold text-forest">History</h3>
            <ol className="space-y-2.5 border-l-2 border-line pl-4">
              {[...o.statusHistory].reverse().map((h, i) => (
                <li key={i} className="relative text-sm">
                  <span className="absolute -left-[22px] top-1.5 h-2.5 w-2.5 rounded-full bg-forest" aria-hidden />
                  <span className="font-semibold capitalize text-forest">{h.status.replace(/_/g, ' ')}</span>
                  <span className="text-ink-muted"> · {dateTime(h.at)}{h.by?.name ? ` · ${h.by.name}` : ''}</span>
                  {h.note && <span className="block text-ink-muted">{h.note}</span>}
                </li>
              ))}
            </ol>
          </section>

          <Button variant="outline" onClick={() => openPdf(`/staff/orders/${orderId}/invoice`)}><FileText className="h-4 w-4" aria-hidden /> Open invoice (PDF)</Button>
        </div>
      )}

      {o && <TrackingModal open={trackingOpen} onClose={() => setTrackingOpen(false)} loading={changeStatus.isPending} onSubmit={(tracking) => changeStatus.mutate({ status: 'shipped', tracking })} />}
      {o && <CancelModal open={cancelOpen} onClose={() => setCancelOpen(false)} loading={changeStatus.isPending} onSubmit={(cancelReason) => changeStatus.mutate({ status: 'cancelled', cancelReason })} />}
      {o && <RefundModal open={refundOpen} onClose={() => setRefundOpen(false)} loading={refund.isPending} onSubmit={(data) => refund.mutate(data)} order={o} />}
    </Drawer>
  );
}

const Row = ({ label, value }) => <div className="flex justify-between"><dt className="text-ink-muted">{label}</dt><dd className="font-semibold tabular text-forest">{value}</dd></div>;

function NoteEditor({ order, onSaved }) {
  const [note, setNote] = useState(order.internalNote || '');
  const save = useMutation({ mutationFn: () => put(`/staff/orders/${order._id}/note`, { internalNote: note }), onSuccess: () => { toast.success('Note saved'); onSaved(); }, onError: (e) => toast.error(getErrorMessage(e)) });
  return (
    <section aria-label="Internal note">
      <Textarea label="Internal note" hint="Only staff can see this." rows={2} value={note} onChange={(e) => setNote(e.target.value)} maxLength={1000} />
      {note !== (order.internalNote || '') && <Button size="sm" className="mt-2" onClick={() => save.mutate()} loading={save.isPending}>Save note</Button>}
    </section>
  );
}

function TrackingModal({ open, onClose, onSubmit, loading }) {
  const [courier, setCourier] = useState('TCS');
  const [trackingNumber, setTrackingNumber] = useState('');
  const [error, setError] = useState('');
  const submit = () => (trackingNumber.trim() ? onSubmit({ courier, trackingNumber: trackingNumber.trim() }) : setError('Enter the courier tracking number'));
  return (
    <Modal open={open} onClose={onClose} title="Hand to courier" description="The customer gets an email with these details." size="sm" footer={<><Button variant="outline" onClick={onClose}>Back</Button><Button onClick={submit} loading={loading}>Mark as shipped</Button></>}>
      <div className="space-y-4">
        <Select label="Courier" value={courier} onChange={(e) => setCourier(e.target.value)}>{['TCS', 'Leopards', 'M&P', 'PostEx', 'Trax', 'Other'].map((c) => <option key={c}>{c}</option>)}</Select>
        <Input label="Tracking number" value={trackingNumber} onChange={(e) => { setTrackingNumber(e.target.value); setError(''); }} error={error} required />
      </div>
    </Modal>
  );
}

function CancelModal({ open, onClose, onSubmit, loading }) {
  const [reason, setReason] = useState('');
  const [error, setError] = useState('');
  const submit = () => (reason.trim().length >= 3 ? onSubmit(reason.trim()) : setError('Add a short reason. The customer will see it'));
  return (
    <Modal open={open} onClose={onClose} title="Cancel this order?" description="Items go back to stock and the customer is emailed." size="sm" footer={<><Button variant="outline" onClick={onClose}>Keep order</Button><Button variant="danger" onClick={submit} loading={loading}>Cancel order</Button></>}>
      <Textarea label="Reason" rows={3} value={reason} onChange={(e) => { setReason(e.target.value); setError(''); }} error={error} required />
    </Modal>
  );
}

function RefundModal({ open, onClose, onSubmit, loading, order }) {
  const [amount, setAmount] = useState(order?.total ? String(order.total) : '');
  const [reason, setReason] = useState('');
  const [reference, setReference] = useState('');
  const [error, setError] = useState('');

  const submit = () => {
    const num = Number(amount);
    if (!amount || isNaN(num) || num <= 0) return setError('Enter a valid positive refund amount');
    if (order?.total && num > order.total) return setError(`Amount cannot exceed order total (${money(order.total)})`);
    return onSubmit({ amount: num, reason: reason.trim() || undefined, reference: reference.trim() || undefined });
  };

  return (
    <Modal open={open} onClose={onClose} title="Issue refund" description={`Refund order ${order?.orderNumber || ''}`} size="sm" footer={<><Button variant="outline" onClick={onClose}>Cancel</Button><Button variant="danger" onClick={submit} loading={loading}>Confirm refund</Button></>}>
      <div className="space-y-4">
        <Input label="Refund amount ($)" type="number" step="0.01" min="0.01" value={amount} onChange={(e) => { setAmount(e.target.value); setError(''); }} error={error} required />
        <Input label="Reason (optional)" value={reason} onChange={(e) => setReason(e.target.value)} placeholder="e.g. Return completed or requested by customer" />
        <Input label="Reference (optional)" value={reference} onChange={(e) => setReference(e.target.value)} placeholder="e.g. Transaction ID or payment reference" />
      </div>
    </Modal>
  );
}
