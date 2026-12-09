import { useState, useMemo } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import {
  Tag,
  ShieldCheck,
  Truck,
  ArrowRight,
  CheckCircle2,
  PackageOpen,
  Flame,
  Search,
} from 'lucide-react';
import { AnimatePresence } from 'framer-motion';
import ProductCard from '../components/ProductCard';
import QuickViewModal from '../components/QuickViewModal';
import { useCategories } from '../hooks';
import { matchesCategoryOrAudience } from '../utils/categoryMatcher';
import { get } from '@/lib/api';
import { imageUrl, money } from '@/lib/format';

export default function SalePage() {
  const [searchParams] = useSearchParams();

  const { data: settings } = useQuery({
    queryKey: ['publicSettings'],
    queryFn: async () => (await get('/settings/public')).data,
    staleTime: 60000,
  });

  const { data: apiCategories } = useCategories();

  const { data: rawProducts, isLoading: isProductsLoading } = useQuery({
    queryKey: ['saleProducts'],
    queryFn: async () => {
      const res = await get('/products?limit=100');
      return res?.data || [];
    },
    staleTime: 30000,
  });

  const threshold = settings?.shipping?.freeShippingThreshold
    ? money(settings.shipping.freeShippingThreshold)
    : null;

  // Active filters
  const [selectedCategory, setSelectedCategory] = useState(searchParams.get('cat') || 'all');
  const [discountTier, setDiscountTier] = useState('all'); // 'all', 'major' (>=30%), 'medium' (20-30%), 'under50'
  const [searchKeyword, setSearchKeyword] = useState('');
  const [sortBy, setSortBy] = useState('discount'); // 'discount', 'price-low', 'price-high', 'rating'
  const [quickViewProduct, setQuickViewProduct] = useState(null);

  // Filter only products that have a discount or price reduction
  const saleProducts = useMemo(() => {
    const list = (rawProducts || []).map((p) => {
      const finalPrice = p.salePrice || p.finalPrice || p.price;
      const orig = p.compareAtPrice || p.originalPrice || (p.discountPercent > 0 ? p.price : null);
      const rawVariants = Array.isArray(p.variants) ? p.variants : [];
      const derivedSizes = [...new Set(rawVariants.map((v) => v.size).filter(Boolean))];
      const colorMap = new Map();
      rawVariants.forEach((v) => {
        if (v.color?.name && !colorMap.has(v.color.name)) {
          colorMap.set(v.color.name, { name: v.color.name, hex: v.color.hex || '#14211d' });
        }
      });
      const derivedColors = colorMap.size > 0 ? Array.from(colorMap.values()) : [{ name: 'Default', hex: '#14211d' }];

      return {
        id: p._id || p.id,
        _id: p._id,
        slug: p.slug,
        name: p.name,
        brand: p.brand || 'Glome Atelier',
        category: p.category?.slug || p.category?.name?.toLowerCase() || 'shoes',
        categorySlug: p.category?.slug || p.category?.name?.toLowerCase() || 'shoes',
        categoryLabel: p.category?.name || 'Footwear',
        audience: p.audience || 'unisex',
        price: finalPrice,
        originalPrice: orig && orig > finalPrice ? orig : null,
        discount:
          orig && orig > finalPrice
            ? `-${Math.round(((orig - finalPrice) / orig) * 100)}%`
            : null,
        images: (p.images || []).map((img) => (typeof img === 'string' ? imageUrl(img) : { ...img, url: imageUrl(img.url) })),
        image: imageUrl(p.images?.[0]?.url || p.image),
        rating: p.rating || 4.8,
        reviewsCount: p.reviewsCount || 12,
        inStock: p.totalStock > 0 || rawVariants.some((v) => v.stock > 0),
        variants: rawVariants,
        colors: derivedColors,
        sizes: derivedSizes.length > 0 ? derivedSizes : ['Standard'],
      };
    });

    return list.filter((item) => {
      const hasDiscount = Boolean(item.originalPrice && item.originalPrice > item.price);
      if (!hasDiscount) return false;

      // Category filter (CL-005)
      if (!matchesCategoryOrAudience(item, selectedCategory, apiCategories)) {
        return false;
      }

      // Discount tier filter
      const percentOff = item.originalPrice
        ? Math.round(((item.originalPrice - item.price) / item.originalPrice) * 100)
        : 0;
      if (discountTier === 'major' && percentOff < 30) return false;
      if (discountTier === 'medium' && (percentOff < 20 || percentOff >= 30)) return false;
      if (discountTier === 'under50' && item.price >= 50) return false;

      // Search query
      if (searchKeyword.trim()) {
        const query = searchKeyword.toLowerCase();
        const matchesName = item.name.toLowerCase().includes(query);
        const matchesBrand = item.brand?.toLowerCase().includes(query);
        if (!matchesName && !matchesBrand) return false;
      }

      return true;
    }).sort((a, b) => {
      const discountA = a.originalPrice ? (a.originalPrice - a.price) / a.originalPrice : 0;
      const discountB = b.originalPrice ? (b.originalPrice - b.price) / b.originalPrice : 0;

      if (sortBy === 'discount') return discountB - discountA;
      if (sortBy === 'price-low') return a.price - b.price;
      if (sortBy === 'price-high') return b.price - a.price;
      if (sortBy === 'rating') return (b.rating || 0) - (a.rating || 0);
      return 0;
    });
  }, [rawProducts, apiCategories, selectedCategory, discountTier, searchKeyword, sortBy]);

  const totalSaleItemsCount = saleProducts.length;

  return (
    <div className="min-h-screen bg-[#faf7f2] pb-20">
      {/* Sale Hero Banner */}
      <div className="relative overflow-hidden bg-gradient-to-b from-[#0b3b2c] via-[#093024] to-[#06241a] text-white pt-10 pb-14 sm:pt-14 sm:pb-18 border-b border-white/10">
        <div className="absolute top-0 right-0 w-96 h-96 bg-[#cf7a3a]/15 rounded-full blur-3xl pointer-events-none" />
        <div className="absolute bottom-0 left-10 w-80 h-80 bg-[#0b3b2c]/30 rounded-full blur-3xl pointer-events-none" />

        <div className="relative mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          {/* Breadcrumb */}
          <nav className="flex items-center gap-1.5 text-xs text-white/70 mb-4">
            <Link to="/" className="hover:text-white transition-colors">
              Home
            </Link>
            <span>/</span>
            <span className="font-semibold text-[#cf7a3a]">Seasonal Sale & Deals</span>
          </nav>

          <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-8">
            <div className="max-w-2xl space-y-4">
              <div className="flex flex-wrap items-center gap-2.5">
                <span className="inline-flex items-center gap-1.5 rounded-full bg-[#cf7a3a] px-3.5 py-1 text-xs font-bold uppercase tracking-wider text-white shadow-xs">
                  <Flame className="h-3.5 w-3.5" />
                  Admin-Approved Deals
                </span>
                <span className="rounded-full bg-white/15 backdrop-blur-xs px-3 py-1 text-xs font-medium text-white/90">
                  {totalSaleItemsCount} Active Markdowns Today
                </span>
              </div>

              <h1 className="font-serif text-3xl sm:text-5xl font-extrabold tracking-tight text-white leading-tight">
                Exclusive Seasonal Sales &amp; Promotional Deals
              </h1>

              <p className="text-sm sm:text-base text-[#dce7e2] leading-relaxed">
                Explore limited-time price reductions verified and approved by store administrators.
                Every item is 100% authentic, backed by our 14-day return policy and full warranty.
              </p>
            </div>

            {/* Link to Full Shop */}
            <div className="shrink-0 flex flex-col sm:flex-row items-start sm:items-center gap-3">
              <Link
                to="/shop"
                className="inline-flex items-center gap-2 rounded-2xl bg-white/10 hover:bg-white/20 border border-white/20 backdrop-blur-xs px-5 py-3 text-xs sm:text-sm font-semibold text-white transition-all"
              >
                <span>Browse Full Regular Shop</span>
                <ArrowRight className="h-4 w-4" />
              </Link>
            </div>
          </div>

          {/* Perks Bar */}
          <div className="mt-8 pt-6 border-t border-white/10 grid grid-cols-1 sm:grid-cols-3 gap-4 text-xs text-[#dce7e2]">
            <div className="flex items-center gap-2.5">
              <ShieldCheck className="h-4 w-4 text-[#cf7a3a]" />
              <span>Admin Verified Discounts &amp; Pricing</span>
            </div>
            <div className="flex items-center gap-2.5">
              <Truck className="h-4 w-4 text-[#cf7a3a]" />
              <span>{threshold ? `Free Delivery on Orders Over ${threshold}` : 'Free Delivery on Eligible Orders'}</span>
            </div>
            <div className="flex items-center gap-2.5">
              <CheckCircle2 className="h-4 w-4 text-[#cf7a3a]" />
              <span>Guaranteed Authentic Luxury Items</span>
            </div>
          </div>
        </div>
      </div>

      {/* Main Content Area */}
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 pt-8">
        {/* Notice Card: Admin Authorization Policy */}
        <div className="mb-6 rounded-2xl bg-[#0b3b2c]/5 border border-[#0b3b2c]/15 p-4 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 text-xs text-[#14211d]">
          <div className="flex items-center gap-2.5">
            <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-[#0b3b2c] text-white">
              <Tag className="h-3.5 w-3.5" />
            </span>
            <span>
              <strong>Curated Store Offers:</strong> All product discounts and promotional codes are verified
              by Store Administrators for guaranteed authenticity.
            </span>
          </div>
          <Link
            to="/shop"
            className="shrink-0 font-bold text-[#0b3b2c] hover:underline flex items-center gap-1"
          >
            <span>Explore regular full catalog</span>
            &rarr;
          </Link>
        </div>

        {/* Filter Controls Bar */}
        <div className="bg-white rounded-2xl p-4 sm:p-5 border border-gray-200/80 shadow-2xs mb-8 space-y-4">
          <div className="flex flex-col md:flex-row items-stretch md:items-center justify-between gap-4">
            {/* Search within sales */}
            <div className="relative flex-1 max-w-md">
              <input
                type="text"
                value={searchKeyword}
                onChange={(e) => setSearchKeyword(e.target.value)}
                placeholder="Search within discounted items..."
                className="w-full rounded-xl border border-gray-200 bg-[#faf7f2]/50 py-2.5 pl-10 pr-4 text-xs sm:text-sm text-[#14211d] placeholder-gray-400 focus:border-[#0b3b2c] focus:outline-none transition-colors"
              />
              <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-gray-400" />
            </div>

            {/* Sort Dropdown */}
            <div className="flex items-center gap-2 shrink-0">
              <span className="text-xs font-semibold text-[#596b63] whitespace-nowrap">Sort By:</span>
              <select
                value={sortBy}
                onChange={(e) => setSortBy(e.target.value)}
                className="rounded-xl border border-gray-200 bg-white py-2 px-3 text-xs sm:text-sm font-medium text-[#14211d] focus:border-[#0b3b2c] focus:outline-none"
              >
                <option value="discount">Highest Discount %</option>
                <option value="price-low">Price: Low to High</option>
                <option value="price-high">Price: High to Low</option>
                <option value="rating">Top Customer Rated</option>
              </select>
            </div>
          </div>

          {/* Quick Filter Pills: Department Categories */}
          <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-gray-100">
            <span className="text-xs font-bold text-[#14211d] mr-1">Category:</span>
            {[
              { id: 'all', label: 'All Sale Items' },
              { id: 'men', label: "Men's Sale" },
              { id: 'women', label: "Women's Sale" },
              { id: 'shoes', label: 'Shoes & Footwear Deals' },
              { id: 'accessories', label: 'Accessories' },
            ].map((cat) => {
              const active = selectedCategory === cat.id;
              return (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => setSelectedCategory(cat.id)}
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
          <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-gray-100">
            <span className="text-xs font-bold text-[#14211d] mr-1">Discount Tier:</span>
            {[
              { id: 'all', label: 'All Active Discounts' },
              { id: 'major', label: '🔥 30%+ Major Clearance' },
              { id: 'medium', label: '20% – 30% Off' },
              { id: 'under50', label: threshold ? `Under ${threshold} Steals` : 'Flash Steals' },
            ].map((tier) => {
              const active = discountTier === tier.id;
              return (
                <button
                  key={tier.id}
                  type="button"
                  onClick={() => setDiscountTier(tier.id)}
                  className={`rounded-full px-3.5 py-1.5 text-xs font-semibold transition-all cursor-pointer ${
                    active
                      ? 'bg-[#cf7a3a] text-white shadow-xs'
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
        <div className="flex items-center justify-between mb-6">
          <p className="text-xs sm:text-sm font-semibold text-[#596b63]">
            Showing <span className="font-bold text-[#14211d]">{saleProducts.length}</span> promotional sale items
          </p>
          {(selectedCategory !== 'all' || discountTier !== 'all' || searchKeyword) && (
            <button
              type="button"
              onClick={() => {
                setSelectedCategory('all');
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
        ) : saleProducts.length === 0 ? (
          <div className="rounded-3xl bg-white border border-gray-200/80 p-12 text-center max-w-lg mx-auto space-y-4 my-10">
            <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-amber-50 text-[#cf7a3a]">
              <PackageOpen className="h-7 w-7" />
            </div>
            <h3 className="font-serif text-xl font-bold text-[#14211d]">No sale items found</h3>
            <p className="text-xs sm:text-sm text-[#596b63] leading-relaxed">
              We couldn&apos;t find any items matching your current discount filter. Try resetting your
              filter or browse our complete full-price collection in the Shop.
            </p>
            <div className="flex justify-center gap-3 pt-2">
              <button
                type="button"
                onClick={() => {
                  setSelectedCategory('all');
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
          <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4 sm:gap-6">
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

        {/* Bottom Banner: Difference Between Shop and Sale */}
        <div className="mt-16 rounded-3xl bg-gradient-to-r from-[#0b3b2c] to-[#124e3b] p-8 sm:p-12 text-white flex flex-col md:flex-row items-center justify-between gap-6 shadow-md">
          <div className="max-w-xl space-y-2">
            <span className="text-[11px] font-bold uppercase tracking-wider text-[#cf7a3a]">
              Looking for our Full Catalog?
            </span>
            <h2 className="font-serif text-2xl sm:text-3xl font-bold leading-tight">
              Explore the Standard Glome Shop
            </h2>
            <p className="text-xs sm:text-sm text-[#dce7e2] leading-relaxed">
              Our main Shop includes all permanent collections, new arrivals, and standard styles
              across Men, Women, Shoes, and Accessories.
            </p>
          </div>
          <Link
            to="/shop"
            className="shrink-0 inline-flex items-center gap-2 rounded-2xl bg-white px-6 py-3.5 text-xs sm:text-sm font-bold text-[#0b3b2c] shadow-sm hover:bg-gray-100 transition-all cursor-pointer"
          >
            <span>Visit Full Shop</span>
            <ArrowRight className="h-4 w-4" />
          </Link>
        </div>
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
