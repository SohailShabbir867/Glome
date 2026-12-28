import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useSelector } from 'react-redux';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Download, Mail, Users } from 'lucide-react';
import { toast } from 'sonner';
import { Avatar, Badge, Button, Card, Drawer, EmptyState, ErrorState, OrderStatusBadge, Pagination, SearchBox, Select, Skeleton, Spinner, Table, Tabs, useConfirm } from '@/components/ui';
import { get, put, getErrorMessage } from '@/lib/api';
import { dateLong, money } from '@/lib/format';
import { selectCurrentUser } from '@/features/auth/authSlice';
import { OWNER_ROLES } from '@/constants/roles';
import { downloadFile } from '@/features/dashboard/download';
import PageHeader from '@/features/dashboard/PageHeader';

const SEGMENTS = [
  { value: '', label: 'All' },
  { value: 'vip', label: 'Best customers' },
  { value: 'new', label: 'New this month' },
  { value: 'no_orders', label: 'Never ordered' },
  { value: 'inactive', label: 'Gone quiet' },
  { value: 'blocked', label: 'Blocked' },
];

export default function CustomersPage() {
  const user = useSelector(selectCurrentUser);
  const [segment, setSegment] = useState('');
  const [sort, setSort] = useState('recent');
  const [search, setSearch] = useState('');
  const [q, setQ] = useState('');
  const [page, setPage] = useState(1);
  const [openId, setOpenId] = useState(null);

  useEffect(() => { const t = setTimeout(() => { setQ(search); setPage(1); }, 350); return () => clearTimeout(t); }, [search]);

  const list = useQuery({ queryKey: ['customers', segment, sort, q, page], queryFn: () => get('/staff/customers', { segment: segment || undefined, sort, q: q || undefined, page, limit: 15 }), placeholderData: (p) => p });
  const rows = list.data?.data || [];

  return (
    <div className="space-y-5">
      <PageHeader
        title="Customers"
        description="Everyone who has an account. Use the groups to find who to help or who to email."
        actions={OWNER_ROLES.includes(user.role) && <Button variant="outline" onClick={() => downloadFile('/staff/export/customers', 'customers.csv')}><Download className="h-4 w-4" aria-hidden /> Export CSV</Button>}
      />
      <Tabs tabs={SEGMENTS} value={segment} onChange={(v) => { setSegment(v); setPage(1); }} label="Customer group" />
      <div className="flex flex-wrap items-center gap-3">
        <SearchBox value={search} onChange={setSearch} placeholder="Search by name, email or phone" className="min-w-64 flex-1 sm:max-w-md" />
        <Select aria-label="Sort customers" value={sort} onChange={(e) => setSort(e.target.value)} className="min-w-44">
          <option value="recent">Newest first</option><option value="spent">Biggest spenders</option><option value="orders">Most orders</option><option value="name">Name A to Z</option>
        </Select>
      </div>

      <Card padded={false}>
        {list.isError ? <ErrorState error={list.error} onRetry={list.refetch} /> : list.isPending ? (
          <div className="space-y-3 p-5">{Array.from({ length: 6 }, (_, i) => <Skeleton key={i} className="h-12" />)}</div>
        ) : rows.length === 0 ? (
          <EmptyState icon={Users} title="No customers found" description="Try a different group or search." />
        ) : (
          <div className="px-2 pb-2">
            <div className="hidden md:block">
              <Table
                caption="Customers"
                rows={rows}
                onRowClick={(c) => setOpenId(c._id)}
                columns={[
                  { key: 'name', header: 'Customer', render: (c) => <span className="flex items-center gap-3"><Avatar name={c.name} size="sm" /><span><span className="block font-semibold text-forest">{c.name}</span><span className="text-xs text-ink-muted">{c.email}</span></span></span> },
                  { key: 'orders', header: 'Orders', align: 'right', render: (c) => c.stats?.orderCount || 0 },
                  { key: 'spent', header: 'Spent', align: 'right', render: (c) => <strong className="text-forest">{money(c.stats?.totalSpent)}</strong> },
                  { key: 'last', header: 'Last order', render: (c) => <span className="text-ink-muted">{c.stats?.lastOrderAt ? dateLong(c.stats.lastOrderAt) : '—'}</span> },
                  { key: 'joined', header: 'Joined', render: (c) => <span className="text-ink-muted">{dateLong(c.createdAt)}</span> },
                  { key: 'flags', header: '', render: (c) => <span className="flex gap-1.5">{c.status === 'blocked' && <Badge tone="danger">Blocked</Badge>}{!c.marketingOptIn && <Badge>No marketing</Badge>}</span> },
                ]}
              />
            </div>
            <ul aria-label="Customers" className="divide-y divide-line/70 md:hidden">
              {rows.map((c) => {
                const orderCount = c.stats?.orderCount || 0;
                return (
                  <li key={c._id}>
                    <button
                      type="button"
                      onClick={() => setOpenId(c._id)}
                      className="block w-full rounded-xl px-2.5 py-3.5 text-left transition-colors hover:bg-cream focus-visible:bg-cream focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-forest/30"
                    >
                      <div className="flex items-start gap-3">
                        <Avatar name={c.name} size="sm" className="mt-0.5" />
                        <div className="min-w-0 flex-1">
                          <p className="truncate font-semibold text-forest">{c.name}</p>
                          <p className="text-xs text-ink-muted [overflow-wrap:anywhere]">{c.email}</p>
                        </div>
                        <div className="shrink-0 text-right">
                          <p className="text-sm font-bold text-forest tabular">{money(c.stats?.totalSpent)}</p>
                          <p className="text-xs text-ink-muted tabular">
                            {orderCount} {orderCount === 1 ? 'order' : 'orders'}
                          </p>
                        </div>
                      </div>
                      <dl className="mt-2.5 grid grid-cols-2 gap-x-3 gap-y-1 text-xs">
                        <div className="min-w-0">
                          <dt className="text-ink-muted">Last order</dt>
                          <dd className="text-forest tabular">{c.stats?.lastOrderAt ? dateLong(c.stats.lastOrderAt) : '—'}</dd>
                        </div>
                        <div className="min-w-0 text-right">
                          <dt className="text-ink-muted">Joined</dt>
                          <dd className="text-forest tabular">{dateLong(c.createdAt)}</dd>
                        </div>
                      </dl>
                      {(c.status === 'blocked' || !c.marketingOptIn) && (
                        <div className="mt-2 flex flex-wrap gap-1.5">
                          {c.status === 'blocked' && <Badge tone="danger">Blocked</Badge>}
                          {!c.marketingOptIn && <Badge>No marketing</Badge>}
                        </div>
                      )}
                    </button>
                  </li>
                );
              })}
            </ul>
            <div className="px-3 pb-3"><Pagination meta={list.data?.meta} onPage={setPage} /></div>
          </div>
        )}
      </Card>

      <CustomerDrawer id={openId} onClose={() => setOpenId(null)} canBlock={OWNER_ROLES.includes(user.role)} />
    </div>
  );
}

function CustomerDrawer({ id, onClose, canBlock }) {
  const queryClient = useQueryClient();
  const confirm = useConfirm();
  const base = '/admin';
  const detail = useQuery({ queryKey: ['customer', id], queryFn: async () => (await get(`/staff/customers/${id}`)).data, enabled: Boolean(id) });

  const setStatus = useMutation({
    mutationFn: (status) => put(`/staff/customers/${id}/status`, { status }),
    onSuccess: ({ message }) => { toast.success(message); queryClient.invalidateQueries({ queryKey: ['customers'] }); queryClient.invalidateQueries({ queryKey: ['customer', id] }); },
    onError: (e) => toast.error(getErrorMessage(e)),
  });

  const block = async (u) => {
    const blocking = u.status !== 'blocked';
    if (!blocking || (await confirm({ title: `Block ${u.name}?`, description: 'They are signed out everywhere and cannot sign in or order until you unblock them.', confirmLabel: 'Block customer', tone: 'danger' }))) {
      setStatus.mutate(blocking ? 'blocked' : 'active');
    }
  };

  const u = detail.data?.user;
  return (
    <Drawer open={Boolean(id)} onClose={onClose} title={u?.name || 'Customer'} width="max-w-xl">
      {detail.isPending && <Spinner />}
      {detail.isError && <ErrorState error={detail.error} onRetry={detail.refetch} />}
      {u && (
        <div className="space-y-6 p-5">
          <div className="flex items-center gap-4">
            <Avatar name={u.name} size="lg" />
            <div className="min-w-0">
              <p className="truncate font-serif text-xl font-bold text-forest">{u.name}</p>
              <a href={`mailto:${u.email}`} className="flex items-center gap-1.5 text-sm text-ink-muted hover:text-caramel"><Mail className="h-4 w-4" aria-hidden />{u.email}</a>
              {u.phone && <p className="text-sm text-ink-muted">{u.phone}</p>}
            </div>
            {u.status === 'blocked' && <Badge tone="danger" className="ml-auto">Blocked</Badge>}
          </div>
          <dl className="grid grid-cols-3 gap-3 text-center">
            {[['Orders', u.stats?.orderCount || 0], ['Spent', money(u.stats?.totalSpent)], ['Average order', money(u.stats?.orderCount ? u.stats.totalSpent / u.stats.orderCount : 0)]].map(([l, v]) => (
              <div key={l} className="rounded-xl bg-cream px-2 py-3"><dt className="text-xs text-ink-muted">{l}</dt><dd className="mt-1 font-serif text-lg font-bold tabular text-forest">{v}</dd></div>
            ))}
          </dl>
          <p className="text-sm text-ink-muted">Joined {dateLong(u.createdAt)} · Marketing emails: <strong className="text-forest">{u.marketingOptIn ? 'yes' : 'no'}</strong></p>

          {u.addresses?.length > 0 && (
            <section><h3 className="mb-2 font-serif text-lg font-bold text-forest">Addresses</h3>
              <ul className="space-y-2 text-sm text-ink-muted">{u.addresses.map((a) => <li key={a._id} className="rounded-xl border border-line p-3">{a.line1}, {a.city}</li>)}</ul>
            </section>
          )}

          <section>
            <h3 className="mb-2 font-serif text-lg font-bold text-forest">Recent orders</h3>
            {detail.data.orders.length === 0 ? <p className="text-sm text-ink-muted">No orders yet.</p> : (
              <ul className="divide-y divide-line rounded-2xl border border-line">
                {detail.data.orders.map((o) => (
                  <li key={o._id}><Link to={`${base}/orders?open=${o._id}`} className="flex items-center gap-3 px-4 py-3 hover:bg-cream">
                    <span className="flex-1"><span className="block font-semibold text-forest">{o.orderNumber}</span><span className="text-xs text-ink-muted">{dateLong(o.createdAt)}</span></span>
                    <OrderStatusBadge status={o.status} /><span className="font-semibold tabular text-forest">{money(o.total)}</span>
                  </Link></li>
                ))}
              </ul>
            )}
          </section>

          {canBlock && <Button variant={u.status === 'blocked' ? 'outline' : 'danger'} onClick={() => block(u)} loading={setStatus.isPending}>{u.status === 'blocked' ? 'Unblock customer' : 'Block customer'}</Button>}
        </div>
      )}
    </Drawer>
  );
}
