import { Link } from 'react-router-dom';
import { ArrowRight } from 'lucide-react';
import { circleCategories } from '../data/storeData';
import TiltCard3D from '@/components/motion/TiltCard3D';
import { ScrollReveal, StaggerGroup, StaggerItem } from '@/components/motion/ScrollReveal';

export default function CircleCategories() {
  return (
    <section className="bg-white py-14 sm:py-20 border-b border-gray-100">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        {/* Header */}
        <ScrollReveal className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-10 sm:mb-12">
          <div>
            <div className="flex items-center gap-3 mb-1.5">
              <span className="text-[11px] font-bold uppercase tracking-[0.2em] text-[#cf7a3a]">
                SHOP BY CATEGORY
              </span>
              <span className="h-px w-14 bg-[#cf7a3a]/40" />
            </div>
            <h2 className="font-serif text-2xl sm:text-3xl lg:text-4xl font-bold tracking-tight text-[#14211d]">
              Find What You Love
            </h2>
          </div>

          <Link
            to="/explore"
            className="inline-flex items-center gap-1.5 text-xs sm:text-sm font-semibold text-[#14211d] hover:text-[#0b3b2c] transition-colors group"
          >
            <span>View All Categories</span>
            <ArrowRight className="h-4 w-4 group-hover:translate-x-1 transition-transform" />
          </Link>
        </ScrollReveal>

        {/* Categories Grid (8 circular 3D medallions) */}
        <StaggerGroup
          stagger={0.055}
          className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-8 gap-5 sm:gap-6 text-center"
        >
          {circleCategories.map((category) => (
            <StaggerItem key={category.id}>
              <Link to={category.link} className="group block">
                <TiltCard3D
                  maxTilt={12}
                  scaleOnHover={1.06}
                  glareColor="rgba(255, 171, 105, 0.35)"
                  className="mx-auto aspect-square w-24 sm:w-26 lg:w-28 rounded-full"
                >
                  <div className="relative h-full w-full overflow-hidden rounded-full bg-gradient-to-br from-[#f4efe8] to-[#ebe2d5] p-2 shadow-sm group-hover:shadow-xl group-hover:shadow-[#0b3b2c]/15 ring-1 ring-[#e8ded0] group-hover:ring-2 group-hover:ring-[#cf7a3a]/70 transition-all duration-300">
                    <div className="h-full w-full rounded-full overflow-hidden bg-white p-1.5 border border-[#e8ded0]">
                      <img
                        src={category.image}
                        alt={category.title}
                        className="h-full w-full rounded-full object-cover object-center group-hover:scale-112 transition-transform duration-500 ease-out"
                        loading="lazy"
                      />
                    </div>
                  </div>
                </TiltCard3D>

                <div className="mt-3.5 space-y-0.5">
                  <h3 className="text-xs sm:text-[13px] font-bold text-[#14211d] group-hover:text-[#0b3b2c] transition-colors line-clamp-1">
                    {category.title}
                  </h3>
                  <p className="text-[10px] text-[#708077] line-clamp-1">{category.subtitle}</p>
                </div>
              </Link>
            </StaggerItem>
          ))}
        </StaggerGroup>
      </div>
    </section>
  );
}
