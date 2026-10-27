import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { useSelector, useDispatch } from 'react-redux';
import { Heart, ArrowRight, ShoppingBag, ChevronRight } from 'lucide-react';
import { motion } from 'framer-motion';
import { useQuery } from '@tanstack/react-query';
import { get } from '@/lib/api';
import ProductCard from '@/features/shop/components/ProductCard';
import QuickViewModal from '@/features/shop/components/QuickViewModal';
import { addToCart } from '@/features/cart/cartSlice';
import { useWishlist } from '@/features/shop/hooks';
import { toast } from 'sonner';

export default function WishlistPage() {
  const dispatch = useDispatch();
  const { ids: wishlistSet, rawIds: wishlistIds } = useWishlist();
  const [quickViewProduct, setQuickViewProduct] = useState(null);

  const { data: rawProducts } = useQuery({
    queryKey: ['wishlistProducts'],
    queryFn: async () => {
      const res = await get('/products?limit=100');
      return res?.data || [];
    },
    staleTime: 30000,
  });

  const wishlistedProducts = useMemo(() => {
    if (!rawProducts) return [];
    return rawProducts
      .filter((p) => wishlistSet.has(p._id) || wishlistSet.has(p.id) || wishlistSet.has(p.slug))
      .map((p) => {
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
          categoryLabel: p.category?.name || 'Footwear',
          price: p.salePrice || p.finalPrice || p.price,
          originalPrice: p.compareAtPrice || p.originalPrice || (p.discountPercent > 0 ? p.price : null),
          images: p.images || [],
          image: p.images?.[0]?.url || p.image || '/images/hero-fashion-rack.jpg',
          rating: p.rating || 4.8,
          reviewsCount: p.reviewsCount || 12,
          inStock: p.totalStock > 0 || rawVariants.some((v) => v.stock > 0),
          variants: rawVariants,
          colors: derivedColors,
          sizes: derivedSizes.length > 0 ? derivedSizes : ['Standard'],
        };
      });
  }, [rawProducts, wishlistSet]);

  const handleMoveAllToBag = () => {
    wishlistedProducts.forEach((product) => {
      const primaryVariant = product.variants?.find((v) => v.stock > 0) || product.variants?.[0];
      dispatch(
        addToCart({
          product,
          selectedSize: primaryVariant?.size || product.sizes?.[0] || 'Standard',
          selectedColor: primaryVariant?.color?.name || product.colors?.[0]?.name || 'Standard',
          selectedVariantId: primaryVariant?._id,
          quantity: 1,
        })
      );
    });
    toast.success('All wishlisted items moved to your shopping bag!');
  };

  return (
    <div className="min-h-screen bg-[#faf7f2] pb-16">
      {/* Breadcrumbs */}
      <div className="border-b border-gray-200/80 bg-white shadow-2xs">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 py-3.5">
          <nav className="flex items-center gap-1.5 text-xs text-[#708077]">
            <Link to="/" className="hover:text-[#0b3b2c] transition-colors">
              Home
            </Link>
            <ChevronRight className="h-3.5 w-3.5" />
            <Link to="/shop" className="hover:text-[#0b3b2c] transition-colors">
              Shop
            </Link>
            <ChevronRight className="h-3.5 w-3.5" />
            <span className="font-semibold text-[#0b3b2c]">My Wishlist</span>
          </nav>
        </div>
      </div>

      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 pt-8 sm:pt-12">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-gray-200/80 pb-5">
          <div>
            <h1 className="font-serif text-3xl sm:text-4xl font-bold text-[#14211d]">
              Saved Wishlist
            </h1>
            <p className="text-xs sm:text-sm text-[#596b63] mt-1">
              Your favorite silhouettes and curated pieces saved for later.
            </p>
          </div>

          {wishlistedProducts.length > 0 && (
            <button
              type="button"
              onClick={handleMoveAllToBag}
              className="inline-flex items-center gap-2 rounded-full bg-[#0b3b2c] hover:bg-[#124e3b] px-6 py-2.5 text-xs font-bold text-white shadow-sm transition-all"
            >
              <ShoppingBag className="h-4 w-4" />
              <span>Move All to Bag</span>
            </button>
          )}
        </div>

        {wishlistedProducts.length > 0 ? (
          <div className="pt-8">
            <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-4 gap-4 sm:gap-6">
              {wishlistedProducts.map((product) => (
                <ProductCard
                  key={product.id}
                  product={product}
                  onQuickView={(p) => setQuickViewProduct(p)}
                />
              ))}
            </div>
          </div>
        ) : (
          <motion.div
            initial={{ opacity: 0, y: 15 }}
            animate={{ opacity: 1, y: 0 }}
            className="rounded-3xl bg-white p-12 sm:p-16 text-center shadow-xs border border-gray-100 max-w-xl mx-auto my-12 space-y-5"
          >
            <div className="mx-auto flex h-20 w-20 items-center justify-center rounded-3xl bg-rose-50 text-rose-500">
              <Heart className="h-10 w-10 fill-rose-500" />
            </div>
            <div className="space-y-2">
              <h2 className="font-serif text-2xl sm:text-3xl font-bold text-[#14211d]">
                Your Wishlist is Empty
              </h2>
              <p className="text-xs sm:text-sm text-[#596b63] max-w-md mx-auto">
                Explore our catalog and click the heart icon on any product to save it to your
                personal collection.
              </p>
            </div>
            <div className="pt-2">
              <Link
                to="/shop"
                className="inline-flex items-center gap-2 rounded-full bg-[#0b3b2c] hover:bg-[#124e3b] px-7 py-3.5 text-xs sm:text-sm font-bold text-white shadow-md transition-all hover:scale-103"
              >
                <span>Discover Products</span>
                <ArrowRight className="h-4 w-4" />
              </Link>
            </div>
          </motion.div>
        )}
      </div>

      {quickViewProduct && (
        <QuickViewModal
          product={quickViewProduct}
          onClose={() => setQuickViewProduct(null)}
        />
      )}
    </div>
  );
}
