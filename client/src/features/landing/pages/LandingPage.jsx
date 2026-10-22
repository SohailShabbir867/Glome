import { useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, RotateCcw, ShieldCheck, Truck } from 'lucide-react';
import { Button } from '@/components/ui';
import NewsletterForm from '@/components/common/NewsletterForm';
import ProductCard, { ProductCardSkeleton } from '@/features/shop/components/ProductCard';
import QuickAddModal from '@/features/shop/components/QuickAddModal';
import { useCategories, useProducts } from '@/features/shop/hooks';
import { useShippingRules } from '@/features/cart/components/FreeShippingMeter';
import { money } from '@/lib/format';

export default function LandingPage() {
  const [quickAdd, setQuickAdd] = useState(null);
  const newest = useProducts({ sort: 'newest', limit: 8 });
  const popular = useProducts({ sort: 'popular', limit: 4 });
  const sale = useProducts({ onSale: true, sort: 'price_asc', limit: 4 });
  const categories = useCategories();
  const { data: rules } = useShippingRules();

  const featured = popular.data?.data?.[0];
  const second = newest.data?.data?.[0];
  const parents = (categories.data || []).filter((c) => !c.parent);

  return (
    <main id="main">
      {/* Hero */}
      <section className="bg-cream">
        <div className="mx-auto grid max-w-7xl items-center gap-10 px-4 py-12 sm:px-6 lg:grid-cols-[1.05fr_1fr] lg:gap-16 lg:px-8 lg:py-20">
          <div>
            <h1 className="font-serif text-5xl font-bold leading-[1.05] text-forest sm:text-6xl xl:text-7xl">
              Everyday shoes and clothing, priced fairly.
            </h1>
            <p className="mt-6 max-w-lg text-lg leading-relaxed text-ink-muted">
              Sneakers, jackets, dresses and the small things that finish an outfit. Pay when it arrives, and swap the size if it is not right.
            </p>
            <div className="mt-8 flex flex-wrap gap-3">
              <Button to="/shop" size="lg">Shop everything</Button>
              <Button to="/shop?sort=newest" size="lg" variant="outline">See what is new</Button>
            </div>
            <ul className="mt-10 flex flex-wrap gap-x-8 gap-y-3 text-sm text-forest">
              {[[Truck, rules ? `Free delivery over ${money(rules.shipping.freeShippingThreshold, { compact: true })}` : 'Free delivery on bigger orders'], [RotateCcw, '14-day exchanges'], [ShieldCheck, 'Pay on delivery']].map(([Icon, text]) => (
                <li key={text} className="flex items-center gap-2"><Icon className="h-5 w-5 text-caramel" aria-hidden />{text}</li>
              ))}
            </ul>
          </div>

          <div className="relative">
            <img src="/images/hero-fashion-rack.jpg" alt="A rack of clothing in warm light" className="aspect-[4/5] w-full rounded-[2rem] object-cover shadow-pop" fetchPriority="high" />
            {featured && <HeroCard product={featured} label="Best seller" className="-bottom-5 -left-3 sm:-left-8" />}
            {second && <HeroCard product={second} label="Just in" className="-right-2 top-8 sm:-right-6" />}
          </div>
        </div>
      </section>

      {/* Categories */}
      {parents.length > 0 && (
        <section className="mx-auto max-w-7xl px-4 py-16 sm:px-6 lg:px-8" aria-labelledby="cat-h">
          <h2 id="cat-h" className="mb-8 font-serif text-4xl font-bold text-forest">Shop by category</h2>
          <ul className="grid gap-4 sm:grid-cols-3">
            {parents.map((c) => <CategoryTile key={c._id} category={c} />)}
          </ul>
        </section>
      )}

      <ProductRow title="New arrivals" href="/shop?sort=newest" query={newest} onQuickAdd={setQuickAdd} className="bg-white" />
      <ProductRow title="Best sellers" href="/shop?sort=popular" query={popular} onQuickAdd={setQuickAdd} className="bg-cream" />

      {/* Offer band */}
      <section className="bg-forest text-white">
        <div className="mx-auto grid max-w-7xl items-center gap-8 px-4 py-16 sm:px-6 lg:grid-cols-[1.2fr_1fr] lg:px-8">
          <div>
            <h2 className="font-serif text-4xl font-bold sm:text-5xl">Your first order is 10% off</h2>
            <p className="mt-4 max-w-lg text-lg text-white/75">Create an account and use the code WELCOME10 at checkout.</p>
            <Button to="/register" variant="accent" size="lg" className="mt-7">Create an account</Button>
          </div>
          <div className="rounded-3xl bg-white/10 p-6 sm:p-8">
            <h3 className="font-serif text-xl font-bold">Get new arrivals in your inbox</h3>
            <p className="mb-4 mt-1 text-sm text-white/70">One email a week at most. Unsubscribe any time.</p>
            <NewsletterForm source="homepage" />
          </div>
        </div>
      </section>

      <ProductRow title="On sale now" href="/shop?filter=sale" query={sale} onQuickAdd={setQuickAdd} className="bg-white" />

      <QuickAddModal product={quickAdd} onClose={() => setQuickAdd(null)} />
    </main>
  );
}

function HeroCard({ product, label, className }) {
  return (
    <Link to={`/product/${product.slug}`} className={`absolute flex w-56 items-center gap-3 rounded-2xl bg-white p-2.5 pr-4 shadow-pop transition-transform hover:-translate-y-0.5 sm:w-64 ${className}`}>
      <img src={product.images[0].url} alt="" className="h-16 w-16 shrink-0 rounded-xl object-cover" />
      <span className="min-w-0">
        <span className="block text-xs font-semibold text-caramel">{label}</span>
        <span className="block truncate text-sm font-semibold text-forest">{product.name}</span>
        <span className="block text-sm font-bold tabular text-forest">{money(product.finalPrice)}</span>
      </span>
    </Link>
  );
}

// A category tile uses the picture of its best-selling product, so it never shows a stale stock photo.
function CategoryTile({ category }) {
  const top = useProducts({ category: category.slug, sort: 'popular', limit: 1 });
  const image = top.data?.data?.[0]?.images?.[0]?.url;
  return (
    <li>
      <Link to={`/shop?category=${category.slug}`} className="group relative block aspect-[4/3] overflow-hidden rounded-3xl bg-cream-surface sm:aspect-[3/4]">
        {image && <img src={image} alt="" loading="lazy" className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-105" />}
        <span className="absolute inset-0 bg-gradient-to-t from-forest-deep/80 via-transparent to-transparent" />
        <span className="absolute inset-x-0 bottom-0 flex items-end justify-between p-6 text-white">
          <span>
            <span className="block font-serif text-3xl font-bold">{category.name}</span>
            <span className="text-sm text-white/80 tabular">{category.productCount} products</span>
          </span>
          <ArrowRight className="mb-1 h-6 w-6 transition-transform group-hover:translate-x-1" aria-hidden />
        </span>
      </Link>
    </li>
  );
}

function ProductRow({ title, href, query, onQuickAdd, className = '' }) {
  const items = query.data?.data || [];
  if (!query.isPending && items.length === 0) return null;
  return (
    <section className={className} aria-label={title}>
      <div className="mx-auto max-w-7xl px-4 py-16 sm:px-6 lg:px-8">
        <div className="mb-8 flex items-end justify-between gap-4">
          <h2 className="font-serif text-4xl font-bold text-forest">{title}</h2>
          <Link to={href} className="flex items-center gap-1.5 text-sm font-semibold text-caramel hover:underline">View all <ArrowRight className="h-4 w-4" aria-hidden /></Link>
        </div>
        <div className="grid grid-cols-2 gap-3 sm:gap-5 lg:grid-cols-4">
          {query.isPending ? Array.from({ length: 4 }, (_, i) => <ProductCardSkeleton key={i} />) : items.slice(0, 4).map((p) => <ProductCard key={p._id} product={p} onQuickAdd={onQuickAdd} />)}
        </div>
      </div>
    </section>
  );
}
