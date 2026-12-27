import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { ArrowRight, ArrowUpRight, ShoppingBag } from 'lucide-react';
import { get } from '@/lib/api';
import { imageUrl, money } from '@/lib/format';
import { firstOption, galleryFor, productLink, selectedPrice, storeProduct } from '@/features/shop/utils/storeProduct';

// Feature current stock from the database so the homepage stays useful as inventory changes.
export default function FootwearHighlights() {
  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ['footwearHighlights'],
    queryFn: () => get('/products', { params: { category: 'shoes', inStock: true, sort: 'popular', limit: 3 } }),
    staleTime: 60000,
    retry: 1,
  });
  const products = (data?.data || []).map(storeProduct);

  return (
    <section aria-labelledby="footwear-highlights-title" className="bg-[#062d20] py-14 text-white sm:py-20">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="mb-8 flex flex-col justify-between gap-5 sm:mb-10 sm:flex-row sm:items-end">
          <div className="max-w-xl">
            <p className="mb-3 text-xs font-semibold uppercase tracking-[0.18em] text-[#ffbd83]">The footwear collection</p>
            <h2 id="footwear-highlights-title" className="font-serif text-3xl font-bold leading-tight sm:text-4xl lg:text-5xl">
              Find your next pair
            </h2>
            <p className="mt-3 max-w-md text-sm leading-6 text-[#d3e4da] sm:text-base">
              Explore shoes for everyday plans, workdays and weekends.
            </p>
          </div>
          <Link to="/shoes" className="inline-flex min-h-11 w-fit items-center gap-2 rounded-full border border-white/40 px-5 text-sm font-semibold text-white transition-colors hover:bg-white hover:text-[#062d20] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-white">
            Shop all shoes <ArrowRight size={17} aria-hidden="true" />
          </Link>
        </div>

        {/* Keep loading and failure states in the same area instead of inventing products. */}
        {isLoading ? (
          <div role="status" className="grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-5">
            <span className="sr-only">Loading footwear</span>
            {[1, 2, 3].map((item) => <div key={item} className="aspect-[4/5] rounded-2xl bg-white/10 motion-safe:animate-pulse" />)}
          </div>
        ) : isError ? (
          <p role="status" className="rounded-2xl border border-white/20 p-6 text-sm text-[#e3eee7]">
            Footwear could not be loaded.{' '}
            <button type="button" className="font-semibold text-white underline underline-offset-4" onClick={() => refetch()}>Try again</button>
          </p>
        ) : products.length ? (
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-5">
            {products.map((product) => {
              const option = firstOption(product);
              const photo = galleryFor(product, option?.color?.name, true)[0];
              return (
                <Link key={product.id} to={productLink(product, option)} className="group min-w-0 rounded-2xl bg-[#fffdf8] p-2.5 text-[#14291f] transition-transform motion-safe:hover:-translate-y-1 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-white sm:p-3">
                  <div className="relative aspect-square overflow-hidden rounded-xl bg-[#eeeae3]">
                    {photo ? <img src={imageUrl(photo)} alt="" loading="lazy" className="h-full w-full object-cover transition-transform duration-300 motion-safe:group-hover:scale-105" />
                      : <span className="grid h-full place-items-center text-[#68776e]"><ShoppingBag size={32} aria-hidden="true" /></span>}
                    <span className="absolute right-3 top-3 grid size-9 place-items-center rounded-full bg-white/90 text-[#123b2a]"><ArrowUpRight size={17} aria-hidden="true" /></span>
                  </div>
                  <div className="px-1 pb-1 pt-3 sm:px-2">
                    <h3 className="line-clamp-2 min-h-10 text-sm font-semibold leading-5">{product.name}</h3>
                    <p className="mt-2 text-sm font-bold text-[#174c36]">{money(selectedPrice(product, option))}</p>
                  </div>
                </Link>
              );
            })}
          </div>
        ) : (
          <p className="rounded-2xl border border-white/20 p-6 text-sm text-[#e3eee7]">Footwear is being updated. Browse the shop for more styles.</p>
        )}
      </div>
    </section>
  );
}
