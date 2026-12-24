import { Sparkles } from 'lucide-react';
import { partnerBrands } from '../data/storeData';

export default function BrandLogosBar() {
  const repeated = [...partnerBrands, ...partnerBrands, ...partnerBrands, ...partnerBrands];

  return (
    <section className="relative overflow-hidden bg-[#faf7f2] py-12 border-b border-[#e8ded0]">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 text-center mb-7">
        <p className="text-[11px] font-semibold tracking-[0.22em] uppercase text-[#708077]">
          Crafted with Premium Sustainable Materials
        </p>
      </div>

      {/* Infinite GPU-composited marquee with edge fades (pauses on hover) */}
      <div className="glome-marquee-wrapper relative overflow-hidden">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-y-0 left-0 z-10 w-16 sm:w-28 bg-gradient-to-r from-[#faf7f2] to-transparent"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-y-0 right-0 z-10 w-16 sm:w-28 bg-gradient-to-l from-[#faf7f2] to-transparent"
        />

        <div className="glome-marquee-track items-center gap-12 sm:gap-16">
          {repeated.map((brand, idx) => (
            <div
              key={`${brand.name}-${idx}`}
              className="group flex shrink-0 items-center gap-12 sm:gap-16"
            >
              <span className="font-serif text-lg sm:text-xl lg:text-2xl font-bold tracking-[0.18em] text-[#14211d]/70 hover:text-[#0b3b2c] transition-colors cursor-default select-none">
                {brand.name}
              </span>
              <Sparkles className="h-3.5 w-3.5 text-[#cf7a3a]/70 shrink-0" />
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
