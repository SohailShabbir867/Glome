import { useState, useEffect, useRef } from 'react';
import { useSearchParams, useLocation, useNavigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import {
  SlidersHorizontal,
  Search,
  Grid3X3,
  LayoutGrid,
  ChevronLeft,
  ChevronRight,
  X,
  PackageOpen,
  Sparkles,
} from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';
import ShopBanner from '../components/ShopBanner';
import ShopFilters from '../components/ShopFilters';
import ProductCard from '../components/ProductCard';
import QuickViewModal from '../components/QuickViewModal';
import { SHOP_CATEGORIES } from '../data/filterOptions';
import { useCategories, useFacets } from '../hooks';
import { get } from '@/lib/api';
import { money } from '@/lib/format';
import { storeProduct } from '../utils/storeProduct';

const ITEMS_PER_PAGE = 9;

export default function ShopPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const location = useLocation();
  const navigate = useNavigate();
  const productsContainerRef = useRef(null);

  const { data: apiCategories = [] } = useCategories();

  // Read URL query or pathname
  const getCategoryFromLocation = () => {
    if (location.pathname === '/men') return 'men';
    if (location.pathname === '/women') return 'women';
    if (location.pathname === '/shoes') return 'shoes';
    if (location.pathname === '/accessories') return 'accessories';
    return searchParams.get('cat') || searchParams.get('category') || 'all';
  };

  const initialCategory = getCategoryFromLocation();
  const initialSearch = searchParams.get('search') || '';
  const initialFilter = searchParams.get('filter') || '';

  // Local filter states
  const [category, setCategory] = useState(initialCategory);
  const [searchKeyword, setSearchKeyword] = useState(initialSearch);
  // Avoid a catalogue request for each intermediate keystroke.
  const [query, setQuery] = useState(initialSearch);
  useEffect(() => {
    const timer = setTimeout(() => setQuery(searchKeyword.trim()), 250);
    return () => clearTimeout(timer);
  }, [searchKeyword]);
  const [selectedBrands, setSelectedBrands] = useState([]);
  const [selectedSizes, setSelectedSizes] = useState([]);
  const [selectedColor, setSelectedColor] = useState('');
  const [minPrice, setMinPrice] = useState(0);
  const [maxPrice, setMaxPrice] = useState(null);
  const [onlySale, setOnlySale] = useState(initialFilter === 'sale');
  const [onlyInStock, setOnlyInStock] = useState(false);
  const [sortBy, setSortBy] = useState('popular');
  const [gridCols, setGridCols] = useState(3); // 3 or 4 columns
  const [currentPage, setCurrentPage] = useState(1);
  const [mobileDrawerOpen, setMobileDrawerOpen] = useState(false);
  const [quickViewProduct, setQuickViewProduct] = useState(null);

  // Ask the database to filter and paginate the complete catalogue, not just its first page.
  const audience = ['men', 'women', 'kids'].includes(category) ? category : undefined;
  const categorySlug = category !== 'all' && !audience ? category : undefined;
  const { data: facets } = useFacets({ params: { category: categorySlug, audience } });
  const priceCeiling = Math.max(500, Math.ceil((facets?.price?.max || 0) / 50) * 50);
  const effectiveMaxPrice = maxPrice ?? priceCeiling;
  const facetOptions = {
    brands: (facets?.brands || []).map((brand) => ({ id: brand.name, label: brand.name, count: brand.count })),
    sizes: facets?.sizes || [],
    colors: facets?.colors || [],
  };
  const params = {
    page: currentPage, limit: ITEMS_PER_PAGE, category: categorySlug, audience,
    q: query || undefined,
    brand: selectedBrands.join(',') || undefined,
    size: selectedSizes.join(',') || undefined, color: selectedColor || undefined,
    minPrice: minPrice || undefined, maxPrice: maxPrice ?? undefined,
    onSale: onlySale || undefined, inStock: onlyInStock || undefined,
    sort: ({ 'price-low': 'price_asc', 'price-high': 'price_desc' })[sortBy] || sortBy,
  };
  const { data: productResponse, isLoading: isProductsLoading, isError: isProductsError, refetch } = useQuery({
    queryKey: ['shopProducts', params],
    queryFn: () => get('/products', { params }),
    staleTime: 30000,
  });
  // Retain variant price overrides and stock flags on every card.
  const paginatedProducts = (productResponse?.data || []).map(storeProduct);
  const totalProducts = productResponse?.meta?.total || 0;
  const totalPages = Math.max(1, productResponse?.meta?.pages || 1);
  // Parent category counts come from the API; audience counts are not fabricated.
  const categoryCounts = Object.fromEntries(apiCategories.map((item) => [item.slug, item.productCount]));


  // Sync state when URL pathname or search params change
  useEffect(() => {
    const activeCat = getCategoryFromLocation();
    setCategory(activeCat);
    setCurrentPage(1);
    const search = searchParams.get('search');
    setSearchKeyword(search || '');
    setQuery(search || '');
    const filter = searchParams.get('filter');
    setOnlySale(filter === 'sale');
  }, [location.pathname, searchParams]);

  // Handle generic filter change
  const handleFilterChange = (key, value) => {
    setCurrentPage(1);
    if (key === 'category') {
      // Remove stale options when the new department has a different size and color range.
      setSelectedBrands([]);
      setSelectedSizes([]);
      setSelectedColor('');
      setMinPrice(0);
      setMaxPrice(null);
      setCategory(value);
      if (['/men', '/women', '/shoes', '/accessories'].includes(location.pathname)) {
        if (value === 'all') navigate('/shop');
        else navigate(`/shop?cat=${encodeURIComponent(value)}`);
      } else {
        const newParams = new URLSearchParams(searchParams);
        newParams.delete('search');
        if (onlySale) newParams.set('filter', 'sale');
        else newParams.delete('filter');
        if (value === 'all') {
          newParams.delete('cat');
          newParams.delete('category');
        } else {
          newParams.set('cat', value);
        }
        setSearchParams(newParams);
      }
    } else if (key === 'selectedBrands') setSelectedBrands(value);
    else if (key === 'selectedSizes') setSelectedSizes(value);
    else if (key === 'selectedColor') setSelectedColor(value);
    else if (key === 'minPrice') setMinPrice(value);
    else if (key === 'maxPrice') setMaxPrice(value);
    else if (key === 'onlySale') setOnlySale(value);
    else if (key === 'onlyInStock') setOnlyInStock(value);
  };

  const handleResetFilters = () => {
    setCategory('all');
    setSearchKeyword('');
    setSelectedBrands([]);
    setSelectedSizes([]);
    setSelectedColor('');
    setMinPrice(0);
    setMaxPrice(null);
    setOnlySale(false);
    setOnlyInStock(false);
    setCurrentPage(1);
    if (['/men', '/women', '/shoes', '/accessories'].includes(location.pathname)) {
      navigate('/shop');
    } else {
      setSearchParams({});
    }
  };

  const handlePageChange = (page) => {
    setCurrentPage(page);
    if (productsContainerRef.current) {
      productsContainerRef.current.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  };

  // Merge store-managed departments and audience shortcuts without duplicating slugs.
  const categories = Array.from(new Map([
    ...SHOP_CATEGORIES.map((item) => [item.id, item]),
    ...apiCategories.filter((item) => item.productCount > 0).map((item) => [item.slug, { id: item.slug, label: item.name }]),
  ]).values());
  const activeCategoryObj = categories.find((item) => item.id === category);

  const clearSearch = () => { setSearchKeyword(''); setQuery(''); setCurrentPage(1); };
  const active = [
    category !== 'all' && { label: activeCategoryObj?.label || category, clear: () => handleFilterChange('category', 'all') },
    searchKeyword && { label: 'Search · ' + searchKeyword, clear: clearSearch },
    ...selectedBrands.map((brand) => ({ label: 'Brand · ' + brand, clear: () => handleFilterChange('selectedBrands', selectedBrands.filter((b) => b !== brand)) })),
    ...selectedSizes.map((size) => ({ label: 'Size · ' + size, clear: () => handleFilterChange('selectedSizes', selectedSizes.filter((s) => s !== size)) })),
    selectedColor && { label: 'Color · ' + selectedColor, clear: () => handleFilterChange('selectedColor', '') },
    (minPrice > 0 || effectiveMaxPrice < priceCeiling) && {
      label: money(minPrice) + ' – ' + money(effectiveMaxPrice),
      clear: () => { setMinPrice(0); setMaxPrice(null); setCurrentPage(1); },
    },
    onlySale && { label: 'On sale', clear: () => handleFilterChange('onlySale', false) },
    onlyInStock && { label: 'In stock', clear: () => handleFilterChange('onlyInStock', false) },
  ].filter(Boolean);

  return (
    <div className="min-h-dvh bg-[#faf7f2]">
      {/* 1. Shop Hero Banner */}
      <ShopBanner
        activeCategoryName={activeCategoryObj?.label}
        totalCount={totalProducts}
      />

      {/* 2. Top Quick Category Chips Bar */}
      <div className="border-b border-gray-200/80 bg-white shadow-2xs">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 py-3.5">
          <div className="flex items-center gap-2 overflow-x-auto no-scrollbar py-0.5">
            {categories.map((cat) => {
              const isSelected = category === cat.id || (cat.id === 'all' && !category);
              return (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => handleFilterChange('category', cat.id)}
                  className={`inline-flex min-h-11 sm:min-h-0 items-center gap-1.5 whitespace-nowrap rounded-full px-4 py-2 text-xs font-semibold transition-all ${
                    isSelected
                      ? 'bg-[#0b3b2c] text-white shadow-xs'
                      : 'bg-[#f4efe9] text-[#14211d] hover:bg-[#eae2d7]'
                  }`}
                >
                  <span>{cat.label}</span>
                  {categoryCounts[cat.id] != null && <span
                    className={`rounded-full px-1.5 py-0.2 text-[10px] ${
                      isSelected ? 'bg-white/20 text-white' : 'bg-white text-gray-500'
                    }`}
                  >
                    {categoryCounts[cat.id]}
                  </span>}
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* 3. Main Catalog Section */}
      <div ref={productsContainerRef} className="mx-auto max-w-7xl scroll-mt-20 px-4 py-4 sm:px-6 sm:py-8 lg:px-8">
        <div className="flex flex-col lg:flex-row gap-8 items-start">
          {/* Desktop Filter Sidebar */}
          <div className="hidden lg:block">
            <ShopFilters
              categories={categories}
              filters={{
                category,
                selectedBrands,
                selectedSizes,
                selectedColor,
                minPrice,
                maxPrice: effectiveMaxPrice,
                onlySale,
                onlyInStock,
              }}
              onFilterChange={handleFilterChange}
              onResetFilters={handleResetFilters}
              totalResultsCount={totalProducts}
              categoryCounts={categoryCounts}
              availableBrands={facetOptions.brands}
              availableSizes={facetOptions.sizes}
              availableColors={facetOptions.colors}
              priceCeiling={priceCeiling}
            />
          </div>

          {/* Right Product Grid Area */}
          <div className="min-w-0 flex-1 w-full space-y-4">
            {/* Toolbar: Search, Count, Mobile Filter Trigger, Sort & Layout Switcher */}
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 rounded-2xl bg-white p-3 shadow-xs border border-gray-100">
              {/* Left: Mobile Filter Button & Search Box */}
              <div className="flex items-center gap-2 w-full lg:w-auto">
                {/* Mobile Filter Button */}
                <button
                  type="button"
                  onClick={() => setMobileDrawerOpen(true)}
                  className="lg:hidden inline-flex min-h-11 items-center gap-2 rounded-xl border border-gray-200 bg-[#f8f9fa] px-3.5 py-2 text-xs font-bold text-[#14211d] hover:bg-gray-100 transition-colors cursor-pointer"
                >
                  <SlidersHorizontal className="h-4 w-4 text-[#0b3b2c]" aria-hidden="true" />
                  <span>Filters</span>
                  {active.length > 0 && (
                    <span className="tabular flex h-5 w-5 items-center justify-center rounded-full bg-[#0b3b2c] text-[10px] text-white">
                      {active.length}
                    </span>
                  )}
                </button>

                {/* Inline Search Bar */}
                <div className="relative min-w-0 flex-1 lg:w-44 xl:w-56">
                  <input
                    type="text"
                    maxLength={100} value={searchKeyword}
                    onChange={(e) => {
                      setSearchKeyword(e.target.value);
                      setCurrentPage(1);
                    }}
                    aria-label="Search in collection" placeholder="Search"
                    className="w-full min-h-11 lg:min-h-0 rounded-xl border border-gray-200 bg-[#f8f9fa] py-2 pl-3.5 pr-9 text-base sm:text-xs text-[#14211d] placeholder-gray-400 focus:border-[#0b3b2c] focus:bg-white focus:outline-none transition-all"
                  />
                  {searchKeyword ? (
                    <button
                      type="button"
                      onClick={clearSearch} aria-label="Clear search"
                      className="absolute right-2 top-1/2 -translate-y-1/2 grid size-8 place-items-center text-gray-400 hover:text-gray-600 cursor-pointer"
                    >
                      <X className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                  ) : (
                    <Search className="absolute right-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-gray-400 pointer-events-none" aria-hidden="true" />
                  )}
                </div>
              </div>

              {/* Right: Count, Sort Dropdown & Grid View Toggle */}
              <div className="flex items-center justify-between gap-3 w-full lg:w-auto">
                <span className="text-xs text-[#596b63] hidden xl:inline">
                  {totalProducts} {totalProducts === 1 ? 'product' : 'products'}
                </span>

                {/* Sort Dropdown */}
                <div className="flex items-center gap-2">
                  <span className="text-xs font-medium text-ink-muted">
                    Sort by:
                  </span>
                  <select
                    value={sortBy} aria-label="Sort products"
                    onChange={(e) => { setSortBy(e.target.value); setCurrentPage(1); }}
                    className="min-h-11 lg:min-h-0 rounded-xl border border-gray-200 bg-[#f8f9fa] py-2 px-3 text-base sm:text-xs font-semibold text-[#14211d] focus:border-[#0b3b2c] focus:outline-none cursor-pointer"
                  >
                    <option value="popular">Popular</option>
                    <option value="newest">Newest Drops</option>
                    <option value="price-low">Price: Low to High</option>
                    <option value="price-high">Price: High to Low</option>
                    <option value="rating">Highest Rated</option>
                  </select>
                </div>

                {/* Grid Switcher (Desktop) */}
                <div className="hidden xl:flex items-center rounded-xl border border-gray-200 bg-[#f8f9fa] p-1 gap-1">
                  <button
                    type="button"
                    onClick={() => setGridCols(3)}
                    aria-label="3 column grid"
                    className={`p-1.5 rounded-lg transition-colors ${
                      gridCols === 3
                        ? 'bg-white text-[#0b3b2c] shadow-xs'
                        : 'text-gray-400 hover:text-gray-600'
                    }`}
                  >
                    <Grid3X3 className="h-4 w-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setGridCols(4)}
                    aria-label="4 column grid"
                    className={`p-1.5 rounded-lg transition-colors ${
                      gridCols === 4
                        ? 'bg-white text-[#0b3b2c] shadow-xs'
                        : 'text-gray-400 hover:text-gray-600'
                    }`}
                  >
                    <LayoutGrid className="h-4 w-4" />
                  </button>
                </div>
              </div>
            </div>

            {/* Give every applied filter a visible, named removal action, even inside the mobile drawer. */}
            {active.length > 0 && (
              <div className="flex flex-wrap items-center gap-2 text-xs">
                {active.map(({ label, clear }) => (
                  <button key={label} type="button" onClick={clear} aria-label={'Remove ' + label}
                    className="inline-flex max-w-full items-center gap-2 rounded-full bg-forest/10 px-3 py-2 font-semibold text-forest">
                    <span className="truncate">{label}</span><X className="size-3 shrink-0" />
                  </button>
                ))}
                <button type="button" onClick={handleResetFilters} className="px-1 font-semibold text-forest underline">Clear all</button>
              </div>
            )}

            {/* Product Cards Grid */}
            {isProductsLoading ? (
              <div
                className={`grid grid-cols-2 ${
                  gridCols === 4
                    ? 'sm:grid-cols-2 md:grid-cols-3 xl:grid-cols-4'
                    : 'sm:grid-cols-2 md:grid-cols-3'
                } gap-4 sm:gap-6`}
              >
                {Array.from({ length: 8 }).map((_, idx) => (
                  <div key={idx} className="rounded-3xl bg-white p-4 border border-gray-100 space-y-3 animate-pulse">
                    <div className="aspect-square w-full rounded-2xl bg-gray-100" />
                    <div className="h-4 w-3/4 rounded-md bg-gray-100" />
                    <div className="h-3 w-1/2 rounded-md bg-gray-100" />
                    <div className="h-5 w-1/3 rounded-md bg-gray-100" />
                  </div>
                ))}
              </div>
            ) : isProductsError ? (
              <p role="alert" className="rounded-2xl bg-white p-6 text-[#793b25]">Products could not be loaded. <button className="underline" onClick={() => refetch()}>Try again</button></p>
            ) : paginatedProducts.length > 0 ? (
              <div
                className={`grid ${paginatedProducts.length === 1 ? "grid-cols-1" : "grid-cols-2"} ${gridCols === 4 ? "sm:grid-cols-2 md:grid-cols-3 xl:grid-cols-4" : "sm:grid-cols-2 md:grid-cols-3"} gap-3 sm:gap-6`}
              >
                {paginatedProducts.map((product) => (
                  <ProductCard
                    key={[product.id, selectedColor, ...selectedSizes].join('|')}
                    product={product}
                    preferredColor={selectedColor}
                    preferredSizes={selectedSizes}
                    onQuickView={(prod) => setQuickViewProduct(prod)}
                  />
                ))}
              </div>
            ) : (
              /* Empty State */
              <motion.div
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                className="rounded-3xl bg-white p-12 text-center shadow-xs border border-gray-100 space-y-4 my-8"
              >
                <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-2xl bg-gray-100 text-[#0b3b2c]">
                  <PackageOpen className="h-8 w-8" />
                </div>
                <h3 className="font-serif text-2xl font-bold text-[#14211d]">
                  No products match your filters
                </h3>
                <p className="mx-auto max-w-md text-sm text-[#596b63]">
                  Try loosening your filter criteria or searching with a different term.
                </p>
                <button
                  type="button"
                  onClick={handleResetFilters}
                  className="inline-flex items-center gap-2 rounded-full bg-[#0b3b2c] px-6 py-2.5 text-xs font-bold text-white shadow-sm hover:bg-[#124e3b] transition-all"
                >
                  <Sparkles className="h-4 w-4" />
                  <span>Reset All Filters</span>
                </button>
              </motion.div>
            )}

            {/* Pagination Controls */}
            {totalPages > 1 && (
              <nav aria-label="Catalog pagination" className="pt-8 flex items-center justify-center gap-2">
                <button
                  type="button"
                  disabled={currentPage === 1}
                  onClick={() => handlePageChange(currentPage - 1)}
                  aria-label="Previous page"
                  className="flex size-11 sm:size-10 items-center justify-center rounded-xl border border-gray-200 bg-white text-gray-600 hover:border-[#0b3b2c] hover:text-[#0b3b2c] disabled:opacity-40 disabled:hover:border-gray-200 disabled:cursor-not-allowed transition-colors cursor-pointer"
                >
                  <ChevronLeft className="h-4 w-4" aria-hidden="true" />
                </button>

                {Array.from({ length: Math.min(totalPages, 5) }, (_, i) => Math.max(1, Math.min(currentPage - 2, totalPages - 4)) + i).map((pageNum) => (
                  <button
                    key={pageNum}
                    type="button"
                    aria-current={currentPage === pageNum ? 'page' : undefined}
                    onClick={() => handlePageChange(pageNum)}
                    className={`tabular size-11 sm:size-10 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                      currentPage === pageNum
                        ? 'bg-[#0b3b2c] text-white shadow-sm'
                        : 'border border-gray-200 bg-white text-[#14211d] hover:border-gray-400'
                    }`}
                  >
                    {pageNum}
                  </button>
                ))}

                <button
                  type="button"
                  disabled={currentPage === totalPages}
                  onClick={() => handlePageChange(currentPage + 1)}
                  aria-label="Next page"
                  className="flex size-11 sm:size-10 items-center justify-center rounded-xl border border-gray-200 bg-white text-gray-600 hover:border-[#0b3b2c] hover:text-[#0b3b2c] disabled:opacity-40 disabled:hover:border-gray-200 disabled:cursor-not-allowed transition-colors cursor-pointer"
                >
                  <ChevronRight className="h-4 w-4" aria-hidden="true" />
                </button>
              </nav>
            )}
          </div>
        </div>
      </div>

      {/* 4. Mobile Filter Slide-over Drawer */}
      <AnimatePresence>
        {mobileDrawerOpen && (
          <ShopFilters
            categories={categories}
            filters={{
              category,
              selectedBrands,
              selectedSizes,
              selectedColor,
              minPrice,
              maxPrice: effectiveMaxPrice,
              onlySale,
              onlyInStock,
            }}
            onFilterChange={handleFilterChange}
            onResetFilters={handleResetFilters}
            totalResultsCount={totalProducts}
            categoryCounts={categoryCounts}
            availableBrands={facetOptions.brands}
            availableSizes={facetOptions.sizes}
            availableColors={facetOptions.colors}
            priceCeiling={priceCeiling}
            isMobileDrawer={true}
            onCloseMobileDrawer={() => setMobileDrawerOpen(false)}
          />
        )}
      </AnimatePresence>

      {/* 5. Quick View Modal */}
      {quickViewProduct && (
        <QuickViewModal
          product={quickViewProduct}
          onClose={() => setQuickViewProduct(null)}
        />
      )}
    </div>
  );
}
