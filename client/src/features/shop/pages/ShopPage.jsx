import { useMemo, useState } from 'react';
import { useLocation, useSearchParams } from 'react-router-dom';
import { SlidersHorizontal, X } from 'lucide-react';
import { Button, Drawer, EmptyState, ErrorState, Pagination, Select } from '@/components/ui';
import ProductCard, { ProductCardSkeleton } from '../components/ProductCard';
import ShopFilters from '../components/ShopFilters';
import QuickAddModal from '../components/QuickAddModal';
import { useCategories, useFacets, useProducts } from '../hooks';

// Old links like /men or /shoes still work: they just preset a filter.
const PRESETS = {
  '/men': { audience: 'men', title: 'Men' },
  '/women': { audience: 'women', title: 'Women' },
  '/shoes': { category: 'shoes', title: 'Shoes' },
  '/accessories': { category: 'accessories', title: 'Accessories' },
  '/explore': { title: 'Explore' },
};

const SORTS = [
  { value: 'popular', label: 'Most popular' },
  { value: 'newest', label: 'Newest' },
  { value: 'price_asc', label: 'Price: low to high' },
  { value: 'price_desc', label: 'Price: high to low' },
  { value: 'rating', label: 'Top rated' },
];

const PAGE_SIZE = 12;
const LIST_KEYS = ['brand', 'size', 'color'];

// URL <-> filters. The URL is the single source of truth, so every filtered view can be
// bookmarked, shared and reached with the back button.
const readFilters = (params) => {
  const f = {};
  for (const [k, v] of params.entries()) {
    if (LIST_KEYS.includes(k)) f[k] = v.split(',').filter(Boolean);
    else if (['minPrice', 'maxPrice', 'page'].includes(k)) f[k] = Number(v);
    else if (['onSale', 'inStock'].includes(k)) f[k] = v === 'true';
    else f[k] = v;
  }
  // The header search box and old links use ?search= and ?filter=sale.
  if (params.get('search') && !f.q) f.q = params.get('search');
  if (params.get('filter') === 'sale') f.onSale = true;
  delete f.search;
  delete f.filter;
  return f;
};

const writeFilters = (filters) => {
  const params = new URLSearchParams();
  Object.entries(filters).forEach(([k, v]) => {
    if (v === undefined || v === '' || v === false || (Array.isArray(v) && v.length === 0)) return;
    params.set(k, Array.isArray(v) ? v.join(',') : String(v));
  });
  return params;
};

export default function ShopPage() {
  const { pathname } = useLocation();
  const [params, setParams] = useSearchParams();
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [quickAdd, setQuickAdd] = useState(null);

  const preset = PRESETS[pathname] || {};
  const urlFilters = useMemo(() => readFilters(params), [params]);
  // A preset (like /men) is part of the page, so it is always applied and cannot be removed.
  const filters = useMemo(
    () => ({ ...urlFilters, ...(preset.audience && { audience: preset.audience }), ...(preset.category && { category: preset.category }) }),
    [urlFilters, preset.audience, preset.category],
  );

  const change = (patch) => {
    const { page, ...rest } = { ...urlFilters, ...patch };
    // Any filter change goes back to page 1; only an explicit page change keeps the page.
    setParams(writeFilters(patch.page !== undefined ? { ...rest, page: patch.page } : rest), { replace: false });
    void page;
  };
  const reset = () => setParams({});

  const query = { ...filters, limit: PAGE_SIZE, page: filters.page || 1, sort: filters.sort || (filters.q ? undefined : 'popular') };
  const products = useProducts(query);
  const facets = useFacets({ category: filters.category, audience: filters.audience });
  const categories = useCategories();

  const items = products.data?.data || [];
  const meta = products.data?.meta;

  // Chips for everything that is filtering the list right now (except presets).
  const chips = [];
  if (urlFilters.q) chips.push({ key: 'q', label: `"${urlFilters.q}"`, clear: { q: undefined } });
  if (!preset.audience && urlFilters.audience) chips.push({ key: 'audience', label: urlFilters.audience, clear: { audience: undefined } });
  if (!preset.category && urlFilters.category) chips.push({ key: 'category', label: urlFilters.category.replace(/-/g, ' '), clear: { category: undefined } });
  LIST_KEYS.forEach((k) => (urlFilters[k] || []).forEach((v) => chips.push({ key: `${k}-${v}`, label: v, clear: { [k]: urlFilters[k].filter((x) => x !== v) } })));
  if (urlFilters.minPrice != null || urlFilters.maxPrice != null) {
    chips.push({ key: 'price', label: `${urlFilters.minPrice ?? 0} – ${urlFilters.maxPrice ?? 'any'}`, clear: { minPrice: undefined, maxPrice: undefined } });
  }
  if (urlFilters.onSale) chips.push({ key: 'sale', label: 'On sale', clear: { onSale: undefined } });
  if (urlFilters.inStock) chips.push({ key: 'stock', label: 'In stock', clear: { inStock: undefined } });

  const title = urlFilters.q ? `Results for “${urlFilters.q}”` : preset.title || 'All products';

  const filterPanel = (
    <ShopFilters
      filters={filters}
      facets={facets.data}
      categories={categories.data || []}
      onChange={change}
      onReset={reset}
      lockedAudience={Boolean(preset.audience)}
      lockedCategory={Boolean(preset.category)}
    />
  );

  return (
    <main id="main" className="bg-cream">
      <div className="mx-auto max-w-7xl px-4 pb-16 pt-8 sm:px-6 lg:px-8">
        <header className="mb-6 flex flex-wrap items-end justify-between gap-4">
          <div>
            <h1 className="font-serif text-4xl font-bold text-forest">{title}</h1>
            <p className="mt-1 text-sm text-ink-muted" aria-live="polite">
              {products.isPending ? 'Loading products' : `${meta?.total ?? 0} product${meta?.total === 1 ? '' : 's'}`}
            </p>
          </div>
          <div className="flex items-center gap-3">
            <Button variant="outline" className="lg:hidden" onClick={() => setFiltersOpen(true)}>
              <SlidersHorizontal className="h-4 w-4" aria-hidden />
              Filters{chips.length ? ` (${chips.length})` : ''}
            </Button>
            <Select
              aria-label="Sort products"
              value={filters.sort || (filters.q ? '' : 'popular')}
              onChange={(e) => change({ sort: e.target.value || undefined })}
              className="min-w-48"
            >
              {filters.q && <option value="">Best match</option>}
              {SORTS.map((s) => (
                <option key={s.value} value={s.value}>
                  {s.label}
                </option>
              ))}
            </Select>
          </div>
        </header>

        {chips.length > 0 && (
          <ul className="mb-5 flex flex-wrap items-center gap-2" aria-label="Active filters">
            {chips.map((c) => (
              <li key={c.key}>
                <button
                  type="button"
                  onClick={() => change(c.clear)}
                  className="flex h-9 items-center gap-1.5 rounded-full bg-forest/[0.07] pl-3.5 pr-2.5 text-sm font-semibold capitalize text-forest hover:bg-forest/10"
                >
                  {c.label}
                  <X className="h-3.5 w-3.5" aria-label="Remove filter" />
                </button>
              </li>
            ))}
            <li>
              <button type="button" onClick={reset} className="px-2 text-sm font-semibold text-caramel hover:underline">
                Clear all
              </button>
            </li>
          </ul>
        )}

        <div className="grid gap-8 lg:grid-cols-[260px_minmax(0,1fr)]">
          <aside className="hidden lg:block" aria-label="Filters">
            <div className="sticky top-24 max-h-[calc(100vh-7rem)] overflow-y-auto thin-scroll pr-3">{filterPanel}</div>
          </aside>

          <section aria-label="Products">
            {products.isError ? (
              <ErrorState error={products.error} onRetry={products.refetch} />
            ) : products.isPending ? (
              <div className="grid grid-cols-2 gap-3 sm:gap-5 xl:grid-cols-3">
                {Array.from({ length: 6 }, (_, i) => (
                  <ProductCardSkeleton key={i} />
                ))}
              </div>
            ) : items.length === 0 ? (
              <EmptyState
                title="Nothing matches those filters"
                description="Try removing a filter or searching for something broader."
                action={<Button onClick={reset}>Clear all filters</Button>}
              />
            ) : (
              <div className={`grid grid-cols-2 gap-3 transition-opacity sm:gap-5 xl:grid-cols-3 ${products.isPlaceholderData ? 'opacity-60' : ''}`}>
                {items.map((p) => (
                  <ProductCard key={p._id} product={p} onQuickAdd={setQuickAdd} />
                ))}
              </div>
            )}
            <Pagination meta={meta} onPage={(page) => { change({ page }); window.scrollTo({ top: 0, behavior: 'smooth' }); }} />
          </section>
        </div>
      </div>

      <Drawer open={filtersOpen} onClose={() => setFiltersOpen(false)} title="Filters" side="left" width="max-w-sm" footer={<Button className="w-full" onClick={() => setFiltersOpen(false)}>Show {meta?.total ?? ''} products</Button>}>
        <div className="p-5">{filterPanel}</div>
      </Drawer>

      <QuickAddModal product={quickAdd} onClose={() => setQuickAdd(null)} />
    </main>
  );
}
