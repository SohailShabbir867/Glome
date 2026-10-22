import { memo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Heart, ShoppingBag } from 'lucide-react';
import { Stars } from '@/components/ui';
import { money } from '@/lib/format';
import { useWishlist } from '../hooks';

// Unique colours across the variants, for the little swatches.
const swatches = (variants = []) => {
  const seen = new Map();
  variants.forEach((v) => seen.has(v.color.name) || seen.set(v.color.name, v.color.hex));
  return [...seen].slice(0, 5).map(([name, hex]) => ({ name, hex }));
};

function ProductCard({ product, onQuickAdd }) {
  const wishlist = useWishlist();
  const [hovered, setHovered] = useState(false);
  const wished = wishlist.has(product._id);

  const [first, second] = product.images || [];
  const image = hovered && second ? second.url : first?.url;
  const soldOut = !product.inStock;
  const low = !soldOut && product.totalStock <= (product.lowStockThreshold ?? 5);
  const colors = swatches(product.variants);

  return (
    <article
      className="group relative flex flex-col rounded-2xl border border-line bg-white p-3 transition-shadow hover:shadow-pop sm:p-4"
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
    >
      <div className="relative aspect-square overflow-hidden rounded-xl bg-cream-surface">
        <Link to={`/product/${product.slug}`} aria-label={product.name} className="block h-full">
          <img
            src={image}
            alt=""
            loading="lazy"
            className={`h-full w-full object-cover transition-transform duration-500 group-hover:scale-105 ${soldOut ? 'opacity-60' : ''}`}
          />
        </Link>

        <div className="absolute left-2.5 top-2.5 flex flex-col items-start gap-1.5">
          {soldOut ? (
            <span className="rounded-full bg-forest px-2.5 py-1 text-xs font-bold text-white">Sold out</span>
          ) : (
            <>
              {product.onSale && (
                <span className="rounded-full bg-caramel px-2.5 py-1 text-xs font-bold text-white">−{product.discountPercent}%</span>
              )}
              {product.isNew && !product.onSale && (
                <span className="rounded-full bg-forest px-2.5 py-1 text-xs font-bold text-white">New</span>
              )}
              {low && <span className="rounded-full bg-white/95 px-2.5 py-1 text-xs font-bold text-danger">Only {product.totalStock} left</span>}
            </>
          )}
        </div>

        <button
          type="button"
          onClick={() => wishlist.toggle(product._id)}
          aria-label={wished ? `Remove ${product.name} from wishlist` : `Save ${product.name} to wishlist`}
          aria-pressed={wished}
          className="absolute right-2.5 top-2.5 grid h-10 w-10 place-items-center rounded-full bg-white/95 shadow-card transition-transform hover:scale-105"
        >
          <Heart className={`h-[18px] w-[18px] ${wished ? 'fill-danger text-danger' : 'text-ink-muted'}`} />
        </button>
      </div>

      <div className="flex flex-1 flex-col pt-3.5">
        <div className="flex items-center justify-between gap-2 text-xs text-ink-muted">
          <span className="truncate font-semibold">{product.brand}</span>
          {product.ratingCount > 0 && (
            <span className="flex shrink-0 items-center gap-1">
              <Stars value={product.ratingAverage} size="h-3.5 w-3.5" />
              <span className="tabular">({product.ratingCount})</span>
            </span>
          )}
        </div>

        <Link to={`/product/${product.slug}`} className="mt-1 line-clamp-2 text-sm font-semibold leading-snug text-forest hover:text-caramel">
          {product.name}
        </Link>

        {colors.length > 1 && (
          <ul className="mt-2 flex items-center gap-1.5" aria-label="Available colours">
            {colors.map((c) => (
              <li key={c.name} title={c.name} className="h-3.5 w-3.5 rounded-full border border-black/15" style={{ backgroundColor: c.hex || '#ccc' }}>
                <span className="sr-only">{c.name}</span>
              </li>
            ))}
          </ul>
        )}

        <div className="mt-auto flex items-center justify-between gap-2 pt-3">
          <p className="flex items-baseline gap-1.5">
            <span className="text-base font-bold text-forest tabular">{money(product.finalPrice)}</span>
            {product.onSale && <span className="text-xs text-ink-light line-through tabular">{money(product.price)}</span>}
          </p>
          <button
            type="button"
            disabled={soldOut}
            onClick={() => onQuickAdd(product)}
            aria-label={`Add ${product.name} to bag`}
            className="grid h-10 w-10 place-items-center rounded-full bg-forest text-white transition-colors hover:bg-forest-light disabled:cursor-not-allowed disabled:bg-ink-light/40"
          >
            <ShoppingBag className="h-[18px] w-[18px]" />
          </button>
        </div>
      </div>
    </article>
  );
}

export default memo(ProductCard);

export function ProductCardSkeleton() {
  return (
    <div className="rounded-2xl border border-line bg-white p-4" aria-hidden>
      <div className="skeleton aspect-square rounded-xl" />
      <div className="skeleton mt-4 h-3 w-1/3 rounded" />
      <div className="skeleton mt-2 h-4 w-4/5 rounded" />
      <div className="skeleton mt-5 h-6 w-1/3 rounded" />
    </div>
  );
}
