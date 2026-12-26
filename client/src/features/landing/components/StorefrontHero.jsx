import { Link } from 'react-router-dom';
import { ArrowRight, ShoppingBag } from 'lucide-react';
import { useQuery } from '@tanstack/react-query';
import { get } from '@/lib/api';
import { imageUrl, money } from '@/lib/format';

// The hero displays only products returned by the live catalogue API.
export default function StorefrontHero() {
  const { data, isLoading, isError } = useQuery({
    queryKey: ['home-hero-products'],
    queryFn: () => get('/products', { params: { limit: 4, sort: 'newest' } }),
  });
  const products = data?.data || [];
  return (
    <section className="overflow-hidden border-b border-[#e8ded0] bg-[#f7f2ea]">
      <div className="mx-auto grid max-w-7xl items-center gap-10 px-4 py-14 sm:px-6 sm:py-20 lg:grid-cols-2 lg:gap-16 lg:px-8">
        <div className="max-w-xl">
          <p className="text-xs font-bold uppercase tracking-[0.22em] text-[#a95923]">The GLOME collection</p>
          <h1 className="mt-4 font-serif text-4xl font-bold leading-[1.08] tracking-tight text-[#14211d] sm:text-5xl lg:text-6xl">Everyday style, <span className="italic font-normal text-[#0b3b2c]">all in one place.</span></h1>
          <p className="mt-5 max-w-lg text-sm leading-7 text-[#52665c] sm:text-base">Discover shoes, clothing and accessories for wherever your day takes you.</p>
          <Link to="/shop" className="mt-7 inline-flex min-h-11 items-center gap-2 rounded-full bg-[#0b3b2c] px-6 py-3 text-sm font-semibold text-white transition-colors hover:bg-[#14513c] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#0b3b2c]">Explore the collection <ArrowRight className="h-4 w-4" /></Link>
        </div>
        <div className="grid grid-cols-2 gap-3 sm:gap-4" aria-label="Latest products">
          {products.map((product) => (
            <Link key={product._id} to={`/product/${product.slug}`} className="group min-w-0 overflow-hidden rounded-2xl border border-[#e7ded1] bg-white shadow-sm transition-shadow hover:shadow-lg">
              <div className="aspect-[4/3] overflow-hidden bg-[#eee8df]"><img src={imageUrl(product.images?.[0]?.url)} alt="" className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-105" /></div>
              <div className="p-3 sm:p-4"><p className="truncate text-sm font-semibold text-[#14211d]">{product.name}</p><p className="mt-1 text-sm text-[#52665c]">{money(product.finalPrice ?? product.price)}</p></div>
            </Link>
          ))}
          {!products.length && <div className="col-span-2 flex min-h-56 flex-col items-center justify-center rounded-2xl border border-[#e7ded1] bg-white/70 p-6 text-center text-[#52665c]"><ShoppingBag className="mb-3 h-8 w-8 text-[#0b3b2c]" /><p>{isLoading ? 'Loading the collection…' : isError ? 'The collection is temporarily unavailable.' : 'New arrivals are coming soon.'}</p></div>}
        </div>
      </div>
    </section>
  );
}
