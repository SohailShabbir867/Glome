import { Link } from 'react-router-dom';
import { useDispatch } from 'react-redux';
import { Minus, Plus, Trash2 } from 'lucide-react';
import { imageUrl, money } from '@/lib/format';
import { bagLink } from '@/features/shop/utils/storeProduct';
import { closeDrawer, MAX_QTY, removeItem, setQuantity } from '../cartSlice';

// One line of the bag. Used in the slide-out bag and on the full bag page.
export default function BagLine({ item, compact = false }) {
  const dispatch = useDispatch();
  const key = { productId: item.productId, variantId: item.variantId };
  // Close even if the shopper is already on this product and only its query changes.
  const returnToItem = () => dispatch(closeDrawer());
  const max = Math.min(MAX_QTY, item.stock ?? MAX_QTY);

  return (
    <li className="flex gap-4 py-5">
      <Link to={bagLink(item)} onClick={returnToItem} aria-label={item.name} className="shrink-0">
        <img src={imageUrl(item.image)} alt="" className={`${compact ? 'h-20 w-20' : 'h-28 w-28'} rounded-xl bg-cream-surface object-cover`} />
      </Link>
      <div className="flex min-w-0 flex-1 flex-col">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <Link to={bagLink(item)} onClick={returnToItem} className="line-clamp-2 font-semibold leading-snug text-forest hover:text-caramel">
              {item.name}
            </Link>
            <p className="mt-0.5 text-sm text-ink-muted">
              {[item.color, item.size !== 'One Size' && item.size].filter(Boolean).join(' · ')}
            </p>
          </div>
          <p className="shrink-0 font-bold text-forest tabular">{money(item.price * item.quantity)}</p>
        </div>

        <div className="mt-auto flex flex-wrap items-center justify-between gap-1 pt-3">
          <div className="flex h-11 sm:h-10 items-center rounded-full border border-line" role="group" aria-label={`Quantity of ${item.name}`}>
            <button
              type="button"
              onClick={() => dispatch(setQuantity({ ...key, quantity: item.quantity - 1 }))}
              aria-label="Decrease quantity"
              className="grid h-11 w-11 sm:h-10 sm:w-10 place-items-center"
            >
              <Minus className="h-3.5 w-3.5" />
            </button>
            <span className="w-7 text-center text-sm font-semibold tabular" aria-live="polite">{item.quantity}</span>
            <button
              type="button"
              onClick={() => dispatch(setQuantity({ ...key, quantity: item.quantity + 1 }))}
              disabled={item.quantity >= max}
              aria-label="Increase quantity"
              className="grid h-11 w-11 sm:h-10 sm:w-10 place-items-center disabled:opacity-40"
            >
              <Plus className="h-3.5 w-3.5" />
            </button>
          </div>
          <button
            type="button"
            onClick={() => dispatch(removeItem(key))}
            className="flex h-11 sm:h-10 items-center gap-1.5 rounded-full px-3 text-sm font-semibold text-ink-muted hover:bg-danger-soft hover:text-danger"
          >
            <Trash2 className="h-4 w-4" aria-hidden /> Remove
          </button>
        </div>
        {item.quantity >= max && max < MAX_QTY && <p className="mt-1 text-xs font-medium text-danger">That is all we have in stock</p>}
      </div>
    </li>
  );
}
