import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Heart } from 'lucide-react';
import { Button, Card, EmptyState, ErrorState, Skeleton } from '@/components/ui';
import { get } from '@/lib/api';
import ProductCard from '@/features/shop/components/ProductCard';
import { useSelector } from 'react-redux';
import { selectCurrentUser } from '@/features/auth/authSlice';
import { storeProduct } from '@/features/shop/utils/storeProduct';
import QuickViewModal from '@/features/shop/components/QuickViewModal';

export default function WishlistPage() {
  const [quickAdd, setQuickAdd] = useState(null);
  const user = useSelector(selectCurrentUser);
  const list = useQuery({ queryKey: ['wishlist', 'items', user?._id || user?.id], queryFn: async () => (await get('/account/wishlist')).data });

  if (list.isError) return <ErrorState error={list.error} onRetry={list.refetch} />;

  // Match the public wishlist and avoid applying the same discount again at bag time.
  const items = (list.data || []).map(storeProduct);

  return (
    <section aria-labelledby="wl-h">
      <h2 id="wl-h" className="mb-4 font-serif text-2xl font-bold text-forest">Wishlist</h2>
      {list.isPending ? (
        <div className="grid grid-cols-2 gap-4 lg:grid-cols-3">{[1, 2, 3].map((n) => <Skeleton key={n} className="h-72" />)}</div>
      ) : items.length === 0 ? (
        <Card><EmptyState icon={Heart} title="Nothing saved yet" description="Tap the heart on any product to keep it here for later." action={<Button to="/shop">Browse the shop</Button>} /></Card>
      ) : (
        <div className="grid grid-cols-2 gap-3 sm:gap-5 lg:grid-cols-3">
          {items.map((p) => <ProductCard key={p._id} product={p} onQuickView={setQuickAdd} />)}
        </div>
      )}
      {quickAdd && <QuickViewModal product={quickAdd} onClose={() => setQuickAdd(null)} />}
    </section>
  );
}
