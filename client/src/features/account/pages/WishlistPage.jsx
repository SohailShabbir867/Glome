import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Heart } from 'lucide-react';
import { Button, Card, EmptyState, ErrorState, Skeleton } from '@/components/ui';
import { get } from '@/lib/api';
import ProductCard from '@/features/shop/components/ProductCard';
import QuickAddModal from '@/features/shop/components/QuickAddModal';

export default function WishlistPage() {
  const [quickAdd, setQuickAdd] = useState(null);
  const list = useQuery({ queryKey: ['wishlist', 'items'], queryFn: async () => (await get('/account/wishlist')).data });

  if (list.isError) return <ErrorState error={list.error} onRetry={list.refetch} />;

  // The wishlist endpoint returns slim products; map computed card + modal fields cleanly.
  const items = (list.data || []).map((p) => {
    const rawVariants = Array.isArray(p.variants) ? p.variants : [];
    const derivedSizes = [...new Set(rawVariants.map((v) => v.size).filter(Boolean))];
    const colorMap = new Map();
    rawVariants.forEach((v) => {
      if (v.color?.name && !colorMap.has(v.color.name)) {
        colorMap.set(v.color.name, { name: v.color.name, hex: v.color.hex || '#14211d' });
      }
    });
    const finalPrice = Math.round(p.price * (1 - (p.discountPercent || 0) / 100) * 100) / 100;
    const totalStock = rawVariants.reduce((s, v) => s + (v.stock || 0), 0);
    return {
      ...p,
      id: p._id,
      image: p.images?.[0]?.url || '/images/hero-fashion-rack.jpg',
      price: finalPrice,
      finalPrice,
      originalPrice: p.discountPercent > 0 ? p.price : null,
      discount: p.discountPercent > 0 ? `-${p.discountPercent}%` : null,
      colors: colorMap.size > 0 ? Array.from(colorMap.values()) : [{ name: 'Default', hex: '#14211d' }],
      sizes: derivedSizes.length > 0 ? derivedSizes : ['Standard'],
      totalStock,
      inStock: totalStock > 0 || rawVariants.some((v) => v.inStock || v.stock > 0),
      onSale: p.discountPercent > 0,
    };
  });

  return (
    <section aria-labelledby="wl-h">
      <h2 id="wl-h" className="mb-4 font-serif text-2xl font-bold text-forest">Wishlist</h2>
      {list.isPending ? (
        <div className="grid grid-cols-2 gap-4 lg:grid-cols-3">{[1, 2, 3].map((n) => <Skeleton key={n} className="h-72" />)}</div>
      ) : items.length === 0 ? (
        <Card><EmptyState icon={Heart} title="Nothing saved yet" description="Tap the heart on any product to keep it here for later." action={<Button to="/shop">Browse the shop</Button>} /></Card>
      ) : (
        <div className="grid grid-cols-2 gap-3 sm:gap-5 lg:grid-cols-3">
          {items.map((p) => <ProductCard key={p._id} product={p} onQuickAdd={setQuickAdd} />)}
        </div>
      )}
      <QuickAddModal product={quickAdd} onClose={() => setQuickAdd(null)} />
    </section>
  );
}
