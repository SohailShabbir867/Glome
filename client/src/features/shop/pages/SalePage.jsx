import { useState, useEffect } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { ArrowRight, PackageOpen, Search, Tag } from 'lucide-react';
import { AnimatePresence } from 'framer-motion';
import ProductCard from '../components/ProductCard';
import QuickViewModal from '../components/QuickViewModal';
import { useCategories } from '../hooks';
import { storeProduct } from '../utils/storeProduct';
import { get } from '@/lib/api';
import { money } from '@/lib/format';

export default function SalePage() {
  const [searchParams] = useSearchParams();

  const { data: settings } = useQuery({
    queryKey: ['publicSettings'],
    queryFn: async () => (await get('/settings/public')).data,
    staleTime: 60000,
  });

  const { data: apiCategories } = useCategories();

  const threshold = settings?.shipping?.freeShippingThreshold
    ? money(settings.shipping.freeShippingThreshold)
    : null;

  // Active filters
  const [selectedCategory, setSelectedCategory] = useState(searchParams.get('cat') || 'all');
  const [discountTier, setDiscountTier] = useState('all'); // 'all', 'major' (>=30%), 'medium' (20-30%), 'under50'
  const [searchKeyword, setSearchKeyword] = useState('');
  const [sortBy, setSortBy] = useState('discount'); // 'discount', 'price-low', 'price-high', 'rating'
  const [quickViewProduct, setQuickViewProduct] = useState(null);

  // The API applies search, discount ranges, ordering and pagination to the entire catalogue.
  const [page, setPage] = useState(1);
  const [query, setQuery] = useState('');
  useEffect(() => {
    const timer = setTimeout(() => setQuery(searchKeyword.trim()), 250);
    return () => clearTimeout(timer);
  }, [searchKeyword]);
  const audience = ['men', 'women', 'kids'].includes(selectedCategory) ? selectedCategory : undefined;
  const params = {
    page, limit: 12, onSale: true, q: query || undefined, audience,
    category: !audience && selectedCategory !== 'all' ? selectedCategory : undefined,
    saleTier: ['medium', 'major'].includes(discountTier) ? discountTier : undefined,
    maxPrice: discountTier === 'under50' ? 49.99 : undefined,
    sort: ({ 'price-low': 'price_asc', 'price-high': 'price_desc' })[sortBy] || sortBy,
  };
  const { data, isLoading: isProductsLoading, isError, refetch } = useQuery({
    queryKey: ['saleProducts', params],
    queryFn: () => get('/products', { params }),
    staleTime: 30000,
  });
  const saleProducts = (data?.data || []).map(storeProduct);
  const total = data?.meta?.total || 0;
  const pages = data?.meta?.pages || 1;
  const categories = [
    { id: 'all', label: 'All categories' },
    { id: 'men', label: "Men's Sale" },
    { id: 'women', label: "Women's Sale" },
    { id: 'shoes', label: 'Shoes' },
    { id: 'accessories', label: 'Accessories' },
    ...(apiCategories || []).filter((c) => c.productCount && !['men', 'women', 'shoes', 'accessories'].includes(c.slug))
      .map((c) => ({ id: c.slug, label: c.name })),
  ];
  const tiers = [
    { id: 'all', label: 'All discounts' },
    { id: 'major', label: '30% off or more' },
    { id: 'medium', label: '20% to under 30% off' },
    { id: 'under50', label: 'Under ' + money(50) },
  ];
  const changePage = (next) => {
    setPage(next);
    document.getElementById('sale-grid')?.scrollIntoView({ block: 'start' });
  };

  return (
    <div className="min-h-screen bg-cream pb-16">
      {/* Keep the sale banner and link to the main shop without unverified offers. */}
      <div className="bg-forest text-white">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-4 py-5 sm:px-8 sm:py-12">
          <div>
            <Link to="/shop" className="text-sm text-white/90 hover:underline">Shop all</Link>
            <h1 className="mt-2 flex items-center gap-4 font-serif text-4xl font-bold sm:text-5xl">Sale <Tag className="text-[#ffab69]" /></h1>
          </div>
          {threshold && <Link className="text-sm underline underline-offset-4" to="/shipping">Free delivery over {threshold}</Link>}
        </div>
      </div>
      <div className="mx-auto max-w-7xl px-4 pt-6 sm:px-6 lg:px-8">
        {/* Filter Controls Bar */}
        <div className="bg-white rounded-2xl p-4 sm:p-5 border border-gray-200/80 shadow-2xs mb-8 space-y-4">
          <div className="flex flex-col md:flex-row items-stretch md:items-center justify-between gap-4">
            {/* Search within sales */}
            <div className="relative flex-1 max-w-md">
              <input
                type="text"
                aria-label="Search sale" maxLength={100} value={searchKeyword}
                onChange={(e) => { setPage(1); setSearchKeyword(e.target.value); }}
                placeholder="Search sale"
                className="w-full rounded-xl border border-gray-200 bg-[#faf7f2]/50 py-2.5 pl-10 pr-4 text-xs sm:text-sm text-[#14211d] placeholder-gray-400 focus:border-[#0b3b2c] focus:outline-none transition-colors"
              />
              <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-gray-400" />
            </div>

            {/* Sort Dropdown */}
            <div className="flex items-center gap-2 shrink-0">
              <span className="text-xs font-semibold text-[#596b63] whitespace-nowrap">Sort By:</span>
              <select
                aria-label="Sort sale items" value={sortBy}
                onChange={(e) => { setPage(1); setSortBy(e.target.value); }}
                className="rounded-xl border border-gray-200 bg-white py-2 px-3 text-xs sm:text-sm font-medium text-[#14211d] focus:border-[#0b3b2c] focus:outline-none"
              >
                <option value="discount">Highest Discount %</option>
                <option value="price-low">Price: Low to High</option>
                <option value="price-high">Price: High to Low</option>
                <option value="rating">Top Customer Rated</option>
              </select>
            </div>
          </div>

          {/* Compact native filters keep products above the fold on small screens. */}
          <div className="grid grid-cols-2 gap-2 sm:hidden">
            <select aria-label="Sale category" value={selectedCategory} onChange={(e) => { setPage(1); setSelectedCategory(e.target.value); }}
              className="min-w-0 rounded-xl border border-line bg-white p-2 text-xs font-semibold">
              {categories.map((cat) => <option key={cat.id} value={cat.id}>{cat.label}</option>)}
            </select>
            <select aria-label="Discount tier" value={discountTier} onChange={(e) => { setPage(1); setDiscountTier(e.target.value); }}
              className="min-w-0 rounded-xl border border-line bg-white p-2 text-xs font-semibold">
              {tiers.map((tier) => <option key={tier.id} value={tier.id}>{tier.label}</option>)}
            </select>
          </div>
          {/* Quick Filter Pills: Department Categories */}
          <div className="hidden flex-wrap items-center gap-2 pt-2 sm:flex border-t border-gray-100">
            <span className="text-xs font-bold text-[#14211d] mr-1">Category:</span>
            {categories.map((cat) => {
              const active = selectedCategory === cat.id;
              return (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => { setPage(1); setSelectedCategory(cat.id); }}
                  className={`rounded-full px-3.5 py-1.5 text-xs font-semibold transition-all cursor-pointer ${
                    active
                      ? 'bg-[#0b3b2c] text-white shadow-xs'
                      : 'bg-gray-100 text-[#596b63] hover:bg-gray-200/80 hover:text-[#14211d]'
                  }`}
                >
                  {cat.label}
                </button>
              );
            })}
          </div>

          {/* Discount Tier Filter Pills */}
          <div className="hidden flex-wrap items-center gap-2 pt-2 sm:flex border-t border-gray-100">
            <span className="text-xs font-bold text-[#14211d] mr-1">Discount Tier:</span>
            {tiers.map((tier) => {
              const active = discountTier === tier.id;
              return (
                <button
                  key={tier.id}
                  type="button"
                  onClick={() => { setPage(1); setDiscountTier(tier.id); }}
                  className={`rounded-full px-3.5 py-1.5 text-xs font-semibold transition-all cursor-pointer ${
                    active
                      ? 'bg-[#8e4e14] text-white shadow-xs'
                      : 'bg-gray-100 text-[#596b63] hover:bg-gray-200/80 hover:text-[#14211d]'
                  }`}
                >
                  {tier.label}
                </button>
              );
            })}
          </div>
        </div>

        {/* Product Grid Header */}
        <div id="sale-grid" className="flex scroll-mt-24 items-center justify-between gap-3 mb-6">
          <p className="text-xs sm:text-sm font-semibold text-[#596b63]">
            {total} {total === 1 ? 'sale item' : 'sale items'}
          </p>
          {(selectedCategory !== 'all' || discountTier !== 'all' || searchKeyword) && (
            <button
              type="button"
              onClick={() => {
                setPage(1); setSelectedCategory('all');
                setDiscountTier('all');
                setSearchKeyword('');
              }}
              className="text-xs font-semibold text-[#cf7a3a] hover:underline"
            >
              Reset All Sale Filters
            </button>
          )}
        </div>

        {/* Product Cards Grid */}
        {isProductsLoading ? (
          <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4 sm:gap-6 my-6">
            {Array.from({ length: 8 }).map((_, idx) => (
              <div key={idx} className="rounded-3xl bg-white p-4 border border-gray-100 space-y-3 animate-pulse">
                <div className="aspect-square w-full rounded-2xl bg-gray-100" />
                <div className="h-4 w-3/4 rounded-md bg-gray-100" />
                <div className="h-3 w-1/2 rounded-md bg-gray-100" />
                <div className="h-5 w-1/3 rounded-md bg-gray-100" />
              </div>
            ))}
          </div>
        ) : isError ? (
          <p role="alert">Couldn’t load the sale. <button className="underline" onClick={() => refetch()}>Retry</button></p>
        ) : saleProducts.length === 0 ? (
          <div className="rounded-3xl bg-white border border-gray-200/80 p-6 sm:p-12 text-center max-w-lg mx-auto space-y-4 my-10">
            <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-amber-50 text-[#cf7a3a]">
              <PackageOpen className="h-7 w-7" />
            </div>
            <h3 className="font-serif text-xl font-bold text-[#14211d]">No sale items found</h3>
            <p className="text-xs sm:text-sm text-[#596b63] leading-relaxed">
              We couldn&apos;t find any items matching your current discount filter. Try resetting your
              filter or browse our complete full-price collection in the Shop.
            </p>
            <div className="flex flex-wrap justify-center gap-3 pt-2">
              <button
                type="button"
                onClick={() => {
                  setPage(1); setSelectedCategory('all');
                  setDiscountTier('all');
                  setSearchKeyword('');
                }}
                className="rounded-xl bg-[#0b3b2c] px-4 py-2 text-xs font-semibold text-white hover:bg-[#124e3b]"
              >
                Clear Filters
              </button>
              <Link
                to="/shop"
                className="rounded-xl border border-gray-300 px-4 py-2 text-xs font-semibold text-[#14211d] hover:bg-gray-50"
              >
                Go to Shop Catalog
              </Link>
            </div>
          </div>
        ) : (
          <div className={'grid gap-3 sm:grid-cols-2 sm:gap-6 md:grid-cols-3 lg:grid-cols-4 ' + (saleProducts.length > 1 ? 'grid-cols-2' : 'grid-cols-1')}>
            <AnimatePresence>
              {saleProducts.map((product) => (
                <ProductCard
                  key={product.id}
                  product={product}
                  onQuickView={(p) => setQuickViewProduct(p)}
                />
              ))}
            </AnimatePresence>
          </div>
        )}

        {/* Avoid generating thousands of links for a large sale. */}
        {pages > 1 && <nav aria-label="Sale pages" className="mt-8 flex items-center justify-center gap-4 text-sm">
          <button disabled={page === 1} className="rounded-full border border-line p-3 disabled:opacity-40" onClick={() => changePage(page - 1)}>Previous</button>
          <span>{page} / {pages}</span>
          <button disabled={page >= pages} className="rounded-full border border-line p-3 disabled:opacity-40" onClick={() => changePage(page + 1)}>Next</button>
        </nav>}
        <Link to="/shop" className="mx-auto mt-10 flex w-fit items-center gap-2 font-semibold text-forest">Shop all collections <ArrowRight size={16} /></Link>
      </div>

      {/* Quick View Modal */}
      {quickViewProduct && (
        <QuickViewModal
          product={quickViewProduct}
          onClose={() => setQuickViewProduct(null)}
        />
      )}
    </div>
  );
}
