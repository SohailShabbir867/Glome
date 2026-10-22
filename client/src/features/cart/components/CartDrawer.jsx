import { useDispatch, useSelector } from 'react-redux';
import { ShoppingBag } from 'lucide-react';
import { Button, Drawer, EmptyState } from '@/components/ui';
import { money } from '@/lib/format';
import { closeDrawer, selectCartCount, selectCartItems, selectCartSubtotal, selectDrawerOpen } from '../cartSlice';
import BagLine from './BagLine';
import FreeShippingMeter from './FreeShippingMeter';

// Slides out from the right after "Add to bag", so shoppers see what happened and can keep going.
export default function CartDrawer() {
  const dispatch = useDispatch();
  const open = useSelector(selectDrawerOpen);
  const items = useSelector(selectCartItems);
  const count = useSelector(selectCartCount);
  const subtotal = useSelector(selectCartSubtotal);
  const close = () => dispatch(closeDrawer());

  return (
    <Drawer
      open={open}
      onClose={close}
      title={`Your bag${count ? ` (${count})` : ''}`}
      width="max-w-md"
      footer={
        items.length > 0 && (
          <div className="space-y-3">
            <div className="flex items-center justify-between text-base">
              <span className="font-semibold text-forest">Subtotal</span>
              <span className="font-bold tabular text-forest">{money(subtotal)}</span>
            </div>
            <p className="text-xs text-ink-muted">Delivery and discounts are calculated at checkout.</p>
            <Button to="/checkout" size="lg" className="w-full" onClick={close}>Checkout</Button>
            <Button to="/cart" variant="outline" className="w-full" onClick={close}>View full bag</Button>
          </div>
        )
      }
    >
      {items.length === 0 ? (
        <EmptyState icon={ShoppingBag} title="Your bag is empty" description="Add something you love and it will show up here." action={<Button to="/shop" onClick={close}>Start shopping</Button>} />
      ) : (
        <div className="px-5">
          <div className="pt-4"><FreeShippingMeter subtotal={subtotal} /></div>
          <ul className="divide-y divide-line">
            {items.map((i) => <BagLine key={`${i.productId}-${i.variantId}`} item={i} compact />)}
          </ul>
        </div>
      )}
    </Drawer>
  );
}
