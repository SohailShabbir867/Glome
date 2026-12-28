import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { RefreshCcw } from 'lucide-react';
import { toast } from 'sonner';
import { Badge, Button, Card, EmptyState, ErrorState, Modal, Pagination, Skeleton, Table, Tabs, Textarea } from '@/components/ui';
import { get, put, getErrorMessage } from '@/lib/api';
import { dateTime } from '@/lib/format';
import PageHeader from '@/features/dashboard/PageHeader';

const TABS = [
  { value: '', label: 'All' },
  { value: 'requested', label: 'New' },
  { value: 'approved', label: 'Approved' },
  { value: 'received', label: 'Received' },
  { value: 'completed', label: 'Completed' },
  { value: 'rejected', label: 'Rejected' },
];

const TONE = { requested: 'warning', approved: 'info', received: 'caramel', completed: 'success', rejected: 'danger' };

// What the person handling the request can do next, and what it means.
const ACTIONS = {
  requested: [
    { status: 'approved', label: 'Approve', hint: 'The customer is told to send the items back.' },
    { status: 'rejected', label: 'Reject', variant: 'outline', needsNote: true },
  ],
  approved: [
    { status: 'received', label: 'Items received', hint: 'The items go back into stock.' },
    { status: 'rejected', label: 'Reject', variant: 'outline', needsNote: true },
  ],
  received: [{ status: 'completed', label: 'Complete', hint: 'Close this request. Refund or send the new size separately.' }],
};

export default function ExchangesPage() {
  const [status, setStatus] = useState('');
  const [page, setPage] = useState(1);
  const [active, setActive] = useState(null);
  const queryClient = useQueryClient();

  const list = useQuery({ queryKey: ['exchanges', status, page], queryFn: () => get('/staff/exchanges', { status: status || undefined, page, limit: 15 }), placeholderData: (p) => p });
  const rows = list.data?.data || [];

  const close = () => setActive(null);
  const done = () => { close(); queryClient.invalidateQueries({ queryKey: ['exchanges'] }); queryClient.invalidateQueries({ queryKey: ['admin-dashboard'] }); };

  return (
    <div className="space-y-5">
      <PageHeader title="Exchanges and returns" description="Customers can ask within 14 days of delivery. Approve, receive the items, then complete." />
      <Tabs tabs={TABS} value={status} onChange={(v) => { setStatus(v); setPage(1); }} label="Request status" />

      <Card padded={false}>
        {list.isError ? <ErrorState error={list.error} onRetry={list.refetch} /> : list.isPending ? (
          <div className="space-y-3 p-5">{[1, 2, 3, 4].map((n) => <Skeleton key={n} className="h-12" />)}</div>
        ) : rows.length === 0 ? (
          <EmptyState icon={RefreshCcw} title="No requests" description="Exchange and return requests from customers appear here." />
        ) : (
          <div className="px-2 pb-2">
            <div className="hidden md:block">
              <Table
                caption="Exchange requests"
                rows={rows}
                onRowClick={setActive}
                columns={[
                  { key: 'ticketNumber', header: 'Ticket', render: (r) => <span className="font-semibold text-forest">{r.ticketNumber}</span> },
                  { key: 'type', header: 'Type', render: (r) => <Badge>{r.type === 'return' ? 'Return' : 'Exchange'}</Badge> },
                  { key: 'customer', header: 'Customer', render: (r) => <span><span className="block font-semibold text-forest">{r.user?.name}</span><span className="text-xs text-ink-muted">Order {r.order?.orderNumber}</span></span> },
                  { key: 'items', header: 'Items', render: (r) => <span className="text-ink-muted">{r.items.map((i) => i.name).join(', ')}</span> },
                  { key: 'createdAt', header: 'Asked', render: (r) => <span className="text-ink-muted">{dateTime(r.createdAt)}</span> },
                  { key: 'status', header: 'Status', render: (r) => <Badge tone={TONE[r.status]}>{r.status}</Badge> },
                ]}
              />
            </div>
            <ul aria-label="Exchange requests" className="divide-y divide-line/70 md:hidden">
              {rows.map((r) => (
                <li key={r._id}>
                  <button
                    type="button"
                    onClick={() => setActive(r)}
                    className="block w-full rounded-xl px-2.5 py-3.5 text-left transition-colors hover:bg-cream focus-visible:bg-cream focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-forest/30"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="break-words font-semibold text-forest">{r.ticketNumber}</p>
                        <p className="mt-0.5 truncate text-sm font-medium text-forest">{r.user?.name}</p>
                        <p className="text-xs text-ink-muted">Order {r.order?.orderNumber}</p>
                      </div>
                      <div className="flex shrink-0 flex-wrap justify-end gap-1.5">
                        <Badge>{r.type === 'return' ? 'Return' : 'Exchange'}</Badge>
                        <Badge tone={TONE[r.status]}>{r.status}</Badge>
                      </div>
                    </div>
                    <dl className="mt-2.5 space-y-1 text-xs">
                      <div className="min-w-0">
                        <dt className="inline text-ink-muted">Items: </dt>
                        <dd className="inline break-words text-forest">{r.items.map((i) => i.name).join(', ')}</dd>
                      </div>
                      <div className="min-w-0">
                        <dt className="inline text-ink-muted">Asked: </dt>
                        <dd className="inline text-forest tabular">{dateTime(r.createdAt)}</dd>
                      </div>
                    </dl>
                  </button>
                </li>
              ))}
            </ul>
            <div className="px-3 pb-3"><Pagination meta={list.data?.meta} onPage={setPage} /></div>
          </div>
        )}
      </Card>

      {active && <ResolveModal request={active} onClose={close} onDone={done} />}
    </div>
  );
}

function ResolveModal({ request: r, onClose, onDone }) {
  const [note, setNote] = useState(r.resolutionNote || '');
  const [error, setError] = useState('');
  const actions = ACTIONS[r.status] || [];

  const update = useMutation({
    mutationFn: (status) => put(`/staff/exchanges/${r._id}`, { status, resolutionNote: note || undefined }),
    onSuccess: ({ message }) => { toast.success(message); onDone(); },
    onError: (e) => toast.error(getErrorMessage(e)),
  });

  const act = (a) => {
    if (a.needsNote && note.trim().length < 3) return setError('Tell the customer why. They will see this');
    setError('');
    return update.mutate(a.status);
  };

  return (
    <Modal open onClose={onClose} title={`${r.type === 'return' ? 'Return' : 'Exchange'} ${r.ticketNumber}`} description={`Order ${r.order?.orderNumber} · ${r.user?.name} (${r.user?.email})`}
      footer={actions.map((a) => <Button key={a.status} variant={a.variant || 'primary'} loading={update.isPending && update.variables === a.status} onClick={() => act(a)}>{a.label}</Button>)}>
      <div className="space-y-5">
        <div>
          <p className="text-sm font-semibold text-forest">Items</p>
          <ul className="mt-1 list-disc pl-5 text-sm text-ink-muted">{r.items.map((i, k) => <li key={k}>{i.name} × {i.quantity}</li>)}</ul>
        </div>
        <div><p className="text-sm font-semibold text-forest">Reason given</p><p className="mt-1 text-sm text-ink-muted">{r.reason}</p></div>
        {r.desiredSize && <div><p className="text-sm font-semibold text-forest">Wants size</p><p className="mt-1 text-sm text-ink-muted">{r.desiredSize}</p></div>}
        {actions.length > 0 ? (
          <>
            <Textarea label="Note to the customer" hint={actions.map((a) => a.hint).filter(Boolean).join(' ')} rows={3} value={note} onChange={(e) => { setNote(e.target.value); setError(''); }} error={error} />
          </>
        ) : (
          <p className="rounded-xl bg-cream p-3 text-sm text-ink-muted">This request is {r.status}.{r.resolutionNote && ` Note: ${r.resolutionNote}`}</p>
        )}
      </div>
    </Modal>
  );
}
