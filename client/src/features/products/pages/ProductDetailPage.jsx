import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { Heart, Minus, Plus, RotateCcw, ShieldCheck, Truck, ChevronRight } from 'lucide-react';
import { Badge, Button, EmptyState, ErrorState, PageLoader, Stars } from '@/components/ui';
import { get } from '@/lib/api';
import { money } from '@/lib/format';
import VariantPicker, { useVariantOptions } from '@/features/shop/components/VariantPicker';
import ProductCard from '@/features/shop/components/ProductCard';
import QuickAddModal from '@/features/shop/components/QuickAddModal';
import { unitPrice, useAddToBag, useTrackView, useWishlist } from '@/features/shop/hooks';
import { addItem } from '@/features/cart/cartSlice';
import { toBagLine } from '@/features/shop/hooks';
import { useDispatch } from 'react-redux';
import ReviewsSection from '../components/ReviewsSection';

export default function ProductDetailPage() {
  const { slug } = useParams();
  const navigate = useNavigate();
  const dispatch = useDispatch();
  const addToBag = useAddToBag();
  const wishlist = useWishlist();

  const product = useQuery({ queryKey: ['product', slug], queryFn: async () => (await get(`/products/${slug}`)).data });
  const related = useQuery({ queryKey: ['product', slug, 'related'], queryFn: async () => (await get(`/products/${slug}/related`)).data });

  const [color, setColor] = useState('');
  const [size, setSize] = useState('');
  const [qty, setQty] = useState(1);
  const [imageIndex, setImageIndex] = useState(0);
  const [error, setError] = useState('');
  const [quickAdd, setQuickAdd] = useState(null);

  const p = product.data;
  useTrackView(p?._id);

  // A different product starts fresh.
  useEffect(() => {
    setColor('');
    setSize('');
    setQty(1);
    setImageIndex(0);
    setError('');
  }, [slug]);

  const { forColor, colorName, sizes } = useVariantOptions(p, color);
  const needsSize = !(sizes.length === 1 && /^(one size|adjustable|standard)$/i.test(sizes[0]));
  const chosenSize = needsSize ? size : sizes[0];
  const variant = useMemo(() => forColor.find((v) => v.size === chosenSize), [forColor, chosenSize]);

  useEffect(() => {
    if (p) document.title = `${p.name} | Glome`;
    return () => {
      document.title = 'Glome | Premium Shoes, Clothing & Modern Living';
    };
  }, [p]);

  if (product.isPending) return <PageLoader />;
  if (product.isError) {
    const notFound = product.error?.response?.status === 404;
    return notFound ? (
      <EmptyState title="We could not find that product" description="It may have been removed or the link is out of date." action={<Button to="/shop">Browse the shop</Button>} className="min-h-[60vh] justify-center" />
    ) : (
      <ErrorState error={product.error} onRetry={product.refetch} />
    );
  }

  const price = variant ? unitPrice(p, variant) : p.finalPrice;
  const maxQty = Math.min(10, variant?.stock ?? 10);
  const wished = wishlist.has(p._id);
  const soldOut = !p.inStock;

  const validate = () => {
    if (!chosenSize) {
      setError('Choose a size first');
      return false;
    }
    if (!variant || variant.stock < 1) {
      setError('That size is sold out in this colour');
      return false;
    }
    setError('');
    return true;
  };

  const add = () => validate() && addToBag(p, variant, qty);
  const buyNow = () => {
    if (!validate()) return;
    dispatch(addItem({ ...toBagLine(p, variant, qty) }));
    navigate('/checkout');
  };

  const images = p.images || [];

  return (
    <main id="main" className="bg-white">
      <div className="mx-auto max-w-7xl px-4 pb-24 pt-6 sm:px-6 lg:px-8">
        <nav aria-label="Breadcrumb" className="mb-6 flex flex-wrap items-center gap-1.5 text-sm text-ink-muted">
          <Link to="/shop" className="hover:text-forest">Shop</Link>
          {p.category && (
            <>
              <ChevronRight className="h-3.5 w-3.5" aria-hidden />
              <Link to={`/shop?category=${p.category.slug}`} className="hover:text-forest">{p.category.name}</Link>
            </>
          )}
          <ChevronRight className="h-3.5 w-3.5" aria-hidden />
          <span className="truncate text-forest" aria-current="page">{p.name}</span>
        </nav>

        <div className="grid gap-8 lg:grid-cols-2 lg:gap-14">
          {/* Gallery */}
          <section aria-label="Product images" className="lg:sticky lg:top-24 lg:self-start">
            <div className="relative aspect-square overflow-hidden rounded-3xl bg-cream-surface">
              <img src={images[imageIndex]?.url} alt={images[imageIndex]?.alt || p.name} className="h-full w-full object-cover" />
              <div className="absolute left-4 top-4 flex gap-2">
                {p.onSale && <Badge tone="caramel" className="bg-caramel !text-white">−{p.discountPercent}%</Badge>}
                {p.isNew && <Badge tone="dark">New</Badge>}
              </div>
            </div>
            {images.length > 1 && (
              <ul className="mt-3 flex gap-3">
                {images.map((img, i) => (
                  <li key={img.url}>
                    <button
                      type="button"
                      onClick={() => setImageIndex(i)}
                      aria-label={`Show image ${i + 1}`}
                      aria-current={i === imageIndex}
                      className={`h-20 w-20 overflow-hidden rounded-xl border-2 ${i === imageIndex ? 'border-forest' : 'border-transparent hover:border-line'}`}
                    >
                      <img src={img.url} alt="" className="h-full w-full object-cover" />
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </section>

          {/* Details */}
          <section aria-label="Product details">
            <p className="text-sm font-semibold text-caramel">{p.brand}</p>
            <h1 className="mt-1 font-serif text-4xl font-bold leading-tight text-forest">{p.name}</h1>

            <a href="#reviews" className="mt-3 inline-flex items-center gap-2 text-sm text-ink-muted hover:text-forest">
              <Stars value={p.ratingAverage} />
              <span className="tabular">
                {p.ratingCount > 0 ? `${p.ratingAverage.toFixed(1)} (${p.ratingCount} review${p.ratingCount > 1 ? 's' : ''})` : 'No reviews yet'}
              </span>
            </a>

            <p className="mt-5 flex items-baseline gap-3">
              <span className="text-3xl font-bold text-forest tabular">{money(price)}</span>
              {p.onSale && (
                <>
                  <span className="text-lg text-ink-light line-through tabular">{money(variant?.priceOverride ?? p.price)}</span>
                  <Badge tone="success">Save {money((variant?.priceOverride ?? p.price) - price)}</Badge>
                </>
              )}
            </p>

            <p className="mt-5 max-w-prose leading-relaxed text-ink-muted">{p.description}</p>

            <div className="mt-7">
              <VariantPicker product={p} color={colorName} size={size} onColor={(c) => { setColor(c); setSize(''); setError(''); }} onSize={(s) => { setSize(s); setError(''); }} />
              {variant && variant.stock <= 5 && variant.stock > 0 && (
                <p className="mt-3 text-sm font-semibold text-danger">Only {variant.stock} left in this size</p>
              )}
              {error && <p role="alert" className="mt-3 text-sm font-medium text-danger">{error}</p>}
            </div>

            {soldOut ? (
              <div className="mt-7 rounded-2xl bg-warning-soft p-4 text-sm font-medium text-warning">This product is sold out right now.</div>
            ) : (
              <div className="mt-7 flex flex-wrap items-center gap-3">
                <div className="flex h-12 items-center rounded-full border border-line" role="group" aria-label="Quantity">
                  <button type="button" onClick={() => setQty((q) => Math.max(1, q - 1))} disabled={qty <= 1} aria-label="Decrease quantity" className="grid h-12 w-12 place-items-center disabled:opacity-40">
                    <Minus className="h-4 w-4" />
                  </button>
                  <span className="w-8 text-center font-semibold tabular" aria-live="polite">{qty}</span>
                  <button type="button" onClick={() => setQty((q) => Math.min(maxQty, q + 1))} disabled={qty >= maxQty} aria-label="Increase quantity" className="grid h-12 w-12 place-items-center disabled:opacity-40">
                    <Plus className="h-4 w-4" />
                  </button>
                </div>
                <Button size="lg" className="flex-1 sm:flex-none sm:px-10" onClick={add}>Add to bag</Button>
                <Button size="lg" variant="accent" className="flex-1 sm:flex-none" onClick={buyNow}>Buy now</Button>
                <button
                  type="button"
                  onClick={() => wishlist.toggle(p._id)}
                  aria-pressed={wished}
                  aria-label={wished ? 'Remove from wishlist' : 'Save to wishlist'}
                  className="grid h-12 w-12 place-items-center rounded-full border border-line hover:border-forest"
                >
                  <Heart className={`h-5 w-5 ${wished ? 'fill-danger text-danger' : 'text-forest'}`} />
                </button>
              </div>
            )}

            <ul className="mt-8 grid gap-3 rounded-2xl bg-cream p-5 sm:grid-cols-3">
              {[
                [Truck, 'Free delivery', 'On orders over 75'],
                [RotateCcw, 'Easy exchanges', 'Within 14 days'],
                [ShieldCheck, 'Pay on delivery', 'Cash or bank transfer'],
              ].map(([Icon, title, text]) => (
                <li key={title} className="flex items-start gap-3">
                  <Icon className="mt-0.5 h-5 w-5 shrink-0 text-caramel" aria-hidden />
                  <div>
                    <p className="text-sm font-semibold text-forest">{title}</p>
                    <p className="text-xs text-ink-muted">{text}</p>
                  </div>
                </li>
              ))}
            </ul>

            {p.specifications && Object.keys(p.specifications).length > 0 && (
              <dl className="mt-8 divide-y divide-line rounded-2xl border border-line">
                {Object.entries(p.specifications).map(([k, v]) => (
                  <div key={k} className="grid grid-cols-[130px_1fr] gap-4 px-5 py-3 text-sm">
                    <dt className="font-semibold text-forest">{k}</dt>
                    <dd className="text-ink-muted">{v}</dd>
                  </div>
                ))}
              </dl>
            )}
          </section>
        </div>

        <ReviewsSection slug={slug} productName={p.name} />

        {related.data?.length > 0 && (
          <section className="mt-20" aria-labelledby="related-title">
            <h2 id="related-title" className="mb-6 font-serif text-3xl font-bold text-forest">You may also like</h2>
            <div className="grid grid-cols-2 gap-3 sm:gap-5 lg:grid-cols-4">
              {related.data.map((r) => <ProductCard key={r._id} product={r} onQuickAdd={setQuickAdd} />)}
            </div>
          </section>
        )}
      </div>

      {/* Sticky buy bar on phones, so the main action is always reachable */}
      {!soldOut && (
        <div className="fixed inset-x-0 bottom-0 z-40 flex items-center gap-3 border-t border-line bg-white/95 px-4 py-3 backdrop-blur lg:hidden">
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-semibold text-forest">{p.name}</p>
            <p className="text-sm font-bold tabular text-forest">{money(price)}</p>
          </div>
          <Button onClick={add}>Add to bag</Button>
        </div>
      )}

      <QuickAddModal product={quickAdd} onClose={() => setQuickAdd(null)} />
    </main>
  );
}
