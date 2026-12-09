import { useEffect, useState } from 'react';
import { useSearchParams, Link } from 'react-router-dom';
import { useSelector } from 'react-redux';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { motion } from 'framer-motion';
import { AlertTriangle, Boxes, History, PackageCheck, Percent, Plus } from 'lucide-react';
import { toast } from 'sonner';
import {
  Badge,
  Button,
  Card,
  EmptyState,
  ErrorState,
  Input,
  Modal,
  Pagination,
  SearchBox,
  Select,
  Skeleton,
  Spinner,
  Table,
  Textarea,
} from '@/components/ui';
import { get, post, getErrorMessage } from '@/lib/api';
import { dateTime, imageUrl, num, titleCase } from '@/lib/format';
import { selectCurrentUser } from '@/features/auth/authSlice';
import { INVENTORY_ROLES } from '@/constants/roles';
import PageHeader from '@/features/dashboard/PageHeader';

export default function InventoryPage() {
  const user = useSelector(selectCurrentUser);
  const queryClient = useQueryClient();
  const canEdit = INVENTORY_ROLES.includes(user.role);
  const [params, setParams] = useSearchParams();
  const lowOnly = params.get('low') === 'true';
  const [search, setSearch] = useState('');
  const [q, setQ] = useState('');
  const [page, setPage] = useState(1);
  const [adjust, setAdjust] = useState(null);
  const [history, setHistory] = useState(null);

  useEffect(() => {
    const t = setTimeout(() => {
      setQ(search);
      setPage(1);
    }, 350);
    return () => clearTimeout(t);
  }, [search]);

  const list = useQuery({
    queryKey: ['inventory', q, lowOnly, page],
    queryFn: () =>
      get('/staff/inventory', {
        q: q || undefined,
        lowOnly: lowOnly || undefined,
        page,
        limit: 20,
      }),
    placeholderData: (p) => p,
  });

  const healthQuery = useQuery({
    queryKey: ['admin-dashboard', 'inventory-summary'],
    queryFn: async () => (await get('/staff/analytics/admin', { params: { range: '30d' } })).data?.inventory,
    staleTime: 30 * 1000,
  });

  const quickRestock = useMutation({
    mutationFn: ({ productId, variantId, delta }) =>
      post(`/staff/products/${productId}/stock`, {
        variantId,
        delta,
        reason: 'restock',
        note: `Quick admin restock (+${delta})`,
      }),
    onSuccess: (_res, vars) => {
      toast.success(`Added +${vars.delta} units to stock`);
      queryClient.invalidateQueries({ queryKey: ['inventory'] });
      queryClient.invalidateQueries({ queryKey: ['admin-dashboard'] });
    },
    onError: (e) => toast.error(getErrorMessage(e)),
  });

  const rows = list.data?.data || [];
  const health = healthQuery.data;

  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.22 }}
      className="space-y-5"
    >
      <PageHeader
        title="Stock & Inventory"
        description={
          canEdit
            ? 'Manage warehouse quantities across every size and colour. Use quick restock buttons or log detailed adjustments.'
            : 'Check current stock across variants.'
        }
        actions={
          <div className="flex flex-wrap gap-2">
            <Link
              to="/admin/offers"
              className="inline-flex items-center gap-1.5 rounded-full border border-line bg-white px-4 py-2 text-xs font-semibold text-forest hover:border-forest transition-colors"
            >
              <Percent className="h-3.5 w-3.5 text-caramel" />
              Manage Product Offers
            </Link>
            <Link
              to="/admin/products"
              className="inline-flex items-center gap-1.5 rounded-full bg-forest px-4 py-2 text-xs font-semibold text-white hover:bg-forest-light transition-colors"
            >
              <Boxes className="h-3.5 w-3.5 text-gold" />
              All Products
            </Link>
          </div>
        }
      />

      {/* Warehouse KPI Strip */}
      {health && (
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="rounded-2xl bg-white border border-line p-4 shadow-2xs">
            <div className="flex items-center justify-between text-xs text-ink-muted">
              <span>Active Products</span>
              <Boxes className="h-4 w-4 text-forest" />
            </div>
            <p className="mt-2 font-serif text-2xl font-bold text-forest tabular">{num(health.products)}</p>
          </div>
          <div className="rounded-2xl bg-white border border-line p-4 shadow-2xs">
            <div className="flex items-center justify-between text-xs text-ink-muted">
              <span>Total Warehouse Units</span>
              <PackageCheck className="h-4 w-4 text-emerald-700" />
            </div>
            <p className="mt-2 font-serif text-2xl font-bold text-forest tabular">{num(health.units)}</p>
          </div>
          <div className="rounded-2xl bg-white border border-line p-4 shadow-2xs">
            <div className="flex items-center justify-between text-xs text-ink-muted">
              <span>Low Stock Alerts</span>
              <AlertTriangle className="h-4 w-4 text-amber-600" />
            </div>
            <p className="mt-2 font-serif text-2xl font-bold text-amber-700 tabular">{num(health.lowStock)}</p>
          </div>
          <div className="rounded-2xl bg-white border border-line p-4 shadow-2xs">
            <div className="flex items-center justify-between text-xs text-ink-muted">
              <span>Sold Out Items</span>
              <AlertTriangle className="h-4 w-4 text-rose-600" />
            </div>
            <p className="mt-2 font-serif text-2xl font-bold text-rose-700 tabular">{num(health.outOfStock)}</p>
          </div>
        </div>
      )}

      <div className="flex flex-wrap items-center gap-3">
        <SearchBox
          value={search}
          onChange={setSearch}
          placeholder="Search by product name or SKU"
          className="min-w-64 flex-1 sm:max-w-md"
        />
        <label className="flex h-11 cursor-pointer items-center gap-2.5 rounded-full bg-white px-4 text-sm font-semibold text-forest ring-1 ring-line hover:ring-forest transition-colors">
          <input
            type="checkbox"
            checked={lowOnly}
            onChange={(e) => {
              const n = new URLSearchParams(params);
              e.target.checked ? n.set('low', 'true') : n.delete('low');
              setParams(n, { replace: true });
              setPage(1);
            }}
            className="h-4 w-4 accent-forest cursor-pointer"
          />
          Low or sold out only
        </label>
      </div>

      <Card padded={false}>
        {list.isError ? (
          <ErrorState error={list.error} onRetry={list.refetch} />
        ) : list.isPending ? (
          <div className="space-y-3 p-5">
            {Array.from({ length: 8 }, (_, i) => (
              <Skeleton key={i} className="h-12" />
            ))}
          </div>
        ) : rows.length === 0 ? (
          <EmptyState
            icon={Boxes}
            title={lowOnly ? 'Nothing is running low' : 'No stock found'}
            description={lowOnly ? 'Every size is above its alert level.' : 'Try a different search.'}
          />
        ) : (
          <div className="px-2 pb-2">
            <Table
              caption="Stock by size and colour"
              rowKey="variantId"
              rows={rows}
              columns={[
                {
                  key: 'name',
                  header: 'Product',
                  render: (r) => (
                    <span className="flex items-center gap-3">
                      <img src={imageUrl(r.image)} alt="" className="h-10 w-10 rounded-lg object-cover border border-line" />
                      <span>
                        <span className="block font-semibold text-forest">{r.name}</span>
                        <span className="text-[11px] font-mono text-ink-muted">{r.sku}</span>
                      </span>
                    </span>
                  ),
                },
                {
                  key: 'variant',
                  header: 'Size / colour',
                  render: (r) => (
                    <span className="text-forest font-medium">
                      {r.size} · {r.color}
                    </span>
                  ),
                },
                {
                  key: 'stock',
                  header: 'In stock',
                  align: 'right',
                  render: (r) => (
                    <strong
                      className={`tabular text-sm ${
                        r.stock === 0 ? 'text-danger' : r.isLow ? 'text-warning' : 'text-forest'
                      }`}
                    >
                      {r.stock}
                    </strong>
                  ),
                },
                {
                  key: 'state',
                  header: 'Status',
                  render: (r) =>
                    r.stock === 0 ? (
                      <Badge tone="danger">Sold out</Badge>
                    ) : r.isLow ? (
                      <Badge tone="warning">Low</Badge>
                    ) : (
                      <Badge tone="success">OK</Badge>
                    ),
                },
                {
                  key: 'actions',
                  header: '',
                  align: 'right',
                  render: (r) => (
                    <span className="flex items-center justify-end gap-1.5">
                      {canEdit && (
                        <Button
                          size="sm"
                          variant="ghost"
                          disabled={quickRestock.isPending}
                          onClick={() =>
                            quickRestock.mutate({ productId: r.productId, variantId: r.variantId, delta: 5 })
                          }
                          title="Quick add 5 units"
                        >
                          <Plus className="h-3.5 w-3.5" aria-hidden />5
                        </Button>
                      )}
                      {canEdit && (
                        <Button
                          size="sm"
                          variant="ghost"
                          disabled={quickRestock.isPending}
                          onClick={() =>
                            quickRestock.mutate({ productId: r.productId, variantId: r.variantId, delta: 10 })
                          }
                          title="Quick add 10 units"
                        >
                          <Plus className="h-3.5 w-3.5" aria-hidden />10
                        </Button>
                      )}
                      <Button
                        size="sm"
                        variant="ghost"
                        onClick={() => setHistory(r)}
                        aria-label={`History for ${r.name}`}
                        title="Stock movement history"
                      >
                        <History className="h-4 w-4" aria-hidden />
                      </Button>
                      {canEdit && (
                        <Button size="sm" variant="outline" onClick={() => setAdjust(r)}>
                          Adjust
                        </Button>
                      )}
                    </span>
                  ),
                },
              ]}
            />
            <div className="px-3 pb-3">
              <Pagination meta={list.data?.meta} onPage={setPage} />
            </div>
          </div>
        )}
      </Card>

      {adjust && <AdjustModal row={adjust} onClose={() => setAdjust(null)} />}
      {history && <HistoryModal row={history} onClose={() => setHistory(null)} />}
    </motion.div>
  );
}

function AdjustModal({ row, onClose }) {
  const queryClient = useQueryClient();
  const [mode, setMode] = useState('add');
  const [amount, setAmount] = useState('');
  const [note, setNote] = useState('');
  const [error, setError] = useState('');

  const save = useMutation({
    mutationFn: (body) =>
      post(`/staff/products/${row.productId}/stock`, {
        variantId: row.variantId,
        note: note || undefined,
        ...body,
      }),
    onSuccess: () => {
      toast.success('Stock updated');
      queryClient.invalidateQueries({ queryKey: ['inventory'] });
      queryClient.invalidateQueries({ queryKey: ['admin-dashboard'] });
      onClose();
    },
    onError: (e) => toast.error(getErrorMessage(e)),
  });

  const n = Number(amount);
  const after = mode === 'set' ? n : mode === 'add' ? row.stock + n : row.stock - n;

  const submit = () => {
    if (amount === '' || Number.isNaN(n) || n < 0 || !Number.isInteger(n)) {
      return setError('Enter a whole number, zero or more');
    }
    if (after < 0) return setError(`Only ${row.stock} in stock, so you cannot remove ${n}`);
    return save.mutate(
      mode === 'set'
        ? { set: n, reason: 'adjustment' }
        : { delta: mode === 'add' ? n : -n, reason: mode === 'add' ? 'restock' : 'adjustment' },
    );
  };

  return (
    <Modal
      open
      onClose={onClose}
      title="Adjust stock"
      description={`${row.name} · ${row.size} · ${row.color}`}
      size="sm"
      footer={
        <>
          <Button variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button onClick={submit} loading={save.isPending}>
            Save
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        <p className="rounded-xl bg-cream p-3 text-sm text-forest">
          Now: <strong className="tabular">{row.stock}</strong>
          {amount !== '' && !Number.isNaN(n) && (
            <>
              {' '}
              → after: <strong className="tabular">{after}</strong>
            </>
          )}
        </p>
        <Select
          label="What happened?"
          value={mode}
          onChange={(e) => {
            setMode(e.target.value);
            setError('');
          }}
        >
          <option value="add">New stock arrived (add)</option>
          <option value="remove">Damaged or lost (remove)</option>
          <option value="set">Stock take (set exact count)</option>
        </Select>
        <Input
          label={mode === 'set' ? 'Counted quantity' : 'Quantity'}
          type="number"
          min="0"
          inputMode="numeric"
          value={amount}
          onChange={(e) => {
            setAmount(e.target.value);
            setError('');
          }}
          error={error}
          required
        />
        <Textarea
          label="Note (optional)"
          rows={2}
          value={note}
          onChange={(e) => setNote(e.target.value)}
          maxLength={200}
        />
      </div>
    </Modal>
  );
}

function HistoryModal({ row, onClose }) {
  const hist = useQuery({
    queryKey: ['stock-history', row.productId],
    queryFn: async () => (await get(`/staff/products/${row.productId}/stock-history`)).data,
  });
  const mine = (hist.data || []).filter((h) => h.variantId === row.variantId);
  return (
    <Modal
      open
      onClose={onClose}
      title="Stock history"
      description={`${row.name} · ${row.size} · ${row.color}`}
      size="md"
    >
      {hist.isPending ? (
        <Spinner />
      ) : mine.length === 0 ? (
        <p className="py-6 text-center text-sm text-ink-muted">No movements recorded for this size.</p>
      ) : (
        <ul className="divide-y divide-line">
          {mine.map((h) => (
            <li key={h._id} className="flex items-center gap-3 py-3 text-sm">
              <span className={`w-12 text-right font-bold tabular ${h.delta > 0 ? 'text-success' : 'text-danger'}`}>
                {h.delta > 0 ? '+' : ''}
                {h.delta}
              </span>
              <span className="min-w-0 flex-1">
                <span className="block font-semibold text-forest">{titleCase(h.reason)}</span>
                <span className="text-xs text-ink-muted">
                  {dateTime(h.createdAt)}
                  {h.by?.name ? ` · ${h.by.name}` : ''}
                  {h.note ? ` · ${h.note}` : ''}
                </span>
              </span>
              <span className="tabular text-ink-muted">→ {h.stockAfter}</span>
            </li>
          ))}
        </ul>
      )}
    </Modal>
  );
}
