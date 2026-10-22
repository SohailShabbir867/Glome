import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useDispatch, useSelector } from 'react-redux';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Banknote, Landmark, Lock, MapPin, Tag, X } from 'lucide-react';
import { toast } from 'sonner';
import { Button, Card, EmptyState, Input } from '@/components/ui';
import { get, post, getErrorMessage, getFieldErrors } from '@/lib/api';
import { money } from '@/lib/format';
import { selectCurrentUser, setUser } from '@/features/auth/authSlice';
import { clearCart, selectCartItems } from '@/features/cart/cartSlice';
import { track } from '@/features/shop/hooks';

const METHODS = {
  cod: { icon: Banknote, label: 'Cash on delivery', hint: 'Pay the courier when your order arrives.' },
  bank_transfer: { icon: Landmark, label: 'Bank transfer', hint: 'We email the account details. Your order ships once payment is received.' },
};

const emptyAddress = (user) => ({ fullName: user?.name || '', phone: user?.phone || '', line1: '', line2: '', city: '', state: '', postalCode: '' });

export default function CheckoutPage() {
  const dispatch = useDispatch();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const user = useSelector(selectCurrentUser);
  const items = useSelector(selectCartItems);

  const saved = user?.addresses || [];
  const defaultSaved = saved.find((a) => a.isDefault) || saved[0];
  const [addressId, setAddressId] = useState(defaultSaved?._id || '');
  const [address, setAddress] = useState(emptyAddress(user));
  const [saveAddress, setSaveAddress] = useState(true);
  const [method, setMethod] = useState('cod');
  const [note, setNote] = useState('');
  const [couponInput, setCouponInput] = useState('');
  const [coupon, setCoupon] = useState('');
  const [errors, setErrors] = useState({});

  const lines = useMemo(() => items.map((i) => ({ productId: i.productId, variantId: i.variantId, quantity: i.quantity })), [items]);
  const usingNew = !addressId;

  useEffect(() => {
    if (items.length) track({ type: 'begin_checkout' });
    // Only once, when checkout opens with items in the bag.
  }, []);

  const settings = useQuery({ queryKey: ['settings', 'public'], queryFn: async () => (await get('/settings/public')).data });
  const methods = (settings.data?.paymentMethods || ['cod']).filter((m) => METHODS[m]);

  // The server prices the bag. What is shown here is exactly what will be charged.
  const quote = useQuery({
    queryKey: ['quote', lines, coupon],
    queryFn: async () => (await post('/orders/quote', { items: lines, couponCode: coupon || undefined })).data,
    enabled: lines.length > 0,
    retry: false,
  });
  const q = quote.data;

  const place = useMutation({
    mutationFn: () =>
      post('/orders', {
        items: lines,
        couponCode: coupon || undefined,
        paymentMethod: method,
        customerNote: note || undefined,
        ...(usingNew ? { address: cleanAddress(address), saveAddress } : { addressId }),
      }),
    onSuccess: ({ data }) => {
      dispatch(clearCart());
      queryClient.invalidateQueries({ queryKey: ['orders'] });
      // A newly saved address should be available next time without signing in again.
      if (usingNew && saveAddress) get('/auth/me').then((r) => dispatch(setUser(r.data.user))).catch(() => {});
      navigate(`/order-success/${data._id}`, { replace: true, state: { order: data } });
    },
    onError: (err) => {
      const fields = getFieldErrors(err);
      const mapped = Object.fromEntries(Object.entries(fields).map(([k, v]) => [k.replace(/^address\./, ''), v]));
      setErrors(mapped);
      toast.error(getErrorMessage(err));
    },
  });

  if (items.length === 0) {
    return (
      <main id="main" className="bg-cream py-16">
        <EmptyState title="Your bag is empty" description="Add something to your bag before checking out." action={<Button to="/shop">Browse the shop</Button>} />
      </main>
    );
  }

  const applyCoupon = () => {
    const code = couponInput.trim().toUpperCase();
    if (code) setCoupon(code);
  };

  const submit = (e) => {
    e.preventDefault();
    setErrors({});
    if (usingNew) {
      const missing = {};
      if (address.fullName.trim().length < 2) missing.fullName = 'Enter the name of the person receiving the order';
      if (address.phone.trim().length < 7) missing.phone = 'Enter a phone number the courier can call';
      if (address.line1.trim().length < 3) missing.line1 = 'Enter the street address';
      if (address.city.trim().length < 2) missing.city = 'Enter the city';
      if (Object.keys(missing).length) {
        setErrors(missing);
        document.getElementById('address-section')?.scrollIntoView({ behavior: 'smooth', block: 'center' });
        return;
      }
    }
    place.mutate();
  };

  const set = (k) => (e) => setAddress((a) => ({ ...a, [k]: e.target.value }));
  const quoteError = quote.isError ? getErrorMessage(quote.error) : null;

  return (
    <div className="min-h-screen bg-cream">
      <header className="border-b border-line bg-white">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-4 sm:px-6 lg:px-8">
          <Link to="/" className="font-serif text-2xl font-extrabold text-forest">Glome</Link>
          <p className="flex items-center gap-1.5 text-sm text-ink-muted"><Lock className="h-4 w-4" aria-hidden /> Secure checkout</p>
        </div>
      </header>

      <main id="main" className="mx-auto max-w-6xl px-4 pb-24 pt-8 sm:px-6 lg:px-8">
        <h1 className="mb-6 font-serif text-4xl font-bold text-forest">Checkout</h1>
        <form onSubmit={submit} noValidate className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_400px]">
          <div className="space-y-6">
            {/* 1. Address */}
            <Card as="section" id="address-section" aria-labelledby="addr-title">
              <h2 id="addr-title" className="mb-4 font-serif text-xl font-bold text-forest">Delivery address</h2>
              {saved.length > 0 && (
                <div className="mb-5 grid gap-3 sm:grid-cols-2" role="radiogroup" aria-label="Saved addresses">
                  {saved.map((a) => (
                    <label key={a._id} className={`flex cursor-pointer gap-3 rounded-2xl border p-4 ${addressId === a._id ? 'border-forest bg-forest/[0.03] ring-1 ring-forest' : 'border-line hover:border-forest/50'}`}>
                      <input type="radio" name="address" checked={addressId === a._id} onChange={() => setAddressId(a._id)} className="mt-1 accent-forest" />
                      <span className="text-sm">
                        <span className="flex items-center gap-1.5 font-semibold text-forest"><MapPin className="h-4 w-4" aria-hidden />{a.label || 'Address'}</span>
                        <span className="mt-1 block text-ink-muted">{a.fullName}<br />{a.line1}, {a.city}<br />{a.phone}</span>
                      </span>
                    </label>
                  ))}
                  <label className={`flex cursor-pointer items-center gap-3 rounded-2xl border p-4 text-sm font-semibold text-forest ${usingNew ? 'border-forest ring-1 ring-forest' : 'border-dashed border-line hover:border-forest/50'}`}>
                    <input type="radio" name="address" checked={usingNew} onChange={() => setAddressId('')} className="accent-forest" />
                    Use a new address
                  </label>
                </div>
              )}

              {usingNew && (
                <div className="grid gap-4 sm:grid-cols-2">
                  <Input label="Full name" autoComplete="name" value={address.fullName} onChange={set('fullName')} error={errors.fullName} required wrapperClassName="sm:col-span-1" />
                  <Input label="Phone" type="tel" autoComplete="tel" value={address.phone} onChange={set('phone')} error={errors.phone} required hint="The courier calls this number" />
                  <Input label="Street address" autoComplete="address-line1" value={address.line1} onChange={set('line1')} error={errors.line1} required wrapperClassName="sm:col-span-2" />
                  <Input label="Apartment, floor (optional)" autoComplete="address-line2" value={address.line2} onChange={set('line2')} wrapperClassName="sm:col-span-2" />
                  <Input label="City" autoComplete="address-level2" value={address.city} onChange={set('city')} error={errors.city} required />
                  <Input label="Province (optional)" autoComplete="address-level1" value={address.state} onChange={set('state')} />
                  <Input label="Postal code (optional)" autoComplete="postal-code" value={address.postalCode} onChange={set('postalCode')} />
                  <label className="flex cursor-pointer items-center gap-3 self-end pb-3 text-sm text-ink-muted sm:col-span-1">
                    <input type="checkbox" checked={saveAddress} onChange={(e) => setSaveAddress(e.target.checked)} className="h-5 w-5 rounded accent-forest" />
                    Save for next time
                  </label>
                </div>
              )}
            </Card>

            {/* 2. Payment */}
            <Card as="section" aria-labelledby="pay-title">
              <h2 id="pay-title" className="mb-4 font-serif text-xl font-bold text-forest">Payment</h2>
              <div className="space-y-3" role="radiogroup" aria-label="Payment method">
                {methods.map((m) => {
                  const { icon: Icon, label, hint } = METHODS[m];
                  return (
                    <label key={m} className={`flex cursor-pointer items-start gap-4 rounded-2xl border p-4 ${method === m ? 'border-forest bg-forest/[0.03] ring-1 ring-forest' : 'border-line hover:border-forest/50'}`}>
                      <input type="radio" name="payment" checked={method === m} onChange={() => setMethod(m)} className="mt-1 accent-forest" />
                      <Icon className="mt-0.5 h-5 w-5 text-caramel" aria-hidden />
                      <span>
                        <span className="block font-semibold text-forest">{label}</span>
                        <span className="block text-sm text-ink-muted">{hint}</span>
                      </span>
                    </label>
                  );
                })}
              </div>
            </Card>

            <Card as="section" aria-labelledby="note-title">
              <h2 id="note-title" className="mb-4 font-serif text-xl font-bold text-forest">Order note (optional)</h2>
              <textarea
                value={note}
                onChange={(e) => setNote(e.target.value)}
                rows={3}
                maxLength={500}
                aria-label="Order note"
                placeholder="Delivery instructions, a gift message..."
                className="w-full rounded-xl border border-line px-3.5 py-2.5 text-sm placeholder:text-ink-light focus:border-forest focus:outline-none focus:ring-2 focus:ring-forest/15"
              />
            </Card>
          </div>

          {/* Summary */}
          <aside className="lg:sticky lg:top-6 lg:self-start" aria-label="Order summary">
            <Card>
              <h2 className="font-serif text-xl font-bold text-forest">Order summary</h2>
              <ul className="mt-4 max-h-64 divide-y divide-line overflow-y-auto thin-scroll">
                {items.map((i) => (
                  <li key={`${i.productId}-${i.variantId}`} className="flex items-center gap-3 py-3">
                    <div className="relative">
                      <img src={i.image} alt="" className="h-14 w-14 rounded-lg bg-cream-surface object-cover" />
                      <span className="absolute -right-2 -top-2 grid h-5 min-w-5 place-items-center rounded-full bg-forest px-1 text-xs font-bold text-white tabular">{i.quantity}</span>
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-semibold text-forest">{i.name}</p>
                      <p className="text-xs text-ink-muted">{[i.color, i.size].filter(Boolean).join(' · ')}</p>
                    </div>
                    <p className="text-sm font-semibold tabular text-forest">{money(i.price * i.quantity)}</p>
                  </li>
                ))}
              </ul>

              <div className="mt-4 border-t border-line pt-4">
                {coupon && q?.couponCode ? (
                  <div className="flex items-center justify-between rounded-xl bg-success-soft px-3.5 py-2.5 text-sm font-semibold text-success">
                    <span className="flex items-center gap-2"><Tag className="h-4 w-4" aria-hidden />{q.couponCode} applied</span>
                    <button type="button" onClick={() => { setCoupon(''); setCouponInput(''); }} aria-label="Remove discount code" className="grid h-8 w-8 place-items-center rounded-full hover:bg-white/60"><X className="h-4 w-4" /></button>
                  </div>
                ) : (
                  <>
                    <div className="flex gap-2">
                      <input
                        value={couponInput}
                        onChange={(e) => setCouponInput(e.target.value)}
                        onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); applyCoupon(); } }}
                        placeholder="Discount code"
                        aria-label="Discount code"
                        className="h-11 min-w-0 flex-1 rounded-xl border border-line px-3.5 text-sm uppercase placeholder:normal-case placeholder:text-ink-light focus:border-forest focus:outline-none focus:ring-2 focus:ring-forest/15"
                      />
                      <Button type="button" variant="outline" onClick={applyCoupon}>Apply</Button>
                    </div>
                    {q?.couponError && <p role="alert" className="mt-2 text-xs font-medium text-danger">{q.couponError}</p>}
                  </>
                )}
              </div>

              {quoteError ? (
                <div role="alert" className="mt-4 rounded-xl bg-danger-soft p-4 text-sm text-danger">
                  <p className="font-semibold">{quoteError}</p>
                  <Link to="/cart" className="mt-1 inline-block font-semibold underline">Review your bag</Link>
                </div>
              ) : (
                <dl className="mt-4 space-y-2.5 text-sm">
                  <Row label="Subtotal" value={q ? money(q.subtotal) : '…'} />
                  {q?.discount > 0 && <Row label="Discount" value={`−${money(q.discount)}`} tone="text-success" />}
                  <Row label="Delivery" value={q ? (q.shippingFee ? money(q.shippingFee) : 'Free') : '…'} />
                  {q?.tax > 0 && <Row label="Tax" value={money(q.tax)} />}
                  <div className="flex items-baseline justify-between border-t border-line pt-4">
                    <dt className="text-base font-bold text-forest">Total</dt>
                    <dd className="text-2xl font-bold tabular text-forest">{q ? money(q.total) : '…'}</dd>
                  </div>
                </dl>
              )}

              <Button type="submit" size="lg" className="mt-5 w-full" loading={place.isPending} disabled={!q || Boolean(quoteError)}>
                Place order{q ? ` · ${money(q.total)}` : ''}
              </Button>
              <p className="mt-3 text-center text-xs text-ink-muted">By placing your order you agree to our terms. You can cancel until we start packing it.</p>
            </Card>
          </aside>
        </form>
      </main>
    </div>
  );
}

function Row({ label, value, tone = 'text-forest' }) {
  return (
    <div className="flex justify-between">
      <dt className="text-ink-muted">{label}</dt>
      <dd className={`font-semibold tabular ${tone}`}>{value}</dd>
    </div>
  );
}

// Empty optional fields are left out, so the server's validation only sees what was filled in.
const cleanAddress = (a) =>
  Object.fromEntries(Object.entries(a).map(([k, v]) => [k, typeof v === 'string' ? v.trim() : v]).filter(([, v]) => v !== ''));
