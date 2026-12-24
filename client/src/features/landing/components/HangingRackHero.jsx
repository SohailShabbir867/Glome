import { useState, useRef, useMemo } from 'react';
import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { motion, useMotionValue, useSpring, useReducedMotion } from 'framer-motion';
import { get } from '@/lib/api';
import { money } from '@/lib/format';
import { RACK_GARMENTS } from '../data/rackData';
import ProductFocusModal from './ProductFocusModal';

function HangerGarment({
  garment,
  index,
  isHovered,
  swayOffset,
  onHoverStart,
  onHoverEnd,
  onSelect,
  livePrice,
}) {
  const prefersReduced = useReducedMotion();

  // Pendulum swing around the metal hook (top center)
  const rawRotateZ = useMotionValue(0);
  const rotateZ = useSpring(rawRotateZ, { stiffness: 120, damping: 10, mass: 0.7 });

  // Smoothly push neighbor sway when cursor sweeps across the rail
  if (!prefersReduced) {
    rawRotateZ.set(swayOffset);
  }

  // Hovering pulls any side-angled jacket smoothly forward to face the shopper (0 deg)!
  const targetRotateY = isHovered ? 0 : garment.restingAngle;
  const targetScale = isHovered ? 1.12 : garment.isCenterpiece ? 1.04 : 0.96;
  const targetZ = isHovered ? 80 : garment.isCenterpiece ? 28 : 0;

  return (
    <motion.div
      className="relative flex flex-col items-center shrink-0"
      style={{
        transformOrigin: '50% 0%',
        rotateZ: prefersReduced ? 0 : rotateZ,
        zIndex: isHovered ? 40 : garment.isCenterpiece ? 20 : 10 + Math.abs(3 - index),
        perspective: 1100,
      }}
      initial={prefersReduced ? false : { opacity: 1, y: -12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.6, delay: 0.04 * index, ease: [0.16, 1, 0.3, 1] }}
      onPointerEnter={() => onHoverStart(index)}
      onPointerLeave={() => onHoverEnd(index)}
    >
      <motion.button
        type="button"
        onClick={() => onSelect(index)}
        aria-label={`Inspect ${garment.name}`}
        animate={{
          rotateY: prefersReduced ? 0 : targetRotateY,
          scale: targetScale,
          z: targetZ,
          y: isHovered ? 6 : 0,
        }}
        transition={{
          type: 'spring',
          stiffness: 175,
          damping: 19,
          mass: 0.85,
        }}
        style={{ transformStyle: 'preserve-3d' }}
        className="group relative block w-[118px] sm:w-[142px] lg:w-[158px] xl:w-[172px] cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-[#0b3b2c] rounded-xl -mx-2.5 sm:-mx-3 lg:-mx-3.5 xl:-mx-2.5"
      >
        {/* Crisp White Boutique Price Tag hanging just below the hook */}
        <motion.span
          animate={{
            opacity: isHovered || garment.isCenterpiece ? 1 : 0.92,
            rotateZ: isHovered ? -4 : index % 2 === 0 ? -6 : 5,
            scale: isHovered ? 1.08 : 1,
          }}
          transition={{ type: 'spring', stiffness: 260, damping: 18 }}
          className="pointer-events-none absolute top-[14%] left-[53%] z-20 inline-flex items-center rounded-[3px] border border-[#d6cfc4] bg-white px-1.5 py-0.5 font-mono text-[9px] sm:text-[10px] font-bold text-[#141715] shadow-md"
        >
          <span className="mr-1 h-1 w-1 rounded-full bg-[#b5ada1]" />
          {money(livePrice, { compact: true })}
        </motion.span>

        {/* Transparent Photorealistic Hanger Garment Cutout */}
        <img
          src={garment.frontImage}
          alt={garment.name}
          draggable={false}
          className={`w-full h-auto object-contain select-none transition-[filter] duration-300 ${
            isHovered
              ? 'drop-shadow-[0_28px_30px_rgba(20,23,21,0.30)] brightness-[1.03]'
              : 'drop-shadow-[0_18px_22px_rgba(20,23,21,0.18)]'
          }`}
        />

        {/* Subtle label revealed under hovered piece */}
        <motion.span
          initial={false}
          animate={{ opacity: isHovered ? 1 : 0, y: isHovered ? 0 : 6 }}
          transition={{ duration: 0.22 }}
          className="pointer-events-none absolute -bottom-5 left-1/2 -translate-x-1/2 whitespace-nowrap rounded-full bg-[#141715]/90 px-3 py-1 text-[10px] font-semibold tracking-wide text-white shadow-lg"
        >
          {garment.name}
        </motion.span>
      </motion.button>
    </motion.div>
  );
}

export default function HangingRackHero() {
  const stageRef = useRef(null);
  const [hoveredIdx, setHoveredIdx] = useState(null);
  const [activeModalIdx, setActiveModalIdx] = useState(null);
  const [sways, setSways] = useState(() => RACK_GARMENTS.map(() => 0));
  const lastXRef = useRef(null);
  const swayResetRef = useRef(null);
  const prefersReduced = useReducedMotion();

  // Gentle mouse parallax for clouds
  const mouseX = useMotionValue(0);
  const mouseY = useMotionValue(0);
  const cloudParallaxX = useSpring(mouseX, { stiffness: 45, damping: 18 });
  const cloudParallaxY = useSpring(mouseY, { stiffness: 45, damping: 18 });

  // Fetch real catalog products so "Add to cart" inside ProductFocusModal uses real DB IDs
  const { data: catalogRes } = useQuery({
    queryKey: ['rack-catalog-products'],
    queryFn: async () => {
      try {
        const res = await get('/products', { params: { limit: 30 } });
        return res?.data || [];
      } catch {
        return [];
      }
    },
    staleTime: 5 * 60 * 1000,
  });

  const catalogMap = useMemo(() => {
    const map = new Map();
    (catalogRes || []).forEach((p) => {
      if (p.slug) map.set(p.slug, p);
    });
    return map;
  }, [catalogRes]);

  const triggerRipple = (centerIdx, velocity = 1) => {
    if (prefersReduced) return;
    setSways(
      RACK_GARMENTS.map((_, idx) => {
        const dist = idx - centerIdx;
        if (Math.abs(dist) > 3) return 0;
        const falloff = Math.max(0, 1 - Math.abs(dist) * 0.3);
        const dir = dist === 0 ? velocity : dist > 0 ? 0.6 : -0.6;
        return Math.max(-9, Math.min(9, dir * falloff * 5.2));
      }),
    );
    clearTimeout(swayResetRef.current);
    swayResetRef.current = setTimeout(() => {
      setSways(RACK_GARMENTS.map(() => 0));
    }, 520);
  };

  const handleStagePointerMove = (e) => {
    if (prefersReduced || e.pointerType === 'touch') return;
    const el = stageRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const nx = (e.clientX - rect.left) / rect.width - 0.5;
    const ny = (e.clientY - rect.top) / rect.height - 0.5;
    mouseX.set(nx * 28);
    mouseY.set(ny * 14);

    if (lastXRef.current !== null && hoveredIdx !== null) {
      const dx = e.clientX - lastXRef.current;
      if (Math.abs(dx) > 4) {
        triggerRipple(hoveredIdx, Math.max(-1.4, Math.min(1.4, -dx * 0.08)));
      }
    }
    lastXRef.current = e.clientX;
  };

  const handleHoverStart = (idx) => {
    setHoveredIdx(idx);
    triggerRipple(idx, idx < 3 ? -1 : idx > 3 ? 1 : 0.4);
  };

  const handleHoverEnd = () => {
    setHoveredIdx(null);
    setSways(RACK_GARMENTS.map(() => 0));
  };

  return (
    <section
      ref={stageRef}
      onPointerMove={handleStagePointerMove}
      onPointerLeave={handleHoverEnd}
      className="relative w-full min-h-[580px] sm:min-h-[650px] lg:h-[88vh] lg:max-h-[820px] overflow-hidden bg-gradient-to-b from-[#DDD4C7] via-[#EFE9DF] to-[#F7F4EE] border-b border-[#e5dcd0] flex flex-col justify-between"
    >
      {/* Subtle sunlit radial glow from upper right */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -top-32 right-0 h-[520px] w-[720px] rounded-full bg-white/55 blur-3xl"
      />

      {/* BACK CLOUD LAYER (drifting behind giant display word) */}
      <motion.img
        src="/images/rack/cloud-puff.webp"
        alt=""
        aria-hidden="true"
        style={prefersReduced ? undefined : { x: cloudParallaxX, y: cloudParallaxY }}
        className="cloud-drift-a pointer-events-none absolute top-[6%] -left-[6%] w-[360px] sm:w-[480px] opacity-80 select-none z-[1]"
      />
      <motion.img
        src="/images/rack/cloud-puff.webp"
        alt=""
        aria-hidden="true"
        style={prefersReduced ? undefined : { x: cloudParallaxX, y: cloudParallaxY }}
        className="cloud-drift-b pointer-events-none absolute top-[18%] -right-[8%] w-[320px] sm:w-[440px] opacity-75 select-none -scale-x-100 z-[1]"
      />
      <motion.img
        src="/images/rack/cloud-puff.webp"
        alt=""
        aria-hidden="true"
        className="cloud-drift-a pointer-events-none absolute top-[4%] left-[26%] w-[260px] sm:w-[340px] opacity-70 select-none z-[1]"
      />

      {/* GIANT CONDENSED EDITORIAL WORD "GLOME" */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-[7%] sm:top-[6%] flex flex-col items-center justify-center z-[2] select-none"
      >
        <span className="font-serif italic text-sm sm:text-base lg:text-lg tracking-wide text-[#46453f] mb-0.5 sm:mb-1">
          Best of the best
        </span>
        <span className="font-display uppercase text-[23vw] sm:text-[18vw] lg:text-[16.5vw] leading-[0.82] tracking-[-0.01em] text-[#59534B]/90 drop-shadow-[0_12px_24px_rgba(30,26,22,0.08)]">
          GLOME
        </span>
      </div>

      {/* FLOOR PERSPECTIVE SHADOW OF "GLOME" */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 bottom-[7%] sm:bottom-[8%] flex justify-center overflow-hidden z-[2] select-none"
      >
        <span
          className="font-display uppercase text-[19vw] sm:text-[15vw] lg:text-[12vw] leading-none text-[#464038]/[0.20] blur-[1px]"
          style={{
            transform: 'perspective(540px) rotateX(70deg) scaleY(1.35)',
            transformOrigin: 'center bottom',
          }}
        >
          GLOME
        </span>
      </div>

      {/* Side Editorial Callouts (desktop, framed cleanly outside the outer jackets) */}
      <div className="pointer-events-none absolute left-5 xl:left-10 top-[38%] z-30 hidden lg:flex flex-col items-start select-none">
        <span className="font-serif italic text-2xl xl:text-[26px] text-[#3c3832] leading-none -mb-1.5 ml-0.5">
          looks
        </span>
        <span className="font-display uppercase text-2xl xl:text-[32px] tracking-tight text-[#4c463e]">
          STUNNING
        </span>
      </div>

      <Link
        to="/shop"
        className="group absolute right-5 xl:right-10 top-[38%] z-30 hidden lg:flex flex-col items-end hover:scale-105 transition-transform"
      >
        <span className="font-serif italic text-2xl xl:text-[26px] text-[#3c3832] leading-none -mb-1.5 mr-1 group-hover:text-[#0b3b2c] transition-colors">
          Just
        </span>
        <span className="font-display uppercase text-2xl xl:text-[32px] tracking-tight text-[#4c463e] group-hover:text-[#0b3b2c] transition-colors">
          BUY NOW
        </span>
      </Link>

      {/* Spacer pushing the hanging rail to the exact golden-ratio position over "GLOME" */}
      <div className="h-[130px] sm:h-[155px] lg:h-[21vh] shrink-0" />

      {/* MAIN CHROME HANGING RAIL + 7 INTERACTIVE PENDULUM GARMENTS */}
      <div className="relative z-10 w-full flex-1 flex items-start justify-center">
        {/* Full-Width Brushed Chrome Metallic Rod (sits right inside the top curve of every hook) */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute top-[12px] sm:top-[15px] lg:top-[17px] inset-x-0 z-[5] h-[5px] sm:h-[6px] bg-gradient-to-b from-[#d8d8d6] via-[#f9f9f7] to-[#7c7b77] shadow-[0_6px_14px_rgba(0,0,0,0.20)]"
        />

        {/* Rack Items Row (scrollable on mobile, centered fan on desktop inside side callouts) */}
        <div className="relative z-10 flex w-full max-w-[1160px] items-start justify-start sm:justify-center overflow-x-auto sm:overflow-visible px-10 sm:px-6 pb-10 pt-0.5 thin-scroll">
          {RACK_GARMENTS.map((garment, idx) => {
            const livePrice = catalogMap.get(garment.catalogSlug)?.finalPrice || garment.price;
            return (
              <HangerGarment
                key={garment.id}
                garment={garment}
                index={idx}
                isHovered={hoveredIdx === idx}
                swayOffset={sways[idx] || 0}
                onHoverStart={handleHoverStart}
                onHoverEnd={handleHoverEnd}
                onSelect={(i) => setActiveModalIdx(i)}
                livePrice={livePrice}
              />
            );
          })}
        </div>
      </div>

      {/* FOREGROUND FLOATING CLOUDS (adds dreamy viral 3D depth over lower hem of jackets) */}
      <motion.img
        src="/images/rack/cloud-puff.webp"
        alt=""
        aria-hidden="true"
        className="cloud-drift-b pointer-events-none absolute -bottom-[10%] -left-[8%] w-[360px] sm:w-[520px] lg:w-[600px] opacity-95 select-none z-20"
      />
      <motion.img
        src="/images/rack/cloud-puff.webp"
        alt=""
        aria-hidden="true"
        className="cloud-drift-a pointer-events-none absolute -bottom-[12%] -right-[8%] w-[360px] sm:w-[520px] lg:w-[600px] opacity-95 select-none -scale-x-100 z-20"
      />
      <motion.img
        src="/images/rack/cloud-puff.webp"
        alt=""
        aria-hidden="true"
        className="cloud-drift-b pointer-events-none hidden md:block absolute bottom-[22%] left-[53%] w-[210px] lg:w-[250px] opacity-85 select-none z-20"
      />
      <motion.img
        src="/images/rack/cloud-puff.webp"
        alt=""
        aria-hidden="true"
        className="cloud-drift-a pointer-events-none hidden md:block absolute bottom-[12%] left-[21%] w-[180px] lg:w-[220px] opacity-80 select-none z-20"
      />

      {/* Bottom Caption & Shop Link */}
      <div className="relative z-30 flex flex-col items-center justify-center text-center px-4 pb-6 pt-2">
        <p className="rounded-full bg-[#F7F4EE]/70 backdrop-blur-xs px-4 py-1.5 text-[11px] sm:text-xs font-medium text-[#3c3832] max-w-lg leading-relaxed shadow-2xs">
          Down-inspired puffer jackets in seven signature colors, cut roomy and styled for everyday life.
          <span className="hidden sm:inline"> Hover to turn · Click any garment to inspect.</span>
        </p>
        <div className="mt-2.5 flex items-center gap-3 lg:hidden">
          <button
            type="button"
            onClick={() => setActiveModalIdx(3)}
            className="rounded-full bg-[#0b3b2c] px-5 py-1.5 text-[11px] font-semibold text-white shadow-sm cursor-pointer"
          >
            Inspect Centerpiece
          </button>
          <Link
            to="/shop"
            className="rounded-full border border-[#141715]/30 bg-white/75 px-5 py-1.5 text-[11px] font-semibold text-[#141715]"
          >
            Shop All
          </Link>
        </div>
      </div>

      {/* Full-Screen Editorial Product Focus Modal */}
      <ProductFocusModal
        garments={RACK_GARMENTS}
        activeIndex={activeModalIdx}
        onClose={() => setActiveModalIdx(null)}
        onSelectIndex={(idx) => setActiveModalIdx(idx)}
        catalogMap={catalogMap}
      />
    </section>
  );
}
