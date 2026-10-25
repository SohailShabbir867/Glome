import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useSelector } from 'react-redux';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Boxes, History } from 'lucide-react';
import { toast } from 'sonner';
import { Badge, Button, Card, EmptyState, ErrorState, Input, Modal, Pagination, SearchBox, Select, Skeleton, Spinner, Table, Textarea } from '@/components/ui';
import { get, post, getErrorMessage } from '@/lib/api';
import { dateTime, titleCase } from '@/lib/format';
import { selectCurrentUser } from '@/features/auth/authSlice';
import { INVENTORY_ROLES } from '@/constants/roles';
import PageHeader from '@/features/dashboard/PageHeader';

export default function InventoryPage() {
  const user = useSelector(selectCurrentUser);
  const canEdit = INVENTORY_ROLES.includes(user.role);
  const [params, setParams] = useSearchParams();
  const lowOnly = params.get('low') === 'true';
  const [search, setSearch] = useState('');
  const [q, setQ] = useState('');
  const [page, setPage] = useState(1);
  const [adjust, setAdjust] = useState(null);
  const [history, setHistory] = useState(null);

  useEffect(() => { const t = setTimeout(() => { setQ(search); setPage(1); }, 350); return () => clearTimeout(t); }, [search]);

  const list = useQuery({ queryKey: ['inventory', q, lowOnly, page], queryFn: () => get('/staff/inventory', { q: q || undefined, lowOnly: lowOnly || undefined, page, limit: 20 }), placeholderData: (p) => p });
  const rows = list.data?.data || [];

  return (
    <div className="space-y-5">
      <PageHeader title="Inventory" description={canEdit ? 'Every size and colour, with its stock. Adjust counts after a delivery or a stock take. Each change is logged.' : 'Check what is in stock before promising a customer. Only the owner can change counts.'} />
      <div className="flex flex-wrap items-center gap-3">
        <SearchBox value={search} onChange={setSearch} placeholder="Search by product name or SKU" className="min-w-64 flex-1 sm:max-w-md" />
        <label className="flex h-11 cursor-pointer items-center gap-2.5 rounded-full bg-white px-4 text-sm font-semibold text-forest ring-1 ring-line">
          <input type="checkbox" checked={lowOnly} onChange={(e) => { const n = new URLSearchParams(params); e.target.checked ? n.set('low', 'true') : n.delete('low'); setParams(n, { replace: true }); setPage(1); }} className="h-4 w-4 accent-forest" />
          Low or sold out only
        </label>
      </div>

      <Card padded={false}>
        {list.isError ? <ErrorState error={list.error} onRetry={list.refetch} /> : list.isPending ? (
          <div className="space-y-3 p-5">{Array.from({ length: 8 }, (_, i) => <Skeleton key={i} className="h-12" />)}</div>
        ) : rows.length === 0 ? (
          <EmptyState icon={Boxes} title={lowOnly ? 'Nothing is running low' : 'No stock found'} description={lowOnly ? 'Every size is above its alert level.' : 'Try a different search.'} />
        ) : (
          <div className="px-2 pb-2">
            <Table
              caption="Stock by size and colour"
              rowKey="variantId"
              rows={rows}
              columns={[
                { key: 'name', header: 'Product', render: (r) => <span className="flex items-center gap-3"><img src={r.image} alt="" className="h-10 w-10 rounded-lg object-cover" /><span><span className="block font-semibold text-forest">{r.name}</span><span className="text-xs text-ink-muted">{r.sku}</span></span></span> },
                { key: 'variant', header: 'Size / colour', render: (r) => <span className="text-forest">{r.size} · {r.color}</span> },
                { key: 'stock', header: 'In stock', align: 'right', render: (r) => <strong className={r.stock === 0 ? 'text-danger' : r.isLow ? 'text-warning' : 'text-forest'}>{r.stock}</strong> },
                { key: 'state', header: 'Status', render: (r) => (r.stock === 0 ? <Badge tone="danger">Sold out</Badge> : r.isLow ? <Badge tone="warning">Low</Badge> : <Badge tone="success">OK</Badge>) },
                { key: 'actions', header: '', align: 'right', render: (r) => (
                  <span className="flex justify-end gap-2">
                    <Button size="sm" variant="ghost" onClick={() => setHistory(r)} aria-label={`History for ${r.name}`}><History className="h-4 w-4" aria-hidden /></Button>
                    {canEdit && <Button size="sm" variant="outline" onClick={() => setAdjust(r)}>Adjust</Button>}
                  </span>
                ) },
              ]}
            />
            <div className="px-3 pb-3"><Pagination meta={list.data?.meta} onPage={setPage} /></div>
          </div>
        )}
      </Card>

      {adjust && <AdjustModal row={adjust} onClose={() => setAdjust(null)} />}
      {history && <HistoryModal row={history} onClose={() => setHistory(null)} />}
    </div>
  );
}

function AdjustModal({ row, onClose }) {
  const queryClient = useQueryClient();
  const [mode, setMode] = useState('add');
  const [amount, setAmount] = useState('');
  const [note, setNote] = useState('');
  const [error, setError] = useState('');

  const save = useMutation({
    mutationFn: (body) => post(`/staff/products/${row.productId}/stock`, { variantId: row.variantId, note: note || undefined, ...body }),
    onSuccess: () => { toast.success('Stock updated'); queryClient.invalidateQueries({ queryKey: ['inventory'] }); queryClient.invalidateQueries({ queryKey: ['admin-dashboard'] }); onClose(); },
    onError: (e) => toast.error(getErrorMessage(e)),
  });

  const n = Number(amount);
  const after = mode === 'set' ? n : mode === 'add' ? row.stock + n : row.stock - n;

  const submit = () => {
    if (amount === '' || Number.isNaN(n) || n < 0 || !Number.isInteger(n)) return setError('Enter a whole number, zero or more');
    if (after < 0) return setError(`Only ${row.stock} in stock, so you cannot remove ${n}`);
    return save.mutate(mode === 'set' ? { set: n, reason: 'adjustment' } : { delta: mode === 'add' ? n : -n, reason: mode === 'add' ? 'restock' : 'adjustment' });
  };

  return (
    <Modal open onClose={onClose} title="Adjust stock" description={`${row.name} · ${row.size} · ${row.color}`} size="sm" footer={<><Button variant="outline" onClick={onClose}>Cancel</Button><Button onClick={submit} loading={save.isPending}>Save</Button></>}>
      <div className="space-y-4">
        <p className="rounded-xl bg-cream p-3 text-sm text-forest">Now: <strong className="tabular">{row.stock}</strong>{amount !== '' && !Number.isNaN(n) && <> → after: <strong className="tabular">{after}</strong></>}</p>
        <Select label="What happened?" value={mode} onChange={(e) => { setMode(e.target.value); setError(''); }}>
          <option value="add">New stock arrived (add)</option><option value="remove">Damaged or lost (remove)</option><option value="set">Stock take (set exact count)</option>
        </Select>
        <Input label={mode === 'set' ? 'Counted quantity' : 'Quantity'} type="number" min="0" inputMode="numeric" value={amount} onChange={(e) => { setAmount(e.target.value); setError(''); }} error={error} required />
        <Textarea label="Note (optional)" rows={2} value={note} onChange={(e) => setNote(e.target.value)} maxLength={200} />
      </div>
    </Modal>
  );
}

function HistoryModal({ row, onClose }) {
  const hist = useQuery({ queryKey: ['stock-history', row.productId], queryFn: async () => (await get(`/staff/products/${row.productId}/stock-history`)).data });
  const mine = (hist.data || []).filter((h) => h.variantId === row.variantId);
  return (
    <Modal open onClose={onClose} title="Stock history" description={`${row.name} · ${row.size} · ${row.color}`} size="md">
      {hist.isPending ? <Spinner /> : mine.length === 0 ? <p className="py-6 text-center text-sm text-ink-muted">No movements recorded for this size.</p> : (
        <ul className="divide-y divide-line">
          {mine.map((h) => (
            <li key={h._id} className="flex items-center gap-3 py-3 text-sm">
              <span className={`w-12 text-right font-bold tabular ${h.delta > 0 ? 'text-success' : 'text-danger'}`}>{h.delta > 0 ? '+' : ''}{h.delta}</span>
              <span className="min-w-0 flex-1"><span className="block font-semibold text-forest">{titleCase(h.reason)}</span><span className="text-xs text-ink-muted">{dateTime(h.createdAt)}{h.by?.name ? ` · ${h.by.name}` : ''}{h.note ? ` · ${h.note}` : ''}</span></span>
              <span className="tabular text-ink-muted">→ {h.stockAfter}</span>
            </li>
          ))}
        </ul>
      )}
    </Modal>
  );
}
