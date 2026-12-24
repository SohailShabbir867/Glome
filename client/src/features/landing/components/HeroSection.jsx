import { Link } from 'react-router-dom';
import { ArrowRight, Truck, ShieldCheck, RotateCcw } from 'lucide-react';
import { motion } from 'framer-motion';
import { heroData } from '../data/storeData';
import TiltCard3D from '@/components/motion/TiltCard3D';
import MagneticButton from '@/components/motion/MagneticButton';

const ICONS_MAP = {
  Truck,
  ShieldCheck,
  RotateCcw,
};

const EASE = [0.16, 1, 0.3, 1];

export default function HeroSection() {
  return (
    <section className="relative overflow-hidden bg-gradient-to-br from-[#faf6ee] via-[#f5ede0] to-[#ece1cf] pt-8 pb-12 sm:pt-10 sm:pb-16 lg:pt-14 lg:pb-20 border-b border-[#e6dcce]">
      {/* Subtle luxury ambient depth */}
      <div className="absolute top-0 right-1/4 -z-0 h-96 w-96 rounded-full bg-[#0b3b2c]/6 blur-3xl pointer-events-none" />
      <div className="absolute bottom-0 left-10 -z-0 h-80 w-80 rounded-full bg-[#cf7a3a]/8 blur-3xl pointer-events-none" />

      <div className="relative mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-8 items-center">
          {/* Left Column: Headline, Magnetic CTAs, and Trust Points (5 cols) */}
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.75, ease: EASE }}
            className="lg:col-span-5 text-center lg:text-left space-y-6"
          >
            {/* Eyebrow badge with animated hairline */}
            <motion.div
              initial={{ opacity: 0, x: -12 }}
              animate={{ opacity: 1, x: 0 }}
              transition={{ duration: 0.6, delay: 0.05, ease: EASE }}
              className="flex items-center justify-center lg:justify-start gap-3"
            >
              <span className="text-[11px] font-bold uppercase tracking-[0.24em] text-[#596b63]">
                {heroData.badge}
              </span>
              <span className="h-px w-14 bg-[#c4b5a3]" />
            </motion.div>

            {/* Kinetic Masked Headline */}
            <h1 className="font-serif text-4xl sm:text-5xl lg:text-[56px] xl:text-[62px] font-bold tracking-tight text-[#14211d] leading-[1.08]">
              <span className="block overflow-hidden">
                <motion.span
                  initial={{ y: '100%' }}
                  animate={{ y: 0 }}
                  transition={{ duration: 0.7, delay: 0.08, ease: EASE }}
                  className="block"
                >
                  {heroData.titlePart1}
                </motion.span>
              </span>
              <span className="block overflow-hidden">
                <motion.span
                  initial={{ y: '100%' }}
                  animate={{ y: 0 }}
                  transition={{ duration: 0.7, delay: 0.16, ease: EASE }}
                  className="block"
                >
                  {heroData.titlePart2}
                  <span className="italic font-normal text-[#0b3b2c] ml-1.5">
                    {heroData.titleAccent}
                  </span>
                </motion.span>
              </span>
            </h1>

            {/* Description */}
            <motion.p
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.65, delay: 0.24, ease: EASE }}
              className="max-w-md mx-auto lg:mx-0 text-sm sm:text-base text-[#596b63] leading-relaxed"
            >
              {heroData.description}
            </motion.p>

            {/* Magnetic CTAs */}
            <motion.div
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.65, delay: 0.3, ease: EASE }}
              className="flex flex-col sm:flex-row items-center justify-center lg:justify-start gap-3.5 pt-1"
            >
              <MagneticButton className="w-full sm:w-auto">
                <Link
                  to="/shop"
                  className="btn-shine group w-full sm:w-auto inline-flex items-center justify-center gap-2 rounded-full bg-[#0b3b2c] hover:bg-[#124e3b] px-7 py-3 text-xs sm:text-sm font-semibold text-white shadow-lg shadow-[#0b3b2c]/20 transition-all"
                >
                  <span>{heroData.primaryCta}</span>
                  <ArrowRight className="h-4 w-4 transition-transform duration-300 group-hover:translate-x-1" />
                </Link>
              </MagneticButton>

              <MagneticButton className="w-full sm:w-auto">
                <Link
                  to="/explore"
                  className="w-full sm:w-auto inline-flex items-center justify-center rounded-full border border-[#14211d] bg-white/50 hover:bg-[#14211d] hover:text-white px-7 py-3 text-xs sm:text-sm font-semibold text-[#14211d] transition-all duration-300"
                >
                  {heroData.secondaryCta}
                </Link>
              </MagneticButton>
            </motion.div>

            {/* Trust Points with hover elevation */}
            <div className="pt-6 border-t border-[#e2d6c6] grid grid-cols-3 gap-2 sm:gap-4">
              {heroData.trustPoints.map((point) => {
                const Icon = ICONS_MAP[point.icon] || Truck;
                return (
                  <div
                    key={point.title}
                    className="flex flex-col items-center lg:items-start text-center lg:text-left group"
                  >
                    <div className="h-9 w-9 rounded-xl bg-[#0b3b2c]/10 text-[#0b3b2c] flex items-center justify-center mb-2 group-hover:bg-[#0b3b2c] group-hover:text-[#FFAB69] group-hover:-translate-y-0.5 group-hover:shadow-md transition-all duration-300">
                      <Icon className="h-4 w-4" />
                    </div>
                    <span className="text-[11px] sm:text-xs font-bold text-[#14211d]">
                      {point.title}
                    </span>
                    <span className="text-[10px] text-[#708077] leading-tight mt-0.5">
                      {point.subtitle}
                    </span>
                  </div>
                );
              })}
            </div>
          </motion.div>

          {/* Center Column: 3D Perspective Model Showcase (4 cols) */}
          <motion.div
            initial={{ opacity: 0, scale: 0.94, y: 18 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            transition={{ duration: 0.85, delay: 0.12, ease: EASE }}
            className="lg:col-span-4 relative flex items-center justify-center"
          >
            <div className="relative mx-auto w-full max-w-sm lg:max-w-none">
              <TiltCard3D
                maxTilt={7}
                scaleOnHover={1.015}
                glareColor="rgba(255, 255, 255, 0.34)"
                className="rounded-3xl"
              >
                <div className="relative aspect-3/4 overflow-hidden rounded-3xl shadow-2xl shadow-black/15 border-4 border-white/85 bg-stone-200 group">
                  <img
                    src={heroData.modelImage}
                    alt="Glome Collection Model"
                    className="h-full w-full object-cover object-top group-hover:scale-106 transition-transform duration-700 ease-out"
                  />

                  <div className="absolute inset-x-0 bottom-0 h-32 bg-gradient-to-t from-black/55 via-black/10 to-transparent pointer-events-none" />

                  {/* Floating Bottom Glass Tag */}
                  <Link
                    to="/shop"
                    className="absolute bottom-4 inset-x-4 z-10 flex items-center justify-between rounded-2xl bg-white/95 backdrop-blur-md px-3.5 py-2.5 shadow-lg border border-white/70 hover:bg-white transition-all group/tag"
                  >
                    <div className="flex flex-col">
                      <span className="text-[10px] uppercase tracking-wider text-[#708077] font-semibold">
                        New Arrival
                      </span>
                      <span className="text-xs font-bold text-[#14211d] group-hover/tag:text-[#0b3b2c] transition-colors">
                        Glome Signature Series
                      </span>
                    </div>
                    <span className="inline-flex items-center gap-1 rounded-full bg-[#0b3b2c] px-3 py-1 text-[11px] font-bold text-white group-hover/tag:bg-[#8E4E14] transition-colors">
                      <span>Explore</span>
                      <ArrowRight className="h-3 w-3 transition-transform group-hover/tag:translate-x-0.5" />
                    </span>
                  </Link>
                </div>
              </TiltCard3D>

              {/* Floating Artistic Script Badge */}
              <motion.div
                initial={{ opacity: 0, y: 12, rotate: -6 }}
                animate={{ opacity: 1, y: 0, rotate: -3 }}
                transition={{ duration: 0.65, delay: 0.34, ease: EASE }}
                className="pointer-events-none absolute -top-3.5 -left-3 sm:-left-5 z-30 font-serif italic text-sm sm:text-base text-[#0b3b2c] font-medium tracking-wide bg-white/95 backdrop-blur-md px-3.5 py-1.5 rounded-xl shadow-md border border-stone-200/80 select-none"
              >
                Better Style, Bigger Dreams
              </motion.div>
            </div>
          </motion.div>

          {/* Right Column: 3 Perspective Tilt Category Showcase Cards (3 cols) */}
          <motion.div
            initial={{ opacity: 0, x: 26 }}
            animate={{ opacity: 1, x: 0 }}
            transition={{ duration: 0.75, delay: 0.22, ease: EASE }}
            className="lg:col-span-3 space-y-3.5"
          >
            {heroData.sideCards.map((card) => (
              <TiltCard3D
                key={card.title}
                maxTilt={9}
                scaleOnHover={1.025}
                glareColor="rgba(255, 171, 105, 0.25)"
                className="rounded-2xl"
              >
                <Link
                  to={card.link}
                  className="group relative block overflow-hidden rounded-2xl bg-white p-2 shadow-sm hover:shadow-xl hover:shadow-black/10 transition-shadow duration-300 border border-white/85"
                >
                  <div className="relative h-28 sm:h-32 w-full overflow-hidden rounded-xl bg-gray-100">
                    <img
                      src={card.image}
                      alt={card.title}
                      className="h-full w-full object-cover group-hover:scale-110 transition-transform duration-600 ease-out"
                    />
                    <div className="absolute inset-0 bg-gradient-to-t from-black/50 via-transparent to-transparent pointer-events-none" />
                  </div>
                  <span className="absolute bottom-4 left-4 z-10 inline-flex items-center gap-1.5 rounded-full bg-[#0b3b2c] px-3.5 py-1 text-[11px] font-semibold text-white shadow-md group-hover:bg-[#8E4E14] transition-colors">
                    <span>{card.title}</span>
                    <ArrowRight className="h-3 w-3 group-hover:translate-x-1 transition-transform" />
                  </span>
                </Link>
              </TiltCard3D>
            ))}
          </motion.div>
        </div>
      </div>
    </section>
  );
}
