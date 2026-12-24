import { useState, useEffect, useRef } from 'react';
import { Link } from 'react-router-dom';
import { useDispatch } from 'react-redux';
import { motion, AnimatePresence, useMotionValue, useSpring } from 'framer-motion';
import {
  X,
  ArrowLeft,
  ArrowRight,
  ShoppingBag,
  Check,
  Droplets,
  Wind,
  ShieldCheck,
} from 'lucide-react';
import { toast } from 'sonner';
import { addToCart } from '@/features/cart/cartSlice';
import { money } from '@/lib/format';

const SPEC_ICONS = {
  droplet: Droplets,
  wind: Wind,
  shield: ShieldCheck,
};

export default function ProductFocusModal({
  garments,
  activeIndex,
  onClose,
  onSelectIndex,
  catalogMap,
}) {
  const dispatch = useDispatch();
  const garment = activeIndex !== null ? garments[activeIndex] : null;

  const [selectedSize, setSelectedSize] = useState('L');
  const [view, setView] = useState('front'); // 'front' | 'back'
  const [justAdded, setJustAdded] = useState(false);

  // Interactive drag-to-spin 3D angle
  const spinTarget = useMotionValue(0);
  const spinY = useSpring(spinTarget, { stiffness: 200, damping: 24, mass: 0.7 });
  const dragState = useRef({ active: false, startX: 0, startAngle: 0 });
  const [displayBack, setDisplayBack] = useState(false);

  // Sync garment state whenever activeIndex changes
  useEffect(() => {
    if (!garment) return;
    setSelectedSize(garment.defaultSize || 'L');
    setView('front');
    setDisplayBack(false);
    setJustAdded(false);
    spinTarget.set(0);
  }, [garment, spinTarget]);

  // Swap visible image cleanly as the garment passes edge-on (90°/270°)
  useEffect(() => {
    const unsub = spinY.on('change', (val) => {
      const normalized = ((val % 360) + 360) % 360;
      const showBackNow = normalized > 90 && normalized < 270;
      setDisplayBack((prev) => (prev === showBackNow ? prev : showBackNow));
    });
    return () => unsub();
  }, [spinY]);

  // Keyboard navigation: Escape, ArrowLeft, ArrowRight
  useEffect(() => {
    if (activeIndex === null) return undefined;
    const onKey = (e) => {
      if (e.key === 'Escape') onClose();
      if (e.key === 'ArrowLeft') {
        onSelectIndex((activeIndex - 1 + garments.length) % garments.length);
      }
      if (e.key === 'ArrowRight') {
        onSelectIndex((activeIndex + 1) % garments.length);
      }
    };
    window.addEventListener('keydown', onKey);
    document.body.style.overflow = 'hidden';
    return () => {
      window.removeEventListener('keydown', onKey);
      document.body.style.overflow = '';
    };
  }, [activeIndex, garments.length, onClose, onSelectIndex]);

  const handleToggleView = (nextView) => {
    setView(nextView);
    spinTarget.set(nextView === 'back' ? 180 : 0);
  };

  const handlePointerDown = (e) => {
    dragState.current = {
      active: true,
      startX: e.clientX,
      startAngle: spinTarget.get(),
    };
    e.currentTarget.setPointerCapture?.(e.pointerId);
  };

  const handlePointerMove = (e) => {
    if (!dragState.current.active) return;
    const dx = e.clientX - dragState.current.startX;
    spinTarget.set(dragState.current.startAngle + dx * 0.75);
  };

  const handlePointerUp = () => {
    if (!dragState.current.active) return;
    dragState.current.active = false;
    // Snap softly to front (0) or back (180)
    const raw = spinTarget.get();
    const snapped = Math.round(raw / 180) * 180;
    spinTarget.set(snapped);
    const norm = ((snapped % 360) + 360) % 360;
    setView(norm === 180 ? 'back' : 'front');
  };

  const handleAddToCart = () => {
    if (!garment) return;
    const liveProduct = catalogMap.get(garment.catalogSlug);
    const prodId = liveProduct?._id || liveProduct?.id || garment.id;
    const matchedVariant =
      liveProduct?.variants?.find((v) => v.size === selectedSize && v.stock > 0) ||
      liveProduct?.variants?.find((v) => v.stock > 0) ||
      liveProduct?.variants?.[0];
    const priceToUse = liveProduct?.finalPrice || liveProduct?.salePrice || garment.price;

    dispatch(
      addToCart({
        product: {
          ...(liveProduct || {}),
          id: prodId,
          _id: prodId,
          slug: liveProduct?.slug || garment.catalogSlug,
          name: liveProduct ? `${garment.name} (${liveProduct.name})` : garment.name,
          image: garment.frontImage,
          price: priceToUse,
        },
        selectedSize: matchedVariant?.size || selectedSize,
        selectedColor: garment.colorLabel,
        selectedVariantId: matchedVariant?._id,
        quantity: 1,
      }),
    );

    setJustAdded(true);
    toast.success(`${garment.name} (${selectedSize}) added to your bag`);
    setTimeout(() => setJustAdded(false), 1800);
  };

  const productLink = `/product/${catalogMap.get(garment?.catalogSlug)?.slug || garment?.catalogSlug || 'shop'}`;
  const livePrice = garment
    ? (catalogMap.get(garment.catalogSlug)?.finalPrice || garment.price)
    : 0;

  return (
    <AnimatePresence>
      {garment && (
        <motion.div
          role="dialog"
          aria-modal="true"
          aria-label={garment.name}
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.28 }}
          className="fixed inset-0 z-[80] flex flex-col justify-between bg-[#F7F5F1] text-[#141715] overflow-hidden"
        >
          {/* Giant subtle editorial watermark behind the centered garment */}
          <div
            aria-hidden="true"
            className="pointer-events-none fixed inset-0 flex items-center justify-center overflow-hidden select-none"
          >
            <span className="font-display text-[32vw] leading-none uppercase tracking-tight text-[#141715]/[0.055]">
              GLOME
            </span>
          </div>

          {/* Top Navigation Bar */}
          <div className="relative z-20 flex items-center justify-between px-5 sm:px-10 pt-5 sm:pt-7">
            <div className="flex items-center gap-2.5 sm:gap-3">
              <button
                type="button"
                onClick={() => onSelectIndex((activeIndex - 1 + garments.length) % garments.length)}
                aria-label="Previous garment"
                className="flex h-8 w-8 items-center justify-center rounded-full border border-[#141715]/15 bg-white/70 hover:bg-[#141715] hover:text-white transition-colors cursor-pointer"
              >
                <ArrowLeft className="h-3.5 w-3.5" />
              </button>
              <span className="font-mono text-[11px] tracking-widest text-[#59635d]">
                {String(activeIndex + 1).padStart(2, '0')} / {String(garments.length).padStart(2, '0')}
              </span>
              <button
                type="button"
                onClick={() => onSelectIndex((activeIndex + 1) % garments.length)}
                aria-label="Next garment"
                className="flex h-8 w-8 items-center justify-center rounded-full border border-[#141715]/15 bg-white/70 hover:bg-[#141715] hover:text-white transition-colors cursor-pointer"
              >
                <ArrowRight className="h-3.5 w-3.5" />
              </button>
            </div>

            <button
              type="button"
              onClick={onClose}
              className="inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 font-mono text-[11px] font-semibold uppercase tracking-widest text-[#3b423e] hover:bg-[#141715]/8 hover:text-[#141715] transition-colors cursor-pointer"
            >
              <span>Close</span>
              <X className="h-4 w-4" />
            </button>
          </div>

          {/* Center Main Layout */}
          <div className="relative z-10 flex-1 grid grid-cols-1 lg:grid-cols-12 items-center px-5 sm:px-10 gap-6 lg:gap-4 min-h-0 py-2">
            {/* Left Info Column */}
            <motion.div
              key={`left-${garment.id}`}
              initial={{ opacity: 0, x: -24 }}
              animate={{ opacity: 1, x: 0 }}
              transition={{ duration: 0.45, ease: [0.16, 1, 0.3, 1] }}
              className="lg:col-span-3 space-y-4 order-2 lg:order-1"
            >
              <div className="space-y-1">
                <h2 className="font-sans text-2xl sm:text-3xl lg:text-4xl font-bold tracking-tight text-[#141715] leading-[1.08]">
                  {garment.name}
                </h2>
                <p className="font-sans text-xl sm:text-2xl lg:text-3xl font-light text-[#8c8a84] leading-[1.12]">
                  {garment.tagline}
                </p>
              </div>

              <div className="flex items-baseline gap-2.5 pt-1">
                <span className="font-mono text-sm font-semibold text-[#141715]">
                  {money(livePrice)}
                </span>
                {garment.compareAtPrice > livePrice && (
                  <span className="font-mono text-xs text-[#8c8a84] line-through">
                    {money(garment.compareAtPrice)}
                  </span>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-3 pt-1">
                <button
                  type="button"
                  onClick={handleAddToCart}
                  className={`btn-shine inline-flex items-center gap-2 px-5 py-2.5 text-xs font-semibold text-white transition-colors cursor-pointer ${
                    justAdded ? 'bg-[#0b3b2c]' : 'bg-[#2c2e2c] hover:bg-[#0b3b2c]'
                  }`}
                >
                  {justAdded ? (
                    <>
                      <Check className="h-3.5 w-3.5" />
                      <span>Added</span>
                    </>
                  ) : (
                    <>
                      <ShoppingBag className="h-3.5 w-3.5" />
                      <span>Add to cart</span>
                    </>
                  )}
                </button>

                <Link
                  to={productLink}
                  onClick={onClose}
                  className="text-xs font-medium text-[#141715] border-b border-[#141715]/40 pb-0.5 hover:border-[#0b3b2c] hover:text-[#0b3b2c] transition-colors"
                >
                  View product page
                </Link>
              </div>
            </motion.div>

            {/* Center Interactive 3D Spinnable Garment */}
            <div className="lg:col-span-6 flex flex-col items-center justify-center order-1 lg:order-2 min-h-[280px] sm:min-h-[380px] lg:min-h-[500px]">
              <motion.div
                key={`stage-${garment.id}`}
                initial={{ opacity: 0, scale: 0.88, y: 20 }}
                animate={{ opacity: 1, scale: 1, y: 0 }}
                transition={{ duration: 0.55, ease: [0.16, 1, 0.3, 1] }}
                className="relative flex flex-col items-center justify-center select-none touch-none"
                style={{ perspective: 1200 }}
                onPointerDown={handlePointerDown}
                onPointerMove={handlePointerMove}
                onPointerUp={handlePointerUp}
                onPointerCancel={handlePointerUp}
              >
                <motion.div
                  style={{ rotateY: spinY, transformStyle: 'preserve-3d' }}
                  className="relative w-[240px] sm:w-[320px] lg:w-[390px] xl:w-[430px] aspect-[540/700] cursor-grab active:cursor-grabbing will-change-transform"
                >
                  <img
                    src={displayBack ? garment.backImage : garment.frontImage}
                    alt={`${garment.name} - ${displayBack ? 'Back' : 'Front'} view`}
                    draggable={false}
                    style={displayBack ? { transform: 'scaleX(-1)' } : undefined}
                    className="h-full w-full object-contain drop-shadow-[0_32px_36px_rgba(20,23,21,0.18)]"
                  />
                </motion.div>

                {/* Soft Studio Floor Contact Shadow */}
                <div
                  aria-hidden="true"
                  className="mt-2 h-5 w-48 sm:w-64 rounded-full bg-[#141715]/10 blur-xl"
                />
                <span className="mt-1 font-mono text-[9.5px] uppercase tracking-[0.22em] text-[#8c8a84]">
                  Drag garment to spin
                </span>
              </motion.div>
            </div>

            {/* Right Thumbnails, Size Picker & Description */}
            <motion.div
              key={`right-${garment.id}`}
              initial={{ opacity: 0, x: 24 }}
              animate={{ opacity: 1, x: 0 }}
              transition={{ duration: 0.45, ease: [0.16, 1, 0.3, 1] }}
              className="lg:col-span-3 space-y-5 order-3"
            >
              {/* Angle Thumbnail Switcher */}
              <div className="flex items-center gap-2.5">
                {[
                  { id: 'front', src: garment.frontImage, label: 'Front' },
                  { id: 'back', src: garment.backImage, label: 'Back' },
                ].map((thumb) => {
                  const isActive = view === thumb.id;
                  return (
                    <button
                      key={thumb.id}
                      type="button"
                      onClick={() => handleToggleView(thumb.id)}
                      className={`group flex flex-col items-center gap-1 rounded-xl border p-1.5 transition-all cursor-pointer ${
                        isActive
                          ? 'border-[#141715] bg-white shadow-sm'
                          : 'border-[#141715]/12 bg-white/50 hover:border-[#141715]/40'
                      }`}
                    >
                      <img
                        src={thumb.src}
                        alt={thumb.label}
                        className="h-14 w-11 object-contain"
                      />
                      <span className="font-mono text-[9px] uppercase tracking-wider text-[#59635d]">
                        {thumb.label}
                      </span>
                    </button>
                  );
                })}
              </div>

              {/* Size Picker */}
              <div className="space-y-2 border-t border-[#141715]/10 pt-4">
                <span className="block text-[11px] font-medium text-[#707570]">
                  All sizes available
                </span>
                <div className="flex flex-wrap items-center gap-3">
                  {garment.sizes.map((size) => {
                    const isSelected = selectedSize === size;
                    return (
                      <button
                        key={size}
                        type="button"
                        onClick={() => setSelectedSize(size)}
                        className={`text-xs transition-all cursor-pointer ${
                          isSelected
                            ? 'font-extrabold text-[#141715] border-b-2 border-[#141715] pb-0.5'
                            : 'font-medium text-[#8c8a84] hover:text-[#141715]'
                        }`}
                      >
                        {size}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Description */}
              <p className="text-xs leading-relaxed text-[#59635d] max-w-xs">
                {garment.description}
              </p>

              {/* Colorway Quick Dots */}
              <div className="flex items-center gap-2 pt-1">
                {garments.map((g, idx) => (
                  <button
                    key={g.id}
                    type="button"
                    onClick={() => onSelectIndex(idx)}
                    title={g.name}
                    aria-label={`Switch to ${g.name}`}
                    className={`h-4 w-4 rounded-full border transition-transform cursor-pointer ${
                      idx === activeIndex
                        ? 'scale-125 border-[#141715] ring-2 ring-[#141715]/20'
                        : 'border-black/15 hover:scale-110'
                    }`}
                    style={{ backgroundColor: g.colorHex }}
                  />
                ))}
              </div>
            </motion.div>
          </div>

          {/* Bottom Editorial Metadata Strip */}
          <div className="relative z-20 flex flex-col sm:flex-row sm:items-end justify-between gap-4 px-5 sm:px-10 pb-5 sm:pb-7">
            <div className="space-y-1.5">
              <div className="w-60 sm:w-72 space-y-1">
                {garment.specs.map((spec) => {
                  const Icon = SPEC_ICONS[spec.icon] || ShieldCheck;
                  return (
                    <div
                      key={spec.label}
                      className="flex items-center justify-between border-b border-[#141715]/10 py-1 text-[10.5px] text-[#3b423e]"
                    >
                      <span>{spec.label}</span>
                      <Icon className="h-3 w-3 text-[#0b3b2c]" />
                    </div>
                  );
                })}
              </div>
              <p className="pt-1 font-mono text-[9.5px] uppercase tracking-[0.18em] text-[#8c8a84]">
                [ Esc to close · ← → to browse ]
              </p>
            </div>

            <div className="hidden sm:block text-right">
              <span className="font-sans text-xl lg:text-2xl font-light tracking-tight text-[#141715]">
                / Styled for Life.
              </span>
            </div>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
