import { Link } from 'react-router-dom';
import { ChevronRight } from 'lucide-react';

// A compact department header keeps filters and the first product visible on phones.
export default function ShopBanner({ activeCategoryName, totalCount }) {
  return (
    <section className="bg-cream text-forest">
      <div className="mx-auto max-w-7xl px-4 py-6 sm:px-6 sm:py-9 lg:px-8">
        <nav aria-label="Breadcrumb" className="mb-3 flex items-center gap-2 text-xs">
          <Link to="/">Home</Link><ChevronRight size={14} /><Link to="/shop">Shop</Link>
          {/* Keep the sale shortcut out of the filter toolbar on small screens. */}
          <Link to="/sale" className="ml-auto font-semibold underline underline-offset-4">Shop sale</Link>
        </nav>
        <div className="flex flex-wrap items-baseline justify-between gap-3">
          <h1 className="font-serif text-4xl font-bold tracking-tight sm:text-5xl">{activeCategoryName || 'Shop'}</h1>
          <p className="text-sm text-ink-muted">{totalCount} {totalCount === 1 ? 'product' : 'products'}</p>
        </div>
      </div>
    </section>
  );
}
