import { useRef } from 'react';
import { Link } from 'react-router-dom';
import { useDispatch, useSelector } from 'react-redux';
import { ChevronLeft, ChevronRight, Heart, Star, ArrowRight } from 'lucide-react';
import { motion } from 'framer-motion';
import { useQuery } from '@tanstack/react-query';
import { get } from '@/lib/api';
import { money } from '@/lib/format';
import { toggleWishlist, selectWishlist } from '@/features/cart/cartSlice';
import { popularProducts } from '../data/storeData';

export default function TrendingNowSection() {
  const dispatch = useDispatch();
  const wishlist = useSelector(selectWishlist);
  const scrollRef = useRef(null);

  const { data: resData } = useQuery({
    queryKey: ['trending-now-home'],
    queryFn: () => get('/products', { params: { limit: 6, sort: 'rating' } }),
  });

  const products = resData?.data && resData.data.length > 0 ? resData.data : popularProducts;

  const handleScroll = (direction) => {
    if (scrollRef.current) {
      const scrollAmount = direction === 'left' ? -320 : 320;
      scrollRef.current.scrollBy({ left: scrollAmount, behavior: 'smooth' });
    }
  };

  return (
    <section className="bg-white py-16 sm:py-20 border-b border-gray-100">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        {/* Header */}
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-8 sm:mb-12">
          <div>
            <span className="text-[11px] font-bold uppercase tracking-[0.2em] text-[#cf7a3a]">
              TRENDING NOW
            </span>
            <h2 className="font-serif text-2xl sm:text-3xl lg:text-4xl font-bold tracking-tight text-[#14211d] mt-1">
              Popular Right Now
            </h2>
            <p className="mt-1 text-xs sm:text-sm text-[#708077]">
              The styles everyone&apos;s loving.
            </p>
          </div>

          <Link
            to="/shop"
            className="inline-flex items-center gap-1.5 text-xs sm:text-sm font-semibold text-[#14211d] hover:text-[#0b3b2c] transition-colors group cursor-pointer"
          >
            <span>View All</span>
            <ArrowRight className="h-4 w-4 group-hover:translate-x-1 transition-transform" />
          </Link>
        </div>

        {/* Carousel / Grid with Controls */}
        <div className="relative">
          {/* Side arrow controls */}
          <button
            type="button"
            onClick={() => handleScroll('left')}
            aria-label="Previous"
            className="absolute -left-4 top-1/2 -translate-y-1/2 z-10 hidden lg:flex h-9 w-9 items-center justify-center rounded-full bg-white shadow-md border border-gray-200 text-[#14211d] hover:bg-gray-50 hover:scale-105 active:scale-95 transition-all cursor-pointer"
          >
            <ChevronLeft className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={() => handleScroll('right')}
            aria-label="Next"
            className="absolute -right-4 top-1/2 -translate-y-1/2 z-10 hidden lg:flex h-9 w-9 items-center justify-center rounded-full bg-white shadow-md border border-gray-200 text-[#14211d] hover:bg-gray-50 hover:scale-105 active:scale-95 transition-all cursor-pointer"
          >
            <ChevronRight className="h-4 w-4" />
          </button>

          {/* Product Cards Grid */}
          <div
            ref={scrollRef}
            className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-4 sm:gap-5 overflow-x-auto scroll-smooth pb-2 sm:pb-0"
          >
            {products.map((product) => {
              const prodKey = product._id || product.id;
              const isLiked = wishlist?.includes(prodKey);
              const imgSrc = product.images?.[0]?.url || product.image || '/images/hero-fashion-rack.jpg';
              const productUrl = `/product/${product.slug || product.id}`;

              return (
                <motion.div
                  key={prodKey}
                  whileHover={{ y: -5 }}
                  transition={{ type: 'spring', stiffness: 350, damping: 25 }}
                  className="group flex flex-col rounded-2xl bg-white p-3 border border-gray-100 hover:border-[#e8ded0] hover:shadow-lg hover:shadow-black/5 transition-all"
                >
                  {/* Image */}
                  <div className="relative aspect-square w-full overflow-hidden rounded-xl bg-[#faf7f2] p-3 flex items-center justify-center">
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

                    {/* Wishlist */}
                    <button
                      type="button"
                      onClick={(e) => {
                        e.preventDefault();
                        e.stopPropagation();
                        dispatch(toggleWishlist(prodKey));
                      }}
                      aria-label="Wishlist"
                      className="absolute top-2 right-2 p-1.5 rounded-full bg-white/80 hover:bg-white text-gray-400 hover:text-rose-500 shadow-2xs transition-colors cursor-pointer z-10"
                    >
                      <Heart
                        className={`h-3.5 w-3.5 ${isLiked ? 'fill-rose-500 text-rose-500' : ''}`}
                      />
                    </button>
                  </div>

                  {/* Info */}
                  <div className="mt-3 flex flex-col flex-1">
                    <Link
                      to={productUrl}
                      className="block hover:text-[#0b3b2c] transition-colors cursor-pointer"
                    >
                      <h3 className="text-xs sm:text-[13px] font-bold text-[#14211d] line-clamp-1 hover:underline">
                        {product.name}
                      </h3>
                    </Link>
                    <div className="mt-1 font-serif text-sm sm:text-base font-bold text-[#14211d]">
                      {money(product.salePrice || product.price)}
                    </div>

                    <div className="mt-1 flex items-center gap-1 text-[11px] text-amber-500">
                      <Star className="h-3 w-3 fill-amber-400" />
                      <span className="font-semibold text-[#14211d]">{product.rating || 4.7}</span>
                    </div>
                  </div>
                </motion.div>
              );
            })}
          </div>
        </div>
      </div>
    </section>
  );
}
