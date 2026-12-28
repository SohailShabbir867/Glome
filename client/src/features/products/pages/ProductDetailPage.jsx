import { useState, useMemo, useEffect, useRef } from 'react';
import { useParams, useSearchParams, Link } from 'react-router-dom';
import { useDispatch } from 'react-redux';
import {
  ChevronRight,
  Star,
  ShoppingBag,
  Heart,
  Truck,
  RotateCcw,
  ShieldCheck,
  Check,
  ChevronDown,
  ZoomIn,
} from 'lucide-react';
import { useQuery } from '@tanstack/react-query';
import { motion } from 'framer-motion';
import { get } from '@/lib/api';
import ProductCard from '@/features/shop/components/ProductCard';
import QuickViewModal from '@/features/shop/components/QuickViewModal';
import { addToCart, MAX_QTY } from '@/features/cart/cartSlice';
import { useWishlist } from '@/features/shop/hooks';
import { imageUrl, money } from '@/lib/format';
import VariantPicker from '@/features/shop/components/VariantPicker';
import { galleryFor, firstOption, isAvailable, matchVariant, selectedPrice, storeProduct } from '@/features/shop/utils/storeProduct';

export default function ProductDetailPage() {
  const { slug } = useParams();
  // Only restore an ID that belongs to the product currently being viewed.
  const [params, setParams] = useSearchParams();
  const requestedVariant = params.get('variant');
  const dispatch = useDispatch();

  // Missing products and interrupted requests need different recovery paths.
  const { data: serverProduct, isLoading, error, refetch } = useQuery({
    queryKey: ['product', slug],
    queryFn: async () => (await get('/products/' + encodeURIComponent(slug))).data,
    retry: (count, err) => err.response?.status !== 404 && count < 1,
    enabled: Boolean(slug),
  });

  // Preserve the photo-to-colour links from the catalogue for the entire product view.
  const product = useMemo(() => {
    if (!serverProduct) return null;
    return storeProduct(serverProduct);
  }, [serverProduct]);

  const prodId = product?._id || product?.id;
  const { has: hasWishlist, toggle: toggleWishlistAction } = useWishlist();
  const isWishlisted = hasWishlist(prodId);

  // Local interaction states
  const [activeImage, setActiveImage] = useState(product?.image);
  // Keep a single mobile purchase action visible and leave related products and footer links clear.
  const detailsRef = useRef(null);
  const buyRef = useRef(null);
  const [showBar, setShowBar] = useState(false);
  useEffect(() => {
    const details = detailsRef.current;
    const buy = buyRef.current;
    if (!details || !buy || typeof IntersectionObserver === 'undefined') return undefined;
    let inProduct = false;
    let inBuy = false;
    const observer = new IntersectionObserver((entries) => {
      for (const entry of entries) {
        if (entry.target === details) inProduct = entry.isIntersecting;
        if (entry.target === buy) inBuy = entry.isIntersecting;
      }
      setShowBar(inProduct && !inBuy);
    }, { rootMargin: '-64px 0px 0px' });
    observer.observe(details);
    observer.observe(buy);
    return () => observer.disconnect();
  }, [prodId]);
  const [quantity, setQuantity] = useState(1);
  const [justAdded, setJustAdded] = useState(false);
  const [activeAccordion, setActiveAccordion] = useState('details');
  const [quickViewProd, setQuickViewProd] = useState(null);

  // Cursor detailing zoom states
  const [isZoomed, setIsZoomed] = useState(false);
  const [zoomPos, setZoomPos] = useState({ x: 50, y: 50 });

  const handleMouseMove = (e) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const x = Math.max(0, Math.min(100, ((e.clientX - rect.left) / rect.width) * 100));
    const y = Math.max(0, Math.min(100, ((e.clientY - rect.top) / rect.height) * 100));
    setZoomPos({ x, y });
  };

  // Make zoom explicit so tapping a gallery photo never leaves a hover magnification behind.
  const [failedImages, setFailedImages] = useState([]);
  const markFailed = (src) => setFailedImages((prev) => [...prev, src]);

  // Sync state when product changes
  useEffect(() => {
    if (product) {
      setActiveImage(null);
      setFailedImages([]);
      setJustAdded(false);
      setQuickViewProd(null);
      setQuantity(1);
      setIsZoomed(false);
      setZoomPos({ x: 50, y: 50 });
    }
  }, [product]);

  // Related products from dedicated endpoint (CL-022) with graceful fallback
  const { data: rawRelated } = useQuery({
    queryKey: ['relatedProducts', slug],
    queryFn: async () => {
      try {
        const res = await get(`/products/${encodeURIComponent(slug)}/related`);
        if (Array.isArray(res?.data) && res.data.length > 0) {
          return res.data;
        }
        const fallback = await get('/products', { params: { limit: 8 } });
        return fallback?.data || [];
      } catch {
        return [];
      }
    },
    enabled: Boolean(slug),
  });

  // Related items use the same prices, pictures and options as the main catalogue.
  const relatedProducts = (rawRelated || []).filter((item) => item.slug !== slug).slice(0, 4).map(storeProduct);

  if (isLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center p-6 text-center">
        <div className="flex flex-col items-center gap-3">
          <div className="h-8 w-8 animate-spin rounded-full border-2 border-[#0b3b2c] border-t-transparent" />
          <p className="text-xs text-[#708077]">Loading product details...</p>
        </div>
      </div>
    );
  }

  if (!product && error && error.response?.status !== 404) {
    return (
      <div className="grid min-h-[50vh] place-content-center gap-4 p-6 text-center" role="alert">
        <p>We couldn’t load this product.</p>
        <button className="rounded-full bg-forest px-6 py-3 text-sm text-white" onClick={() => refetch()}>Try again</button>
      </div>
    );
  }

  if (!product) {
    return (
      <div className="min-h-screen flex items-center justify-center p-6 text-center">
        <div>
          <h2 className="font-serif text-2xl font-bold text-[#14211d]">Product Not Found</h2>
          <Link
            to="/shop"
            className="mt-4 inline-block rounded-full bg-[#0b3b2c] text-white px-6 py-2.5 text-xs font-semibold"
          >
            Back to Collection
          </Link>
        </div>
      </div>
    );
  }

  // The URL is the selection. Sharing or reloading preserves the chosen size, color and price.
  const selected = product.variants.find((v) => v._id === requestedVariant) || firstOption(product) || product.variants[0];
  const selectedColor = selected?.color.name || '';
  const selectedSize = selected?.size || '';
  const pick = (variant) => {
    if (!variant?._id) return;
    const next = new URLSearchParams(params);
    next.set('variant', variant._id);
    setParams(next, { replace: true, preventScrollReset: true });
    setIsZoomed(false);
    setActiveImage(null);
    setJustAdded(false);
  };

  // If the selected photo fails, fall back to another photo of the same product.
  const galleryImages = galleryFor(product, selectedColor).map(imageUrl).filter((src) => !failedImages.includes(src));

  const currentImage = galleryImages.includes(activeImage) ? activeImage : galleryImages[0];

  // Never fall back to another variant. Variant overrides also change the crossed-out price.
  const matchedVariant = matchVariant(product, selectedColor, selectedSize);
  const isSelectedInStock = Boolean(matchedVariant);
  const displayed = matchedVariant || product.variants.find((v) => v.size === selectedSize && v.color.name === selectedColor);
  const price = selectedPrice(product, displayed);
  const originalPrice = product.discountPercent > 0 ? displayed?.priceOverride ?? serverProduct.price : null;
  const availableSizes = product.variants.filter((v) => v.color.name === selectedColor && isAvailable(v)).map((v) => v.size);

  const handleAddToCart = () => {
    if (!isSelectedInStock) return;
    dispatch(
      addToCart({
        product: { ...product, image: currentImage },
        selectedSize: matchedVariant?.size || selectedSize,
        selectedColor: matchedVariant?.color?.name || selectedColor,
        selectedVariantId: matchedVariant?._id,
        quantity,
      })
    );
    setJustAdded(true);
    setTimeout(() => setJustAdded(false), 1600);
  };

  const handleToggleWishlist = () => {
    if (prodId) toggleWishlistAction(prodId);
  };

  return (
    <div className="min-h-dvh bg-[#faf7f2] pb-28 sm:pb-16">
      {/* 1. Breadcrumbs */}
      <div className="border-b border-gray-200/80 bg-white shadow-2xs">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 py-3.5">
          <nav aria-label="Breadcrumb" className="flex flex-wrap items-center gap-x-1.5 gap-y-1 text-xs text-[#708077]">
            <Link to="/" className="hover:text-[#0b3b2c] transition-colors">
              Home
            </Link>
            <ChevronRight className="h-3.5 w-3.5 shrink-0" />
            <Link to="/shop" className="hover:text-[#0b3b2c] transition-colors">
              Shop
            </Link>
            <ChevronRight className="h-3.5 w-3.5 shrink-0" />
            <Link
              to={product.categorySlug ? `/shop?category=${product.categorySlug}` : '/shop'}
              className="hover:text-[#0b3b2c] transition-colors"
            >
              {product.categoryLabel || 'Collection'}
            </Link>
            <ChevronRight className="h-3.5 w-3.5 shrink-0" />
            <span className="min-w-0 break-words font-semibold text-[#0b3b2c]">{product.name}</span>
          </nav>
        </div>
      </div>

      {/* 2. Main Product Showcase */}
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 pt-8 sm:pt-12">
        <div ref={detailsRef} className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-14 items-start">
          {/* Left Column: Image Gallery (7 cols) */}
          <div className="lg:col-span-7 flex flex-col-reverse sm:flex-row gap-4 sm:gap-6">
            {/* Thumbnails Column */}
            {galleryImages.length > 1 && (
              <div className="flex sm:flex-col gap-3 shrink-0 overflow-x-auto sm:overflow-visible pb-2 sm:pb-0">
                {galleryImages.map((img, idx) => {
                  const isActive = currentImage === img;
                  return (
                    <button
                      key={img + idx}
                      type="button"
                      onClick={() => {
                        setActiveImage(img);
                        setIsZoomed(false);
                      }}
                      className={`relative h-20 w-20 sm:h-24 sm:w-24 shrink-0 overflow-hidden rounded-2xl border-2 transition-all ${
                        isActive
                          ? 'border-[#0b3b2c] ring-2 ring-[#0b3b2c]/20 scale-103'
                          : 'border-transparent opacity-75 hover:opacity-100 hover:border-gray-300'
                      }`}
                    >
                      <img
                        src={img}
                        alt={`${product.name} thumbnail ${idx + 1}`}
                        className="h-full w-full object-cover"
                        onError={() => markFailed(img)}
                      />
                    </button>
                  );
                })}
              </div>
            )}

            {/* Main Stage Image with Interactive Cursor Detailing Zoom */}
            <div
              className="relative sm:flex-1 aspect-square sm:aspect-4/5 w-full overflow-hidden rounded-3xl bg-white shadow-sm border border-gray-100/90 cursor-crosshair sm:cursor-zoom-in select-none group"
            >
              <button type="button" className="absolute inset-0 size-full" aria-label="Zoom product image" aria-pressed={isZoomed} disabled={!currentImage}
                onClick={() => setIsZoomed(!isZoomed)} onMouseMove={isZoomed ? handleMouseMove : undefined}
                onMouseLeave={() => setZoomPos({ x: 50, y: 50 })}>
                {!currentImage ? (
                  <span className="text-sm text-ink-muted">Photo unavailable</span>
                ) : <img src={currentImage} alt={[product.name, selectedColor].join(' — ')} onError={() => markFailed(currentImage)}
                  style={{ transformOrigin: zoomPos.x + '% ' + zoomPos.y + '%', transform: isZoomed ? 'scale(2)' : 'scale(1)' }}
                  className="size-full object-contain transition-transform duration-300" />}
              </button>

              {/* Badge */}
              {product.badge && (
                <span className="absolute top-4 left-4 z-10 rounded-full bg-[#0b3b2c] px-3.5 py-1 text-[11px] font-extrabold uppercase tracking-wider text-white shadow-sm pointer-events-none">
                  {product.badge}
                </span>
              )}

              {/* Floating Wishlist Button */}
              <button
                type="button"
                onClick={handleToggleWishlist}
                aria-label="Wishlist"
                className="absolute top-3.5 right-3.5 sm:top-4 sm:right-4 z-10 flex size-11 sm:size-10 items-center justify-center rounded-full bg-white/90 backdrop-blur-xs text-[#14211d] shadow-md hover:scale-110 active:scale-95 transition-all pointer-events-auto"
              >
                <Heart
                  className={`h-5 w-5 ${
                    isWishlisted ? 'fill-rose-500 text-rose-500' : 'text-gray-600'
                  }`}
                />
              </button>

              {/* Detailing Zoom Hint Pill */}
              <div
                className={`absolute bottom-4 left-4 z-10 flex items-center gap-1.5 rounded-full bg-black/65 backdrop-blur-md px-3.5 py-1.5 text-[11px] font-medium tracking-wide text-white transition-opacity duration-300 pointer-events-none ${
                  isZoomed || !currentImage ? 'opacity-0' : 'opacity-90'
                }`}
              >
                <ZoomIn className="h-3.5 w-3.5 text-white/90" />
                <span>Zoom image</span>
              </div>
            </div>
          </div>

          {/* Right Column: Purchasing Info (5 cols) */}
          <div className="lg:col-span-5 space-y-6">
            {/* Header: Brand & Rating */}
            <div className="space-y-2">
              <div className="flex items-center justify-between text-xs text-[#708077]">
                <span className="font-bold uppercase tracking-widest text-[#0b3b2c]">
                  {product.brand}
                </span>
                {product.reviewsCount > 0 && <div className="flex items-center gap-1.5">
                  <div className="flex items-center text-amber-400">
                    <Star className="h-4 w-4 fill-current" />
                  </div>
                  <span className="font-bold text-[#14211d]">{product.rating}</span>
                  <span>({product.reviewsCount} reviews)</span>
                </div>}
              </div>

              <h1 className="font-serif text-2xl sm:text-3xl lg:text-4xl font-bold tracking-tight text-[#14211d] leading-tight">
                {product.name}
              </h1>

              {/* Pricing */}
              <div className="flex items-baseline gap-3 pt-1">
                <span className="text-3xl font-extrabold text-[#0b3b2c]">
                  {money(price)}
                </span>
                {originalPrice && (
                  <span className="text-base text-gray-400 line-through">
                    {money(originalPrice)}
                  </span>
                )}
                {product.discount && (
                  <span className="rounded-full bg-[#cf7a3a] px-3 py-0.5 text-xs font-bold text-white shadow-2xs">
                    {product.discount}
                  </span>
                )}
              </div>
            </div>

            {/* Description */}
            <p className="text-sm text-[#596b63] leading-relaxed">
              {product.description}
            </p>

            {/* Share exact in-stock combinations with Quick View. Keep the chosen size when possible. */}
            {/* Retain the current size when available, including on swatch changes. */}
            <VariantPicker product={product} color={selectedColor} size={selectedSize}
              onSize={(size) => pick(matchVariant(product, selectedColor, size))}
              onColor={(color) => pick(matchVariant(product, color, selectedSize) || firstOption(product, color) ||
                product.variants.find((v) => v.color.name === color))} />

            {/* Quantity & CTA Buttons */}
            <div className="space-y-3 pt-3">
              <div className="flex flex-wrap items-center gap-3">
                {/* Quantity Box */}
                <div className="flex items-center rounded-2xl border border-gray-200 bg-white p-1.5 shadow-2xs">
                  <button
                    type="button"
                    disabled={quantity <= 1} aria-label="Decrease quantity" onClick={() => setQuantity(Math.max(1, quantity - 1))}
                    className="size-11 sm:size-8 rounded-xl hover:bg-gray-100 text-[#14211d] font-bold flex items-center justify-center transition-colors"
                  >
                    -
                  </button>
                  <span className="w-9 text-center text-xs font-bold text-[#14211d]">
                    {quantity}
                  </span>
                  <button
                    type="button"
                    disabled={quantity >= MAX_QTY || !isSelectedInStock}
                    onClick={() => setQuantity(Math.min(MAX_QTY, quantity + 1))}
                    aria-label="Increase quantity"
                    className="size-11 sm:size-8 rounded-xl hover:bg-gray-100 disabled:opacity-40 text-[#14211d] font-bold flex items-center justify-center transition-colors cursor-pointer"
                  >
                    +
                  </button>
                </div>

                {/* The inline button takes over from the fixed bar when it scrolls into view. */}
                <button ref={buyRef}
                  type="button"
                  disabled={!isSelectedInStock}
                  onClick={handleAddToCart}
                  className={`min-w-44 flex-1 flex items-center justify-center gap-2 rounded-full py-4 px-3 text-xs sm:text-sm font-bold text-white shadow-md transition-all active:scale-98 disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer ${
                    justAdded
                      ? 'bg-emerald-600'
                      : !isSelectedInStock
                        ? 'bg-gray-400'
                        : 'bg-[#0b3b2c] hover:bg-[#124e3b]'
                  }`}
                >
                  {justAdded ? (
                    <>
                      <Check className="h-4 w-4" />
                      <span>Added to Shopping Bag!</span>
                    </>
                  ) : !isSelectedInStock ? (
                    <span>Out of Stock</span>
                  ) : (
                    <>
                      <ShoppingBag className="h-4 w-4" />
                      <span>Add to Bag • {money(price * quantity)}</span>
                    </>
                  )}
                </button>
              </div>

              {/* View Cart Pill button if just added */}
              {justAdded && (
                <motion.div
                  initial={{ opacity: 0, y: -8 }}
                  animate={{ opacity: 1, y: 0 }}
                  className="flex items-center justify-between rounded-2xl bg-emerald-50 border border-emerald-200 p-3 text-xs text-emerald-900"
                >
                  <span>Item added to your shopping bag!</span>
                  <Link
                    to="/cart"
                    className="font-bold underline text-emerald-950 hover:text-[#0b3b2c]"
                  >
                    View Bag &amp; Checkout &rarr;
                  </Link>
                </motion.div>
              )}
            </div>

            {/* Perks Strip */}
            <div className="grid grid-cols-3 gap-2 pt-4 border-t border-gray-100 text-[11px] text-[#596b63] text-center">
              <div className="flex flex-col items-center gap-1">
                <Truck className="h-4 w-4 text-[#0b3b2c]" />
                <Link to="/shipping">Delivery info</Link>
              </div>
              <div className="flex flex-col items-center gap-1">
                <RotateCcw className="h-4 w-4 text-[#0b3b2c]" />
                <Link to="/returns">Return policy</Link>
              </div>
              <div className="flex flex-col items-center gap-1">
                <ShieldCheck className="h-4 w-4 text-[#0b3b2c]" />
                <span>Secure checkout</span>
              </div>
            </div>

            {/* Collapsible Accordions (Product Details, Shipping, Reviews) */}
            <div className="pt-4 border-t border-gray-100 space-y-3">
              {/* 1. Product Details */}
              <div className="rounded-2xl border border-gray-200/80 bg-white overflow-hidden">
                <button
                  type="button"
                  onClick={() =>
                    setActiveAccordion(activeAccordion === 'details' ? '' : 'details')
                  }
                  className="w-full flex items-center justify-between p-4 text-xs font-bold text-[#14211d] text-left"
                >
                  <span>Product Details &amp; Materials</span>
                  <ChevronDown
                    className={`h-4 w-4 text-gray-500 transition-transform ${
                      activeAccordion === 'details' ? 'rotate-180' : ''
                    }`}
                  />
                </button>
                {activeAccordion === 'details' && (
                  <div className="px-4 pb-4 pt-1 text-xs text-[#596b63] space-y-2 border-t border-gray-100">
                    {/* Product-specific attributes replace garment copy on shoes and accessories. */}
                    <dl className="space-y-2 pt-2">
                      <div className="flex justify-between gap-3"><dt>Category</dt><dd>{product.categoryLabel}</dd></div>
                      {Object.entries(product.specifications || {}).map(([key, value]) => (
                        <div key={key} className="flex justify-between gap-3"><dt>{key}</dt><dd className="break-words text-right">{value}</dd></div>
                      ))}
                    </dl>
                  </div>
                )}
              </div>

              {/* 2. Size Guide */}
              <div className="rounded-2xl border border-gray-200/80 bg-white overflow-hidden">
                <button
                  type="button"
                  onClick={() =>
                    setActiveAccordion(activeAccordion === 'size' ? '' : 'size')
                  }
                  className="w-full flex items-center justify-between p-4 text-xs font-bold text-[#14211d] text-left"
                >
                  <span>Available sizes and fit</span>
                  <ChevronDown
                    className={`h-4 w-4 text-gray-500 transition-transform ${
                      activeAccordion === 'size' ? 'rotate-180' : ''
                    }`}
                  />
                </button>
                {activeAccordion === 'size' && (
                  <div className="px-4 pb-4 pt-1 text-xs text-[#596b63] space-y-2 border-t border-gray-100">
                    {/* List only sizes offered for this colour, including one-size accessories. */}
                    <p className="pt-2">{selectedColor} &middot; {availableSizes.join(', ') || 'Sold out'}</p>
                    {product.specifications?.Fit && <p>{product.specifications.Fit}</p>}
                  </div>
                )}
              </div>

              {/* 3. Shipping & Returns */}
              <div className="rounded-2xl border border-gray-200/80 bg-white overflow-hidden">
                <button
                  type="button"
                  onClick={() =>
                    setActiveAccordion(activeAccordion === 'shipping' ? '' : 'shipping')
                  }
                  className="w-full flex items-center justify-between p-4 text-xs font-bold text-[#14211d] text-left"
                >
                  <span>Shipping &amp; Hassle-Free Returns</span>
                  <ChevronDown
                    className={`h-4 w-4 text-gray-500 transition-transform ${
                      activeAccordion === 'shipping' ? 'rotate-180' : ''
                    }`}
                  />
                </button>
                {activeAccordion === 'shipping' && (
                  <div className="px-4 pb-4 pt-1 text-xs text-[#596b63] space-y-1.5 border-t border-gray-100">
                    {/* Policy pages stay in sync with checkout as delivery options change. */}
                    <p>Shipping costs are shown at checkout.</p>
                    <div className="flex flex-wrap gap-4 underline">
                      <Link to="/shipping">Shipping and delivery</Link>
                      <Link to="/returns">Return policy</Link>
                    </div>
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>

        {/* 3. Related Products: "You May Also Like" */}
        {relatedProducts.length > 0 && (
          <div className="pt-20 sm:pt-28 space-y-8">
            <div className="flex items-end justify-between border-b border-gray-200/80 pb-4">
              <div>
                <span className="text-xs font-bold uppercase tracking-[0.2em] text-[#0b3b2c]">
                  Curated For You
                </span>
                <h2 className="font-serif text-2xl sm:text-3xl font-bold text-[#14211d] mt-1">
                  You May Also Like
                </h2>
              </div>
              <Link
                to={product.categorySlug ? `/shop?category=${product.categorySlug}` : '/shop'}
                className="text-xs font-bold text-[#0b3b2c] hover:underline"
              >
                View all in {product.categoryLabel || 'Collection'} &rarr;
              </Link>
            </div>

            <div className="grid grid-cols-2 md:grid-cols-4 gap-4 sm:gap-6">
              {relatedProducts.map((relProd) => (
                <ProductCard
                  key={relProd.id}
                  product={relProd}
                  onQuickView={(p) => setQuickViewProd(p)}
                />
              ))}
            </div>
          </div>
        )}
      </div>

      {/* Quick View Modal */}
      {quickViewProd && (
        <QuickViewModal
          product={quickViewProd}
          onClose={() => setQuickViewProd(null)}
        />
      )}

      {/* Hide the sticky action outside the product section. */}
      {showBar && <div className="sm:hidden fixed bottom-0 left-0 right-0 z-40 bg-white/95 backdrop-blur-md border-t border-gray-200/90 px-4 pt-3 pb-safe shadow-[0_-4px_25px_rgba(0,0,0,0.1)] flex items-center justify-between gap-3">
        <div className="flex flex-col min-w-0">
          <span className="text-[10px] uppercase font-bold tracking-wider text-[#708077] truncate">
            {selectedSize} • {selectedColor}
          </span>
          <div className="tabular flex items-baseline gap-1.5">
            <span className="text-base font-extrabold text-[#0b3b2c]">
              {money(price * quantity)}
            </span>
            {originalPrice && (
              <span className="text-xs text-gray-400 line-through">
                {money(originalPrice * quantity)}
              </span>
            )}
          </div>
        </div>

        <button
          type="button"
          disabled={!isSelectedInStock}
          onClick={handleAddToCart}
          className={`flex-1 min-h-11 flex items-center justify-center gap-2 rounded-full py-3 px-5 text-xs font-bold text-white shadow-md transition-all active:scale-98 disabled:opacity-50 cursor-pointer ${
            justAdded ? 'bg-emerald-600' : !isSelectedInStock ? 'bg-gray-400' : 'bg-[#0b3b2c] active:bg-[#124e3b]'
          }`}
        >
          {justAdded ? (
            <>
              <Check className="h-4 w-4" />
              <span>Added to Bag!</span>
            </>
          ) : !isSelectedInStock ? (
            <span>Out of Stock</span>
          ) : (
            <>
              <ShoppingBag className="h-4 w-4" />
              <span>Add to Bag</span>
            </>
          )}
        </button>
      </div>}
    </div>
  );
}
