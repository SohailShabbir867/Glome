import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useDispatch } from 'react-redux';
import { Heart, ShoppingBag, ZoomIn } from 'lucide-react';
import { Modal } from '@/components/ui';
import { imageUrl, money } from '@/lib/format';
import { addToCart, MAX_QTY } from '@/features/cart/cartSlice';
import { useWishlist } from '../hooks';
import { galleryFor, firstOption, matchVariant, productLink, selectedPrice } from '../utils/storeProduct';
import VariantPicker from './VariantPicker';

export default function QuickViewModal({ product, onClose }) {
  const dispatch = useDispatch();
  const wishlist = useWishlist();
  // Start on the exact option displayed in the listing, including a sold-out filtered size.
  const first = product.variants.find((v) => v._id === product.previewVariant) || firstOption(product);
  const [color, setColor] = useState(first?.color.name || product.variants[0]?.color.name);
  const [size, setSize] = useState(first?.size || '');
  const [quantity, setQuantity] = useState(1);
  const [photo, setPhoto] = useState(0);
  const [zoom, setZoom] = useState(false);
  // Keep the picker usable even if a shop upload is unavailable.
  const [failed, setFailed] = useState([]);
  const images = galleryFor(product, color).map(imageUrl).filter((src) => !failed.includes(src));
  const currentPhoto = images[photo] || images[0];
  const variant = matchVariant(product, color, size);
  const displayed = variant || product.variants.find((v) => v.size === size && v.color.name === color);
  const price = selectedPrice(product, displayed);

  // Never substitute another size or colour when the requested combination is unavailable.
  const add = () => {
    if (!variant) return;
    dispatch(addToCart({
      product: { ...product, image: images[0] },
      selectedVariantId: variant._id, selectedSize: size, selectedColor: color, quantity,
    }));
    onClose();
  };

  return (
    <Modal open onClose={onClose} title={product.name} size="xl">
      <div className="grid items-start gap-6 md:grid-cols-2" data-lenis-prevent>
        <div>
          <button type="button" aria-label="Zoom product image" aria-pressed={zoom} disabled={!currentPhoto} onClick={() => setZoom(!zoom)}
            className="relative block h-[min(32dvh,18rem)] w-full overflow-hidden rounded-2xl bg-cream md:h-[22rem]">
            {currentPhoto ? <>
            <img src={currentPhoto} alt={[product.name, color].join(' — ')} onError={() => { setFailed((urls) => [...urls, currentPhoto]); setPhoto(0); setZoom(false); }} className={'size-full object-contain transition-transform ' + (zoom ? 'scale-150' : '')} />
            <ZoomIn className="absolute right-3 bottom-3 rounded-full bg-white p-1" size={30} />
            </> : <span className="text-sm text-ink-muted">Photo unavailable</span>}
          </button>
          {images.length > 1 && <div className="mt-3 flex gap-2 overflow-x-auto">
            {images.map((src, i) => (
              <button type="button" key={i} aria-label={'Photo ' + (i + 1)} aria-pressed={src === currentPhoto}
                onClick={() => { setPhoto(i); setZoom(false); }} className="size-14 shrink-0 overflow-hidden rounded-lg border-2 border-transparent aria-pressed:border-forest">
                <img src={src} onError={() => setFailed((urls) => [...urls, src])} alt="" className="size-full object-cover" />
              </button>
            ))}
          </div>}
        </div>
        <div className="space-y-5">
          <div className="flex items-center justify-between gap-3">
            <strong className="text-2xl">{money(price)}</strong>
            <button type="button" aria-label="Save to wishlist" aria-pressed={wishlist.has(product._id)}
              onClick={() => wishlist.toggle(product._id)} className="rounded-full border border-line p-3">
              <Heart size={18} fill={wishlist.has(product._id) ? 'currentColor' : 'none'} />
            </button>
          </div>
          <VariantPicker product={product} color={color} size={size} onSize={setSize}
            onColor={(next) => {
              // Start the new colour at its main photo and clear the previous magnification.
              setPhoto(0);
              setZoom(false);
              setColor(next);
              if (!matchVariant(product, next, size)) setSize(firstOption(product, next)?.size || '');
            }} />
          <div className="flex items-center justify-between">
            <span className="text-sm font-semibold">Quantity</span>
            <div className="flex items-center gap-3 rounded-full border border-line">
              <button type="button" aria-label="Decrease quantity" disabled={quantity <= 1} onClick={() => setQuantity(quantity - 1)} className="size-10">−</button>
              {quantity}
              <button type="button" aria-label="Increase quantity" disabled={quantity >= MAX_QTY} onClick={() => setQuantity(quantity + 1)} className="size-10">+</button>
            </div>
          </div>
          <button type="button" onClick={add} disabled={!variant} className="flex w-full items-center justify-center gap-2 rounded-full bg-forest px-4 py-3 text-sm font-semibold text-white disabled:opacity-60">
            <ShoppingBag size={17} />{variant ? 'Add to bag · ' + money(price * quantity) : 'Option sold out'}
          </button>
          <Link className="block text-center text-sm font-semibold underline underline-offset-4" to={productLink(product, displayed)} onClick={onClose}>View full details</Link>
        </div>
      </div>
    </Modal>
  );
}
