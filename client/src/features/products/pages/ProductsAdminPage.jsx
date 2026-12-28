import { useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Archive, ArchiveRestore, Package, Pencil, Plus, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import { Badge, Button, Card, EmptyState, ErrorState, Pagination, SearchBox, Skeleton, Table, Tabs, useConfirm } from '@/components/ui';
import { getErrorMessage } from '@/lib/api';
import { imageUrl, money } from '@/lib/format';
import PageHeader from '@/features/dashboard/PageHeader';
import ProductEditor from '../components/ProductEditor';
import DeleteProductModal from '../components/DeleteProductModal';
import {
  PRODUCT_STATUS,
  PRODUCT_STATUS_TABS,
  archiveStaffProduct,
  canDeleteProduct,
  deleteStaffProduct,
  formatDeleteProductError,
  getProductStatusBadge,
  invalidateCatalogQueries,
  listStaffProducts,
  resolveProductStatus,
  restoreStaffProduct,
} from '../catalogApi';

export default function ProductsAdminPage() {
  const queryClient = useQueryClient();
  const confirm = useConfirm();
  const [status, setStatus] = useState('active');
  const [lowStock, setLowStock] = useState(false);
  const [search, setSearch] = useState('');
  const [q, setQ] = useState('');
  const [page, setPage] = useState(1);
  const [editing, setEditing] = useState(null); // null closed, 'new', or a product id
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deleteError, setDeleteError] = useState(null);

  useEffect(() => { const t = setTimeout(() => { setQ(search); setPage(1); }, 350); return () => clearTimeout(t); }, [search]);

  const list = useQuery({
    queryKey: ['admin-products', status, lowStock, q, page],
    queryFn: () => listStaffProducts({ status, lowStock, q, page, limit: 12 }),
    placeholderData: (p) => p,
  });
  const rows = list.data?.data || [];

  const toggle = useMutation({
    mutationFn: ({ id, archive }) => (archive ? archiveStaffProduct(id) : restoreStaffProduct(id)),
    onSuccess: ({ message }) => {
      toast.success(message);
      invalidateCatalogQueries(queryClient);
    },
    onError: (e) => toast.error(getErrorMessage(e)),
  });

  const remove = useMutation({
    mutationFn: (id) => deleteStaffProduct(id),
    onSuccess: (res) => {
      toast.success(res?.message || 'Product deleted');
      invalidateCatalogQueries(queryClient);
      setDeleteTarget(null);
      setDeleteError(null);
    },
    onError: (e) => {
      const formatted = formatDeleteProductError(e);
      setDeleteError(formatted);
      toast.error(formatted.message);
    },
  });

  const archive = async (p) => {
    if (await confirm({ title: `Archive ${p.name}?`, description: 'It disappears from the shop but keeps its order history. You can restore it any time.', confirmLabel: 'Archive' })) toggle.mutate({ id: p._id, archive: true });
  };

  const openDeleteDialog = (p) => {
    remove.reset();
    setDeleteError(null);
    setDeleteTarget(p);
  };

  const closeDeleteDialog = () => {
    if (remove.isPending) return;
    remove.reset();
    setDeleteError(null);
    setDeleteTarget(null);
  };

  return (
    <div className="space-y-5">
      <PageHeader
        title="Products"
        description="What you sell. Save work in progress as Draft, archive live items, or permanently delete unused drafts."
        actions={<Button onClick={() => setEditing('new')}><Plus className="h-4 w-4" aria-hidden /> Add product</Button>}
      />
      <Tabs tabs={PRODUCT_STATUS_TABS} value={status} onChange={(v) => { setStatus(v); setPage(1); }} label="Product status" />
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
                  render: (p) => {
                    const statusBadge = getProductStatusBadge(p);
                    return (
                      <span className="flex flex-wrap items-center gap-1">
                        <Badge tone={statusBadge.tone}>{statusBadge.label}</Badge>
                        {p.isTrending && <Badge tone="warning">Trending</Badge>}
                        {p.isFeatured && <Badge tone="info">Featured</Badge>}
                      </span>
                    );
                  },
                },
                {
                  key: 'actions',
                  header: '',
                  align: 'right',
                  render: (p) => {
                    const productStatus = resolveProductStatus(p);
                    const isDraft = productStatus === PRODUCT_STATUS.DRAFT;
                    const isActive = productStatus === PRODUCT_STATUS.ACTIVE;
                    return (
                      <span className="flex justify-end gap-1" onClick={(e) => e.stopPropagation()}>
                        <Button size="sm" variant="ghost" className="min-h-11" onClick={() => setEditing(p._id)} aria-label={`Edit ${p.name}`}><Pencil className="h-4 w-4" aria-hidden /></Button>
                        {isActive ? (
                          <Button size="sm" variant="ghost" className="min-h-11" onClick={() => archive(p)} aria-label={`Archive ${p.name}`}><Archive className="h-4 w-4" aria-hidden /></Button>
                        ) : (
                          <Button
                            size="sm"
                            variant="ghost"
                            onClick={() => toggle.mutate({ id: p._id, archive: false })}
                            aria-label={`${isDraft ? 'Publish' : 'Restore'} ${p.name}`}
                            title={isDraft ? 'Publish to shop' : 'Restore to active'}
                          >
                            <ArchiveRestore className="h-4 w-4" aria-hidden />
                          </Button>
                        )}
                        {canDeleteProduct(p) && (
                          <Button
                            size="sm"
                            variant="ghost"
                            className="text-danger hover:bg-danger-soft hover:text-danger"
                            onClick={() => openDeleteDialog(p)}
                            aria-label={`Delete ${p.name}`}
                          >
                            <Trash2 className="h-4 w-4" aria-hidden />
                          </Button>
                        )}
                      </span>
                    );
                  },
                },
              ]}
            />
            <div className="px-3 pb-3"><Pagination meta={list.data?.meta} onPage={setPage} /></div>
          </div>
        )}
      </Card>

      {editing && (
        <ProductEditor
          productId={editing === 'new' ? null : editing}
          onClose={() => setEditing(null)}
          onSaved={(savedStatus) => {
            if (savedStatus && status && status !== savedStatus) {
              setStatus(savedStatus);
              setPage(1);
            }
          }}
          onRequestDelete={(p) => {
            setEditing(null);
            openDeleteDialog(p);
          }}
        />
      )}

      <DeleteProductModal
        product={deleteTarget}
        error={deleteError}
        isDeleting={remove.isPending}
        onClose={closeDeleteDialog}
        onConfirm={(p) => remove.mutate(p._id)}
      />
    </div>
  );
}
