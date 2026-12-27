import { Sparkle } from 'lucide-react';
import { useFacets } from '@/features/shop/hooks';

// Only display brands represented by active merchandise.
export default function BrandLogosBar() {
  const { data } = useFacets({});
  const names = data?.brands?.map((b) => b.name).filter(Boolean).slice(0, 16) || [];
  if (!names.length) return null;
  const marquee = names.length > 3;
  return (
    <section aria-label="Brands in the collection" className="glome-marquee-wrapper overflow-hidden border-y border-line bg-cream py-6 text-forest">
      <div className={marquee ? 'glome-marquee-track items-center' : 'flex flex-wrap items-center justify-center gap-4'}>
        {(marquee ? [...names, ...names, ...names, ...names] : names).map((brand, index) => (
          <div key={index} aria-hidden={index >= names.length} className="flex items-center gap-7 px-4 font-serif text-2xl font-bold tracking-wide sm:text-3xl">
            {brand}
            {marquee && <Sparkle className="size-3 text-caramel" />}
          </div>
        ))}
      </div>
    </section>
  );
}
