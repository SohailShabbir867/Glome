import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Star, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import { Badge, Button, Card, EmptyState, ErrorState, Pagination, Skeleton, Stars, useConfirm } from '@/components/ui';
import { del, get, getErrorMessage } from '@/lib/api';
import { dateLong } from '@/lib/format';
import PageHeader from '@/features/dashboard/PageHeader';

export default function ReviewsAdminPage() {
  const [page, setPage] = useState(1);
  const queryClient = useQueryClient();
  const confirm = useConfirm();
  const list = useQuery({ queryKey: ['admin-reviews', page], queryFn: () => get('/staff/reviews', { page, limit: 10 }), placeholderData: (p) => p });
  const rows = list.data?.data || [];

  const remove = useMutation({
    mutationFn: (id) => del(`/staff/reviews/${id}`),
    onSuccess: () => { toast.success('Review removed'); queryClient.invalidateQueries({ queryKey: ['admin-reviews'] }); queryClient.invalidateQueries({ queryKey: ['reviews'] }); },
    onError: (e) => toast.error(getErrorMessage(e)),
  });

  const ask = async (r) => {
    if (await confirm({ title: 'Remove this review?', description: 'Do this for spam or abuse only. The product rating is recalculated.', confirmLabel: 'Remove review', tone: 'danger' })) remove.mutate(r._id);
  };

  return (
    <div className="space-y-5">
      <PageHeader title="Reviews" description="What customers say. Remove only spam, abuse or reviews that break your rules." />
      <Card padded={false}>
        {list.isError ? <ErrorState error={list.error} onRetry={list.refetch} /> : list.isPending ? (
          <div className="space-y-3 p-5">{[1, 2, 3, 4].map((n) => <Skeleton key={n} className="h-20" />)}</div>
        ) : rows.length === 0 ? (
          <EmptyState icon={Star} title="No reviews yet" description="Reviews appear here after customers rate what they bought." />
        ) : (
          <>
            <ul className="divide-y divide-line">
              {rows.map((r) => (
                <li key={r._id} className="flex items-start gap-4 px-5 py-4">
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                      <Stars value={r.rating} />
                      <span className="text-sm font-semibold text-forest">{r.user?.name}</span>
                      {r.verifiedPurchase && <Badge tone="success">Verified</Badge>}
                      <span className="text-xs text-ink-muted">{dateLong(r.createdAt)}</span>
                    </div>
                    {r.title && <p className="mt-1 font-semibold text-forest">{r.title}</p>}
                    <p className="mt-0.5 text-sm text-ink-muted">{r.body}</p>
                    {r.product && <Link to={`/product/${r.product.slug}`} target="_blank" className="mt-1 inline-block text-sm font-semibold text-caramel hover:underline">{r.product.name}</Link>}
                  </div>
                  <Button size="sm" variant="ghost" onClick={() => ask(r)} aria-label="Remove review"><Trash2 className="h-4 w-4" aria-hidden /></Button>
                </li>
              ))}
            </ul>
            <div className="px-5 pb-4"><Pagination meta={list.data?.meta} onPage={setPage} /></div>
          </>
        )}
      </Card>
    </div>
  );
}
