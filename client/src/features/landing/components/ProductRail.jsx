import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { ArrowLeft, ArrowRight } from 'lucide-react';
import { get } from '@/lib/api';
import ProductCard from '@/features/shop/components/ProductCard';
import QuickViewModal from '@/features/shop/components/QuickViewModal';
import { storeProduct } from '@/features/shop/utils/storeProduct';

// Keep native touch scrolling, keyboard access and the same option picker used by the shop.
export default function ProductRail({ trending = false }) {
  const rail = useRef(null);
  const [edges, setEdges] = useState({ start: true, end: true });
  const [quick, setQuick] = useState(null);
  const params = { limit: 12, sort: 'popular', trending: trending || undefined, inStock: true };
  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ['shopProducts', params],
    queryFn: () => get('/products', { params }),
    staleTime: 60000,
    retry: 1,
  });
  const products = (data?.data || []).map(storeProduct);
  const title = trending ? 'Trending now' : products[0]?.soldCount > 0 ? 'Best sellers' : 'Shop the collection';

  // Only display navigation when the real cards overflow at this breakpoint.
  useEffect(() => {
    const el = rail.current;
    if (!el) return;
    const update = () => setEdges({ start: el.scrollLeft < 2, end: el.scrollLeft + el.clientWidth >= el.scrollWidth - 2 });
    const observer = new ResizeObserver(update);
    observer.observe(el);
    el.addEventListener('scroll', update, { passive: true });
    return () => {
      observer.disconnect();
      el.removeEventListener('scroll', update);
    };
  }, [products.length]);

  const slide = (direction) => {
    const el = rail.current;
    const step = el.children[1].offsetLeft - el.children[0].offsetLeft;
    el.scrollBy({ left: direction * step, behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth' });
  };
  if (isLoading) return <div role="status" aria-label="Loading products" className="mx-auto my-12 h-64 max-w-7xl rounded-xl bg-cream motion-safe:animate-pulse" />;
  if (isError && !trending) return (
    <div className="py-9 text-center text-sm text-forest" role="status">
      Products couldn’t load. <button className="p-2 font-semibold underline" onClick={() => refetch()}>Try again</button>
    </div>
  );
  // Never fill an empty list with unrelated inventory.
  if (!products.length) return null;
  return (
    <section aria-label={title} className="mx-auto max-w-7xl px-4 py-9 sm:px-6 sm:py-14 lg:px-8">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="font-serif text-3xl font-bold tracking-tight text-forest sm:text-4xl">{title}</h2>
        <div className="flex items-center gap-2">
          <Link to="/shop" className="mr-2 text-sm font-semibold text-forest underline underline-offset-4">Shop all</Link>
          {products.length > 1 && !(edges.start && edges.end) && <>
            <button aria-label={'Previous ' + title} disabled={edges.start} onClick={() => slide(-1)}
              className="grid size-10 place-items-center rounded-full border border-forest/40 disabled:opacity-30"><ArrowLeft size={17} /></button>
            <button aria-label={'Next ' + title} disabled={edges.end} onClick={() => slide(1)}
              className="grid size-10 place-items-center rounded-full border border-forest/40 disabled:opacity-30"><ArrowRight size={17} /></button>
          </>}
        </div>
      </div>
      <div ref={rail} className="relative flex snap-x snap-mandatory gap-4 overflow-x-auto py-6 no-scrollbar">
        {products.map((product) => (
          <div key={product.id} className="min-w-0 shrink-0 basis-[66%] snap-start min-[380px]:basis-[calc(50%-0.5rem)] md:basis-[calc(33.333%-0.667rem)] lg:basis-[calc(25%-0.75rem)]">
            <ProductCard product={product} onQuickView={setQuick} />
          </div>
        ))}
      </div>
      {quick && <QuickViewModal product={quick} onClose={() => setQuick(null)} />}
    </section>
  );
}
