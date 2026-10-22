import { useDispatch, useSelector } from 'react-redux';
import { Link } from 'react-router-dom';
import { ShoppingBag } from 'lucide-react';
import { Button, Card, EmptyState } from '@/components/ui';
import { money } from '@/lib/format';
import { clearCart, selectCartCount, selectCartItems, selectCartSubtotal } from '../cartSlice';
import BagLine from '../components/BagLine';
import FreeShippingMeter, { useShippingRules } from '../components/FreeShippingMeter';
import { useConfirm } from '@/components/ui';

export default function CartPage() {
  const dispatch = useDispatch();
  const confirm = useConfirm();
  const items = useSelector(selectCartItems);
  const count = useSelector(selectCartCount);
  const subtotal = useSelector(selectCartSubtotal);
  const { data: rules } = useShippingRules();

  const shipping = rules && subtotal >= rules.shipping.freeShippingThreshold ? 0 : rules?.shipping.flatFee ?? 0;

  const empty = async () => {
    if (await confirm({ title: 'Empty your bag?', description: 'All items will be removed.', confirmLabel: 'Empty bag', tone: 'danger' })) {
      dispatch(clearCart());
    }
  };

  if (items.length === 0) {
    return (
      <main id="main" className="bg-cream py-16">
        <EmptyState icon={ShoppingBag} title="Your bag is empty" description="Browse the shop and add something you like." action={<Button to="/shop" size="lg">Start shopping</Button>} />
      </main>
    );
  }

  return (
    <main id="main" className="bg-cream">
      <div className="mx-auto max-w-6xl px-4 pb-20 pt-8 sm:px-6 lg:px-8">
        <div className="mb-6 flex items-end justify-between">
          <h1 className="font-serif text-4xl font-bold text-forest">Your bag <span className="text-2xl font-medium text-ink-muted">({count})</span></h1>
          <button onClick={empty} className="text-sm font-semibold text-ink-muted hover:text-danger">Empty bag</button>
        </div>

        <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_380px]">
          <Card padded={false} className="px-5 sm:px-6">
            <ul className="divide-y divide-line">
              {items.map((i) => <BagLine key={`${i.productId}-${i.variantId}`} item={i} />)}
            </ul>
          </Card>

          <aside className="space-y-4 lg:sticky lg:top-24 lg:self-start" aria-label="Order summary">
            <FreeShippingMeter subtotal={subtotal} />
            <Card>
              <h2 className="font-serif text-lg font-bold text-forest">Summary</h2>
              <dl className="mt-4 space-y-3 text-sm">
                <div className="flex justify-between"><dt className="text-ink-muted">Subtotal</dt><dd className="font-semibold tabular text-forest">{money(subtotal)}</dd></div>
                <div className="flex justify-between"><dt className="text-ink-muted">Delivery</dt><dd className="font-semibold tabular text-forest">{shipping === 0 ? 'Free' : money(shipping)}</dd></div>
                <div className="flex justify-between border-t border-line pt-4 text-base"><dt className="font-bold text-forest">Estimated total</dt><dd className="font-bold tabular text-forest">{money(subtotal + shipping)}</dd></div>
              </dl>
              <p className="mt-3 text-xs text-ink-muted">Have a discount code? You can add it at checkout.</p>
              <Button to="/checkout" size="lg" className="mt-5 w-full">Go to checkout</Button>
              <Link to="/shop" className="mt-3 block text-center text-sm font-semibold text-caramel hover:underline">Continue shopping</Link>
            </Card>
          </aside>
        </div>
      </div>
    </main>
  );
}
