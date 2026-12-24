import { useRef } from 'react';
import { Link } from 'react-router-dom';
import { useDispatch } from 'react-redux';
import { ChevronLeft, ChevronRight, Heart, Star } from 'lucide-react';
import { motion } from 'framer-motion';
import { useQuery } from '@tanstack/react-query';
import { toast } from 'sonner';
import { get } from '@/lib/api';
import { imageUrl, money } from '@/lib/format';
import { addToCart } from '@/features/cart/cartSlice';
import { useWishlist } from '@/features/shop/hooks';
import TiltCard3D from '@/components/motion/TiltCard3D';
import { ScrollReveal } from '@/components/motion/ScrollReveal';

export default function BestSellersSection() {
  const dispatch = useDispatch();
  const { has: hasWishlist, toggle: toggleWishlistAction } = useWishlist();
  const scrollRef = useRef(null);

  const { data: resData, isLoading } = useQuery({
    queryKey: ['best-sellers-home'],
    queryFn: async () => {
      try {
        const popularRes = await get('/products', { params: { limit: 12, sort: 'popular' } });
        const popularItems = popularRes?.data || [];
        if (popularItems.length >= 6) {
          return popularItems;
        }

        const fallbackRes = await get('/products', { params: { limit: 12, sort: 'rating' } });
        const fallbackItems = fallbackRes?.data || [];
        const combined = [...popularItems];
        const seen = new Set(popularItems.map((p) => p._id || p.id));
        for (const item of fallbackItems) {
          if (!seen.has(item._id || item.id)) {
            seen.add(item._id || item.id);
            combined.push(item);
          }
          if (combined.length >= 12) break;
        }
        return combined;
      } catch {
        return [];
      }
    },
  });

  const products = resData || [];

  const handleScroll = (direction) => {
    if (scrollRef.current) {
      const scrollAmount = direction === 'left' ? -320 : 320;
      scrollRef.current.scrollBy({ left: scrollAmount, behavior: 'smooth' });
    }
  };

  const handleAddToCart = (product) => {
    const prodId = product._id || product.id;
    const primaryVariant = product.variants?.[0];
    if (!primaryVariant || !primaryVariant._id) {
      toast.error('Please view product details to select size and color');
      return;
    }
    const size = product.sizes?.[0] || primaryVariant.size || 'Standard';
    const color =
      product.colors?.[0]?.name ||
      product.colors?.[0] ||
      primaryVariant.color?.name ||
      primaryVariant.color ||
      'Standard';
    const priceToUse = product.finalPrice || product.salePrice || product.price;

    const imgSrc = imageUrl(product.images?.[0]?.url || product.image);

    dispatch(
      addToCart({
        product: {
          ...product,
          id: prodId,
          _id: prodId,
          image: imgSrc,
          price: priceToUse,
        },
        selectedSize: size,
        selectedColor: color,
        selectedVariantId: primaryVariant._id,
        quantity: 1,
      })
    );
    toast.success(`Added ${product.name} to cart!`);
  };

  if (!isLoading && products.length === 0) {
    return null;
  }

  return (
    <section className="bg-[#faf7f2] py-16 sm:py-20 border-b border-[#e8ded0]">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        {/* Section Header */}
        <ScrollReveal className="flex items-center justify-between mb-8 sm:mb-12">
          <div>
            <div className="flex items-center gap-3 mb-1.5">
              <span className="text-[11px] font-bold uppercase tracking-[0.2em] text-[#596b63]">
                FEATURED PRODUCTS
              </span>
              <span className="h-px w-14 bg-[#c4b5a3]" />
            </div>
            <h2 className="font-serif text-2xl sm:text-3xl lg:text-4xl font-bold tracking-tight text-[#14211d]">
              Best Sellers
            </h2>
            <p className="mt-1 text-xs sm:text-sm text-[#708077]">
              Loved by thousands. Handpicked for you.
            </p>
          </div>

          {/* Carousel Arrows */}
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => handleScroll('left')}
              aria-label="Previous products"
              className="p-2 rounded-full border border-gray-300 bg-white hover:bg-[#0b3b2c] hover:text-white hover:border-[#0b3b2c] text-[#14211d] shadow-2xs hover:scale-105 active:scale-95 transition-all cursor-pointer"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => handleScroll('right')}
              aria-label="Next products"
              className="p-2 rounded-full border border-gray-300 bg-white hover:bg-[#0b3b2c] hover:text-white hover:border-[#0b3b2c] text-[#14211d] shadow-2xs hover:scale-105 active:scale-95 transition-all cursor-pointer"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>
        </ScrollReveal>

        {/* 6 Products Grid */}
        <div
          ref={scrollRef}
          className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-4 sm:gap-5 overflow-x-auto scroll-smooth pb-2 sm:pb-0"
        >
          {isLoading &&
            Array.from({ length: 6 }).map((_, i) => (
              <div
                key={i}
                className="flex flex-col rounded-2xl bg-white p-3 shadow-xs border border-[#e8ded0] animate-pulse"
              >
                <div className="aspect-square w-full rounded-xl bg-[#ede8e1]" />
                <div className="mt-3 space-y-2">
                  <div className="h-3.5 w-3/4 rounded bg-[#ede8e1]" />
                  <div className="h-4 w-1/2 rounded bg-[#ede8e1]" />
                  <div className="h-8 w-full rounded-lg bg-[#ede8e1]" />
                </div>
              </div>
            ))}
          {!isLoading && products.map((product) => {
            const prodKey = product._id || product.id;
            const isLiked = hasWishlist(prodKey);
            const imgSrc = imageUrl(product.images?.[0]?.url || product.image);
            const colorsList = product.colors?.length
              ? product.colors
              : Array.from(
                  new Map(
                    (product.variants || [])
                      .filter((v) => v.color?.name || v.color)
                      .map((v) => {
                        const name = v.color?.name || v.color;
                        const hex = v.color?.hex || '#14211d';
                        return [name, { name, hex }];
                      })
                  ).values()
                );
            const productUrl = `/product/${product.slug || product.id}`;
            const currentPrice = product.finalPrice || product.salePrice || product.price;
            const hasDiscount =
              product.discountPercent > 0 ||
              (product.salePrice && product.salePrice < product.price);

            return (
              <TiltCard3D
                key={prodKey}
                maxTilt={7}
                scaleOnHover={1.022}
                glareColor="rgba(255, 171, 105, 0.18)"
                className="group flex flex-col rounded-2xl bg-white p-3 shadow-xs hover:shadow-2xl hover:shadow-[#0b3b2c]/12 border border-[#e8ded0] hover:border-[#0b3b2c]/25 transition-all duration-300"
              >
                {/* Product Image Box */}
                <div className="relative aspect-square w-full overflow-hidden rounded-xl bg-[#f8f6f0] p-3 flex items-center justify-center">
                  <Link
                    to={productUrl}
                    className="block w-full h-full flex items-center justify-center cursor-pointer"
                  >
                    <img
                      src={imgSrc}
                      alt={product.name}
                      className="h-full w-full object-contain object-center group-hover:scale-108 transition-transform duration-500"
                      loading="lazy"
                      onError={(e) => {
                        e.currentTarget.src = '/images/hero-fashion-rack.jpg';
                      }}
                    />
                  </Link>

                  {/* Hover "View Details" pill */}
                  <Link
                    to={productUrl}
                    className="absolute inset-x-3 bottom-2.5 z-10 hidden sm:flex items-center justify-center rounded-lg bg-white/95 backdrop-blur-xs py-1.5 px-2 text-[10px] font-bold text-[#14211d] shadow-sm opacity-0 translate-y-1 group-hover:opacity-100 group-hover:translate-y-0 hover:bg-[#0b3b2c] hover:text-white transition-all cursor-pointer"
                  >
                    View Details
                  </Link>

                  {/* Badge */}
                  {(product.badge || (product.soldCount && product.soldCount > 0) || product.isBestSeller) && (
                    <span className="pointer-events-none absolute top-2.5 left-2.5 rounded-full bg-[#0b3b2c] px-2 py-0.5 text-[9px] font-bold uppercase tracking-wider text-white shadow-xs">
                      {product.badge || 'Best Seller'}
                    </span>
                  )}

                  {/* Wishlist Heart Icon */}
                  <button
                    type="button"
                    onClick={(e) => {
                      e.preventDefault();
                      e.stopPropagation();
                      toggleWishlistAction(prodKey);
                    }}
                    aria-label="Add to wishlist"
                    className="absolute top-2.5 right-2.5 p-1.5 rounded-full bg-white/80 hover:bg-white text-gray-400 hover:text-rose-500 shadow-2xs transition-colors cursor-pointer z-10"
                  >
                    <Heart
                      className={`h-3.5 w-3.5 ${isLiked ? 'fill-rose-500 text-rose-500' : ''}`}
                    />
                  </button>
                </div>

                {/* Details */}
                <div className="mt-3 flex flex-col flex-1 justify-between">
                  <div>
                    <Link
                      to={productUrl}
                      className="block hover:text-[#0b3b2c] transition-colors cursor-pointer"
                    >
                      <h3 className="text-xs sm:text-[13px] font-bold text-[#14211d] line-clamp-1 hover:underline">
                        {product.name}
                      </h3>
                    </Link>
                    <div className="mt-1 flex items-baseline gap-1.5 font-serif text-sm sm:text-base font-bold text-[#14211d]">
                      <span>{money(currentPrice)}</span>
                      {hasDiscount && (
                        <span className="text-[11px] text-gray-400 line-through font-normal">
                          {money(product.price)}
                        </span>
                      )}
                    </div>

                    {/* Star Rating */}
                    <div className="mt-1.5 flex items-center gap-1 text-[11px] text-amber-500">
                      <Star className="h-3 w-3 fill-amber-400" />
                      <span className="font-semibold text-[#14211d]">
                        {product.ratingAverage || product.rating || 4.8}
                      </span>
                      <span className="text-[#8a9c94] text-[10px]">
                        ({product.ratingCount || product.reviewsCount || product.reviews || 84})
                      </span>
                    </div>

                    {/* Color Swatch Dots */}
                    {colorsList.length > 0 && (
                      <div className="mt-2 flex items-center gap-1.5">
                        {colorsList.slice(0, 4).map((color, cIdx) => {
                          const hex = typeof color === 'string' ? color : color?.hex || '#14211d';
                          return (
                            <span
                              key={cIdx}
                              className="h-2.5 w-2.5 rounded-full border border-gray-300 shadow-2xs"
                              style={{ backgroundColor: hex }}
                            />
                          );
                        })}
                      </div>
                    )}
                  </div>

                  {/* Add to Cart Button */}
                  <motion.button
                    whileTap={{ scale: 0.96 }}
                    type="button"
                    onClick={() => handleAddToCart(product)}
                    className="btn-shine mt-3 w-full py-2 rounded-lg text-xs font-semibold transition-all bg-[#0b3b2c] text-white hover:bg-[#124e3b] cursor-pointer"
                  >
                    Add to Cart
                  </motion.button>
                </div>
              </TiltCard3D>
            );
          })}
        </div>
      </div>
    </section>
  );
}
