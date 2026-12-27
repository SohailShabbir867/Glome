import { useState } from 'react';
import { Link } from 'react-router-dom';
import { motion, useReducedMotion } from 'framer-motion';
import { ArrowUpRight } from 'lucide-react';
import { RACK_GARMENTS } from '../data/rackData';
import ProductFocusModal from './ProductFocusModal';

export default function HangingRackHero() {
  const [active, setActive] = useState(null);
  const [focus, setFocus] = useState(3);
  const reduced = useReducedMotion();

  return (
    <section aria-label="Outerwear lookbook" className="overflow-hidden border-t border-line bg-gradient-to-b from-[#eae3d7] to-[#faf7ef] py-12 text-center sm:py-16">
      <p className="text-[11px] font-bold uppercase tracking-[.23em] text-caramel">The outerwear edit</p>
      <h2 className="mt-2 font-serif text-4xl font-bold text-forest sm:text-5xl">One jacket, seven shades</h2>
      <p className="mt-2 text-sm text-ink-muted">Select a jacket to see it from both sides.</p>
      {/* A centered rail becomes a native horizontal scroller before the garments get too small. */}
      <div className="relative mt-6">
        <div aria-hidden="true" className="absolute inset-x-0 top-[calc(1rem+clamp(3px,.35vw,6px))] h-1.5 bg-gradient-to-b from-gray-400 via-white to-gray-500 shadow-md" />
        <div className="thin-scroll relative flex snap-x justify-start overflow-x-auto px-4 pt-4 pb-10 min-[820px]:justify-center"
          onPointerLeave={() => setFocus(3)} onBlur={() => setFocus(3)}>
          {RACK_GARMENTS.map((piece, i) => (
            <motion.button key={piece.id} type="button" onFocus={() => setFocus(i)}
              onPointerEnter={() => setFocus(i)} onClick={() => setActive(i)}
              aria-label={'Inspect ' + piece.name + ' jacket'}
              className="w-[clamp(110px,13.5vw,178px)] shrink-0 origin-top cursor-pointer snap-center rounded-xl focus-visible:outline-2"
              style={{ transformPerspective: 950, zIndex: i === focus ? 2 : 1 }}
              animate={reduced ? {} : { rotateY: i === focus ? 0 : i < focus ? 32 : -32,
                scale: i === focus ? 1.1 : .96, rotateZ: Math.abs(i - focus) === 1 ? (i < focus ? 2 : -2) : 0 }}
              transition={{ type: 'spring', stiffness: 135, damping: 12 }}>
              <img src={piece.front} alt="" width="544" height="680" loading="lazy" draggable="false"
                className="w-full drop-shadow-[0_14px_10px_rgba(39,32,24,.23)]" />
            </motion.button>
          ))}
        </div>
      </div>
      <Link to="/shop?cat=outerwear" className="mt-3 inline-flex items-center gap-2 border-b border-forest pb-1 text-sm font-semibold">Shop outerwear <ArrowUpRight size={16} /></Link>
      {active !== null && <ProductFocusModal activeIndex={active} onSelectIndex={setActive} onClose={() => setActive(null)} />}
    </section>
  );
}
