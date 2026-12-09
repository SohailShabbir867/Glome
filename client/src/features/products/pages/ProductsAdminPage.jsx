import { useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Archive, ArchiveRestore, Package, Pencil, Plus } from 'lucide-react';
import { toast } from 'sonner';
import { Badge, Button, Card, EmptyState, ErrorState, Pagination, SearchBox, Skeleton, Table, Tabs, useConfirm } from '@/components/ui';
import { get, post, getErrorMessage } from '@/lib/api';
import { imageUrl, money } from '@/lib/format';
import PageHeader from '@/features/dashboard/PageHeader';
import ProductEditor from '../components/ProductEditor';

const TABS = [{ value: '', label: 'All' }, { value: 'active', label: 'Active' }, { value: 'archived', label: 'Archived' }];

export default function ProductsAdminPage() {
  const queryClient = useQueryClient();
  const confirm = useConfirm();
  const [status, setStatus] = useState('active');
  const [lowStock, setLowStock] = useState(false);
  const [search, setSearch] = useState('');
  const [q, setQ] = useState('');
  const [page, setPage] = useState(1);
  const [editing, setEditing] = useState(null); // null closed, 'new', or a product id

  useEffect(() => { const t = setTimeout(() => { setQ(search); setPage(1); }, 350); return () => clearTimeout(t); }, [search]);

  const list = useQuery({ queryKey: ['admin-products', status, lowStock, q, page], queryFn: () => get('/staff/products', { status: status || undefined, lowStock: lowStock || undefined, q: q || undefined, page, limit: 12 }), placeholderData: (p) => p });
  const rows = list.data?.data || [];

  const toggle = useMutation({
    mutationFn: ({ id, archive }) => post(`/staff/products/${id}/${archive ? 'archive' : 'restore'}`),
    onSuccess: ({ message }) => { toast.success(message); queryClient.invalidateQueries({ queryKey: ['admin-products'] }); queryClient.invalidateQueries({ queryKey: ['products'] }); },
    onError: (e) => toast.error(getErrorMessage(e)),
  });

  const archive = async (p) => {
    if (await confirm({ title: `Archive ${p.name}?`, description: 'It disappears from the shop but keeps its order history. You can restore it any time.', confirmLabel: 'Archive' })) toggle.mutate({ id: p._id, archive: true });
  };

  return (
    <div className="space-y-5">
      <PageHeader title="Products" description="What you sell. Archive instead of deleting, so past orders keep their details." actions={<Button onClick={() => setEditing('new')}><Plus className="h-4 w-4" aria-hidden /> Add product</Button>} />
      <Tabs tabs={TABS} value={status} onChange={(v) => { setStatus(v); setPage(1); }} label="Product status" />
      <div className="flex flex-wrap items-center gap-3">
        <SearchBox value={search} onChange={setSearch} placeholder="Search by name or SKU" className="min-w-64 flex-1 sm:max-w-md" />
        <label className="flex h-11 cursor-pointer items-center gap-2.5 rounded-full bg-white px-4 text-sm font-semibold text-forest ring-1 ring-line">
          <input type="checkbox" checked={lowStock} onChange={(e) => { setLowStock(e.target.checked); setPage(1); }} className="h-4 w-4 accent-forest" /> Low stock only
        </label>
      </div>

      <Card padded={false}>
        {list.isError ? <ErrorState error={list.error} onRetry={list.refetch} /> : list.isPending ? (
          <div className="space-y-3 p-5">{Array.from({ length: 6 }, (_, i) => <Skeleton key={i} className="h-14" />)}</div>
        ) : rows.length === 0 ? (
          <EmptyState icon={Package} title="No products found" description="Add your first product, or change the filters." action={<Button onClick={() => setEditing('new')}>Add product</Button>} />
        ) : (
          <div className="px-2 pb-2">
            <Table
              caption="Products"
              rows={rows}
              onRowClick={(p) => setEditing(p._id)}
              columns={[
                { key: 'name', header: 'Product', render: (p) => <span className="flex items-center gap-3"><img src={imageUrl(p.images?.[0]?.url)} alt="" className="h-12 w-12 rounded-lg object-cover" /><span><span className="block font-semibold text-forest">{p.name}</span><span className="text-xs text-ink-muted">{p.brand}</span></span></span> },
                { key: 'category', header: 'Category', render: (p) => <span className="text-ink-muted">{p.category?.name}</span> },
                { key: 'price', header: 'Price', align: 'right', render: (p) => <span><strong className="text-forest">{money(p.finalPrice)}</strong>{p.discountPercent > 0 && <span className="block text-xs text-ink-light line-through">{money(p.price)}</span>}</span> },
                { key: 'stock', header: 'Stock', align: 'right', render: (p) => <strong className={p.totalStock === 0 ? 'text-danger' : p.totalStock <= p.lowStockThreshold ? 'text-warning' : 'text-forest'}>{p.totalStock}</strong> },
                { key: 'sold', header: 'Sold', align: 'right', render: (p) => p.soldCount },
                {
                  key: 'state',
                  header: 'Status',
                  render: (p) => (
                    <span className="flex flex-wrap items-center gap-1">
                      {p.isActive ? <Badge tone="success">Active</Badge> : <Badge>Archived</Badge>}
                      {p.isTrending && <Badge tone="warning">Trending</Badge>}
                      {p.isFeatured && <Badge tone="info">Featured</Badge>}
                    </span>
                  ),
                },
                { key: 'actions', header: '', align: 'right', render: (p) => (
                  <span className="flex justify-end gap-1" onClick={(e) => e.stopPropagation()}>
                    <Button size="sm" variant="ghost" onClick={() => setEditing(p._id)} aria-label={`Edit ${p.name}`}><Pencil className="h-4 w-4" aria-hidden /></Button>
                    {p.isActive
                      ? <Button size="sm" variant="ghost" onClick={() => archive(p)} aria-label={`Archive ${p.name}`}><Archive className="h-4 w-4" aria-hidden /></Button>
                      : <Button size="sm" variant="ghost" onClick={() => toggle.mutate({ id: p._id, archive: false })} aria-label={`Restore ${p.name}`}><ArchiveRestore className="h-4 w-4" aria-hidden /></Button>}
                  </span>
                ) },
              ]}
            />
            <div className="px-3 pb-3"><Pagination meta={list.data?.meta} onPage={setPage} /></div>
          </div>
        )}
      </Card>

      {editing && <ProductEditor productId={editing === 'new' ? null : editing} onClose={() => setEditing(null)} />}
    </div>
  );
}
