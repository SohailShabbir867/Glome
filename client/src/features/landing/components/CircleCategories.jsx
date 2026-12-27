import { Link } from 'react-router-dom';
import { ArrowRight, ShoppingBag } from 'lucide-react';
import { useCategories } from '@/features/shop/hooks';
import { imageUrl } from '@/lib/format';
import TiltCard3D from '@/components/motion/TiltCard3D';
import { ScrollReveal, StaggerGroup, StaggerItem } from '@/components/motion/ScrollReveal';

export default function CircleCategories() {
  // Only show populated departments. Prefer the staff image, then an active product from that department.
  const { data: categories = [] } = useCategories();
  const visibleCategories = categories.filter((category) => category.productCount > 0).slice(0, 8);
  if (!visibleCategories.length) return null;
  return (
    <section className="bg-white py-14 sm:py-20 border-b border-gray-100">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        {/* Header */}
        <ScrollReveal className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-10 sm:mb-12">
          <div>
            <div className="flex items-center gap-3 mb-1.5">
              <span className="text-[11px] font-bold uppercase tracking-[0.2em] text-[#cf7a3a]">
                GLOME
              </span>
              <span className="h-px w-14 bg-[#cf7a3a]/40" />
            </div>
            <h2 className="font-serif text-2xl sm:text-3xl lg:text-4xl font-bold tracking-tight text-[#14211d]">
              Browse categories
            </h2>
          </div>

          <Link
            to="/shop"
            className="inline-flex items-center gap-1.5 text-xs sm:text-sm font-semibold text-[#14211d] hover:text-[#0b3b2c] transition-colors group"
          >
            <span>Shop all</span>
            <ArrowRight className="h-4 w-4 group-hover:translate-x-1 transition-transform" />
          </Link>
        </ScrollReveal>

        {/* Wrap up to eight category links without stretching the images on small screens. */}
        <StaggerGroup
          stagger={0.055}
          className="flex flex-wrap justify-center gap-x-4 gap-y-6 sm:gap-x-8 text-center"
        >
          {visibleCategories.map((category) => (
            <StaggerItem key={category._id}>
              <Link to={`/shop?cat=${encodeURIComponent(category.slug)}`} className="group block w-28">
                <TiltCard3D
                  maxTilt={12}
                  scaleOnHover={1.06}
                  glareColor="rgba(255, 171, 105, 0.35)"
                  className="mx-auto aspect-square w-24 sm:w-26 lg:w-28 rounded-full"
                >
                  <div className="relative h-full w-full overflow-hidden rounded-full bg-gradient-to-br from-[#f4efe8] to-[#ebe2d5] p-2 shadow-sm group-hover:shadow-xl group-hover:shadow-[#0b3b2c]/15 ring-1 ring-[#e8ded0] group-hover:ring-2 group-hover:ring-[#cf7a3a]/70 transition-all duration-300">
                    <div className="h-full w-full rounded-full overflow-hidden bg-white p-1.5 border border-[#e8ded0]">
                      {(category.image?.url || category.previewImage) ? (
                        <img src={imageUrl(category.image?.url || category.previewImage)} alt="" className="h-full w-full rounded-full object-cover object-center transition-transform duration-500 group-hover:scale-110" loading="lazy" />
                      ) : (
                        // Avoid showing an unrelated garment when no category image exists.
                        <span className="flex h-full w-full items-center justify-center rounded-full bg-[#f4efe8] text-[#0b3b2c]"><ShoppingBag className="h-8 w-8" aria-hidden="true" /></span>
                      )}
                    </div>
                  </div>
                </TiltCard3D>

                <div className="mt-3.5 space-y-0.5">
                  <h3 className="text-xs sm:text-[13px] font-bold text-[#14211d] group-hover:text-[#0b3b2c] transition-colors line-clamp-1">
                    {category.name}
                  </h3>
                  <p className="text-[10px] text-[#708077] line-clamp-1">{category.productCount} {category.productCount === 1 ? 'product' : 'products'}</p>
                </div>
              </Link>
            </StaggerItem>
          ))}
        </StaggerGroup>
      </div>
    </section>
  );
}
