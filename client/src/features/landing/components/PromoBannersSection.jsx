import { Link } from 'react-router-dom';
import { ArrowRight } from 'lucide-react';
import TiltCard3D from '@/components/motion/TiltCard3D';
import { StaggerGroup, StaggerItem } from '@/components/motion/ScrollReveal';

export default function PromoBannersSection() {
  return (
    <section className="bg-white py-14 sm:py-20 border-b border-gray-100">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <StaggerGroup stagger={0.09} className="grid grid-cols-1 md:grid-cols-3 gap-6 sm:gap-7">
          {/* 1. Left Banner: Women's Fashion */}
          <StaggerItem className="h-full">
            <TiltCard3D
              maxTilt={7}
              scaleOnHover={1.018}
              glareColor="rgba(255, 255, 255, 0.35)"
              className="h-full rounded-3xl"
            >
              <div className="group relative h-full overflow-hidden rounded-3xl bg-[#f4ece1] p-6 sm:p-7 flex flex-col justify-between border border-[#e5d8c8] shadow-xs hover:shadow-2xl hover:shadow-black/10 transition-shadow duration-300">
                <div className="flex items-center gap-4 h-full">
                  <div className="w-1/2 aspect-3/4 overflow-hidden rounded-2xl bg-white shadow-sm">
                    <img
                      src="https://images.unsplash.com/photo-1534528741775-53994a69daeb?auto=format&fit=crop&w=600&q=80"
                      alt="Women's Fashion"
                      className="h-full w-full object-cover group-hover:scale-110 transition-transform duration-700 ease-out"
                      loading="lazy"
                    />
                  </div>

                  <div className="w-1/2 space-y-3">
                    <h3 className="font-serif text-xl sm:text-2xl font-bold text-[#14211d] leading-tight">
                      Women&apos;s Fashion
                    </h3>
                    <p className="text-xs text-[#596b63] leading-relaxed">
                      Elegant Looks for Every Moment
                    </p>
                    <Link
                      to="/explore?cat=women"
                      className="btn-shine inline-flex items-center gap-1.5 rounded-full bg-[#0b3b2c] hover:bg-[#124e3b] px-4 py-2 text-[11px] font-semibold text-white shadow-sm transition-colors"
                    >
                      <span>Shop Now</span>
                      <ArrowRight className="h-3 w-3 transition-transform group-hover:translate-x-0.5" />
                    </Link>
                  </div>
                </div>
              </div>
            </TiltCard3D>
          </StaggerItem>

          {/* 2. Center Banner: Footwear Collection (Deep Forest Green) */}
          <StaggerItem className="h-full">
            <TiltCard3D
              maxTilt={7}
              scaleOnHover={1.018}
              glareColor="rgba(255, 171, 105, 0.25)"
              className="h-full rounded-3xl"
            >
              <div className="group relative h-full overflow-hidden rounded-3xl bg-gradient-to-br from-[#0b3b2c] via-[#072c20] to-[#011c13] text-white p-6 sm:p-7 flex flex-col justify-between border border-[#144f3b] shadow-xl shadow-black/15 hover:shadow-2xl transition-shadow duration-300">
                <div className="space-y-2 z-10">
                  <span className="text-[11px] font-bold uppercase tracking-wider text-[#FFAB69]">
                    Footwear Collection
                  </span>
                  <p className="text-xs text-[#dce7e2]">Step Into Comfort &amp; Style</p>
                  <div className="font-serif text-2xl sm:text-3xl font-bold text-[#fbf8f2] pt-1">
                    Up to 40% Off
                  </div>
                </div>

                <div className="relative my-3 w-full h-32 sm:h-36 overflow-hidden rounded-2xl bg-[#06261b] ring-1 ring-white/10">
                  <img
                    src="https://images.unsplash.com/photo-1549298916-b41d501d3772?auto=format&fit=crop&w=700&q=80"
                    alt="Sneakers on Blocks"
                    className="h-full w-full object-cover group-hover:scale-110 transition-transform duration-700 ease-out"
                    loading="lazy"
                  />
                </div>

                <div className="pt-1 z-10">
                  <Link
                    to="/explore?cat=shoes"
                    className="btn-shine inline-flex items-center gap-1.5 rounded-full bg-[#FFAB69] hover:bg-[#ffc08c] text-[#012015] px-5 py-2 text-xs font-bold shadow-md transition-colors"
                  >
                    <span>Shop Now</span>
                    <ArrowRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5" />
                  </Link>
                </div>
              </div>
            </TiltCard3D>
          </StaggerItem>

          {/* 3. Right Banner: Accessories That Complete You */}
          <StaggerItem className="h-full">
            <TiltCard3D
              maxTilt={7}
              scaleOnHover={1.018}
              glareColor="rgba(255, 255, 255, 0.35)"
              className="h-full rounded-3xl"
            >
              <div className="group relative h-full overflow-hidden rounded-3xl bg-[#ebe3d7] p-6 sm:p-7 flex flex-col justify-between border border-[#d8cdbf] shadow-xs hover:shadow-2xl hover:shadow-black/10 transition-shadow duration-300">
                <div className="space-y-2">
                  <h3 className="font-serif text-xl sm:text-2xl font-bold text-[#14211d] leading-tight">
                    Accessories That Complete You
                  </h3>
                  <p className="text-xs text-[#596b63]">Small Details. Big Impact.</p>
                </div>

                <div className="relative my-3 w-full h-32 sm:h-36 overflow-hidden rounded-2xl bg-white shadow-sm">
                  <img
                    src="https://images.unsplash.com/photo-1523275335684-37898b6baf30?auto=format&fit=crop&w=700&q=80"
                    alt="Accessories Flatlay"
                    className="h-full w-full object-cover group-hover:scale-110 transition-transform duration-700 ease-out"
                    loading="lazy"
                  />
                </div>

                <div className="pt-1">
                  <Link
                    to="/explore?cat=accessories"
                    className="btn-shine inline-flex items-center gap-1.5 rounded-full bg-[#0b3b2c] hover:bg-[#124e3b] px-4 py-2 text-[11px] font-semibold text-white shadow-sm transition-colors"
                  >
                    <span>Explore</span>
                    <ArrowRight className="h-3 w-3 transition-transform group-hover:translate-x-0.5" />
                  </Link>
                </div>
              </div>
            </TiltCard3D>
          </StaggerItem>
        </StaggerGroup>
      </div>
    </section>
  );
}
