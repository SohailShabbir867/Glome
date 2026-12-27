import { Link } from 'react-router-dom';
import { ArrowUpRight } from 'lucide-react';
import { StaggerGroup, StaggerItem } from '@/components/motion/ScrollReveal';

// Use the original gallery as shop navigation without sending shoppers to generic social sites.
const looks = [
  ['Hoodies', '/shop?search=hoodie'], ['Women', '/women'], ['Outerwear', '/shop?cat=outerwear'],
  ['T-Shirts', '/shop?search=t-shirt'], ['Accessories', '/accessories'],
];

export default function Lookbook() {
  return (
    <section className="mx-auto max-w-7xl px-4 py-12 sm:px-8 sm:py-16">
      <div className="mb-6 flex items-center justify-between gap-3">
        <h2 className="font-serif text-3xl font-bold sm:text-5xl">The lookbook</h2>
        <Link className="flex items-center gap-2 text-sm font-semibold hover:underline" to="/shop">Shop all <ArrowUpRight size={16} /></Link>
      </div>
      <StaggerGroup className="grid grid-cols-2 gap-3 sm:grid-cols-5">
        {looks.map(([label, path], index) => (
          <StaggerItem key={label} className="last:col-span-2 sm:last:col-span-1">
            <Link to={path} className={'group relative flex overflow-hidden rounded-xl bg-cream ' + (index === 4 ? 'aspect-[2] sm:aspect-[4/5]' : 'aspect-[4/5]')}>
              <img className="size-full object-cover transition-transform duration-500 motion-safe:group-hover:scale-105" src={'/images/lookbook-' + (index + 1) + '.jpg'} loading="lazy" alt="" />
              <span className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/75 to-transparent px-3 pt-12 pb-4 text-sm font-semibold text-white">{label}</span>
            </Link>
          </StaggerItem>
        ))}
      </StaggerGroup>
    </section>
  );
}
