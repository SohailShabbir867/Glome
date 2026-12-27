import { Link } from 'react-router-dom';
import { ArrowUpRight } from 'lucide-react';
import { StaggerGroup, StaggerItem } from '@/components/motion/ScrollReveal';

// The three panels share one campaign photograph and lead to browsable departments.
const stories = [
  { title: 'Footwear', path: '/shoes', position: '0%' },
  { title: 'Clothing', path: '/shop?cat=clothing', position: '50%' },
  { title: 'Accessories', path: '/accessories', position: '100%' },
];

export default function PromoBannersSection() {
  return (
    <section aria-label="Shop by department" className="mx-auto max-w-[1500px] px-4 py-6 sm:px-8 sm:py-9">
      <StaggerGroup className="grid gap-3 sm:grid-cols-3 sm:gap-5">
        {stories.map(({ title, path, position }) => (
          <StaggerItem key={title}>
            <Link to={path} className="group relative isolate flex aspect-[1.8] items-end justify-between overflow-hidden rounded-2xl bg-forest p-5 text-white sm:aspect-square lg:p-8">
              <span aria-hidden="true" className="absolute inset-0 -z-20 transition-transform duration-700 motion-safe:group-hover:scale-105"
                style={{ background: 'url(/images/collection-stories.webp) ' + position + ' center / 301% auto no-repeat' }} />
              <span className="absolute inset-0 -z-10 bg-gradient-to-t from-black/75 via-black/5 to-transparent" />
              <h2 className="font-serif text-3xl font-bold sm:text-[clamp(1.4rem,3.1vw,3.1rem)]">{title}</h2>
              <span className="grid size-10 shrink-0 place-items-center rounded-full border border-white/70 transition-colors group-hover:bg-white group-hover:text-forest">
                <ArrowUpRight size={21} />
              </span>
            </Link>
          </StaggerItem>
        ))}
      </StaggerGroup>
    </section>
  );
}
