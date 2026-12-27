import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useDispatch, useSelector } from 'react-redux';
import {
  Trash2,
  ArrowRight,
  ShoppingBag,
  ShieldCheck,
  Tag,
  Check,
  ChevronRight,
} from 'lucide-react';
import { motion } from 'framer-motion';
import {
  selectCartItems,
  selectCartCount,
  selectCartSubtotal,
  updateQuantity,
  removeFromCart,
  MAX_QTY,
} from '@/features/cart/cartSlice';
import FreeShippingMeter, { useShippingRules } from '../components/FreeShippingMeter';
import { estimateBag } from '../estimateBag';
import { post } from '@/lib/api';
import { bagLink } from '@/features/shop/utils/storeProduct';
import { imageUrl, money } from '@/lib/format';

export default function CartPage() {
  const navigate = useNavigate();
  const dispatch = useDispatch();
  const cartItems = useSelector(selectCartItems);
  const subtotal = useSelector(selectCartSubtotal);

  // Use the same settings and unit count as the drawer, including multiple units of one size.
  const { data: settings } = useShippingRules();
  const count = useSelector(selectCartCount);

  const [promoCode, setPromoCode] = useState('');
  // A coupon quote belongs to a specific combination of products and quantities.
  const [validated, setAppliedPromo] = useState(null);
  const appliedPromo = validated?.items === cartItems ? validated : null;
  const [promoError, setPromoError] = useState('');
  const [promoSuccess, setPromoSuccess] = useState('');
  const [isValidatingPromo, setIsValidatingPromo] = useState(false);

  const discountAmount = appliedPromo?.discount ? Number(appliedPromo.discount) : 0;
  const { taxable, shippingCost, tax, estimatedTotal } = estimateBag(subtotal, discountAmount, settings);

  const handleApplyPromo = async (e) => {
    e.preventDefault();
    setPromoError('');
    setPromoSuccess('');

    const clean = promoCode.trim().toUpperCase();
    if (!clean) return;

    if (cartItems.length === 0) {
      setPromoError('Add items to your bag before applying a promo code.');
      return;
    }

    setIsValidatingPromo(true);
    try {
      const itemsPayload = cartItems.map((item) => ({
        productId: item.productId || item.id,
        variantId: item.variantId,
        quantity: item.quantity,
      }));

      const res = await post('/coupons/validate', {
        code: clean,
        items: itemsPayload,
      });

      if (res.data?.valid) {
        setAppliedPromo({
          items: cartItems,
          code: res.data.code,
          discount: res.data.discount,
        });
        setPromoSuccess(`Promo code ${res.data.code} applied! Saved ${money(res.data.discount)}.`);
      } else {
        setAppliedPromo(null);
        setPromoError(res.data?.message || 'Invalid or expired promo code.');
      }
    } catch (err) {
      setAppliedPromo(null);
      setPromoError(err.response?.data?.message || 'Could not validate promo code.');
    } finally {
      setIsValidatingPromo(false);
    }
  };

  return (
    <div className="min-h-dvh bg-[#faf7f2] pb-24 md:pb-16">
      {/* Breadcrumb */}
      <div className="border-b border-gray-200/80 bg-white shadow-2xs">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 py-3.5">
          <nav aria-label="Breadcrumb" className="flex items-center gap-1.5 text-xs text-[#708077]">
            <Link to="/" className="hover:text-[#0b3b2c] transition-colors">
              Home
            </Link>
            <ChevronRight className="h-3.5 w-3.5" />
            <Link to="/shop" className="hover:text-[#0b3b2c] transition-colors">
              Shop
            </Link>
            <ChevronRight className="h-3.5 w-3.5" />
            <span className="font-semibold text-[#0b3b2c]">Shopping Bag</span>
          </nav>
        </div>
      </div>

      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 pt-8 sm:pt-12">
        {/* Keep the count together on small screens. */}
        <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-gray-200/80 pb-5">
          <h1 className="font-serif text-3xl sm:text-4xl font-bold text-[#14211d]">Shopping Bag</h1>
          <span className="shrink-0 whitespace-nowrap text-sm font-medium text-ink-muted">
            {count} {count === 1 ? 'item' : 'items'}
          </span>
        </div>

        {cartItems.length > 0 ? (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 pt-8 items-start">
            {/* Left Column: Items List (8 cols) */}
            <div className="lg:col-span-8 space-y-6">
              {/* Delivery eligibility is based on the subtotal after the coupon. */}
              <FreeShippingMeter subtotal={taxable} />

              {/* Items Card List */}
              <div className="rounded-3xl bg-white p-4 sm:p-6 border border-gray-100 shadow-sm divide-y divide-gray-100">
                {cartItems.map((item) => (
                  <div
                    key={`${item.id}-${item.size}-${item.color}`}
                    className="py-5 first:pt-0 last:pb-0 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4"
                  >
                    {/* Item Details with Thumbnail */}
                    <div className="flex items-center gap-4">
                      <div className="h-20 w-20 shrink-0 overflow-hidden rounded-2xl bg-[#f8f7f5] border border-gray-100">
                        <img
                          src={imageUrl(item.image)}
                          alt={item.name}
                          className="h-full w-full object-cover"
                        />
                      </div>
                      <div className="space-y-1">
                        <span className="text-[10px] font-bold uppercase tracking-wider text-[#0b3b2c]">
                          {item.brand}
                        </span>
                        <h3 className="text-xs sm:text-sm font-semibold text-[#14211d] line-clamp-1">
                          {/* Reopen the exact colour and size from the full bag. */}
                          <Link to={bagLink(item)} className="hover:underline">{item.name}</Link>
                        </h3>
                        <div className="flex flex-wrap items-center gap-2 text-xs text-[#708077]">
                          <span className="bg-gray-100 px-2 py-0.5 rounded-md font-medium text-[11px]">
                            Size: {item.size}
                          </span>
                          <span className="bg-gray-100 px-2 py-0.5 rounded-md font-medium text-[11px]">
                            Color: {item.color}
                          </span>
                        </div>
                        <span className="text-xs font-bold text-[#14211d] sm:hidden block pt-1">
                          {money(item.price)}
                        </span>
                      </div>
                    </div>

                    {/* Quantity & Pricing Controls */}
                    <div className="flex items-center justify-between w-full sm:w-auto sm:gap-6 pt-2 sm:pt-0">
                      {/* Price per item */}
                      <span className="text-sm font-bold text-[#14211d] hidden sm:block">
                        {money(item.price)}
                      </span>

                      {/* Quantity Controller */}
                      <div className="flex items-center rounded-xl border border-gray-200 bg-[#fbf9f5] p-1 shadow-2xs">
                        <button
                          type="button"
                          onClick={() =>
                            dispatch(
                              updateQuantity({
                                id: item.id,
                                size: item.size,
                                color: item.color,
                                quantity: item.quantity - 1,
                              })
                            )
                          }
                          aria-label={`Decrease quantity for ${item.name}`}
                          className="size-10 sm:size-8 rounded-lg hover:bg-white text-[#14211d] font-bold flex items-center justify-center transition-colors text-base sm:text-sm cursor-pointer"
                        >
                          -
                        </button>
                        <span className="tabular w-8 text-center text-xs font-bold text-[#14211d]">
                          {item.quantity}
                        </span>
                        <button
                          type="button"
                          disabled={item.quantity >= Math.min(MAX_QTY, item.stock ?? MAX_QTY)}
                          onClick={() =>
                            dispatch(
                              updateQuantity({
                                id: item.id,
                                size: item.size,
                                color: item.color,
                                quantity: item.quantity + 1,
                              })
                            )
                          }
                          aria-label={`Increase quantity for ${item.name}`}
                          className="size-10 sm:size-8 rounded-lg hover:bg-white disabled:opacity-40 disabled:cursor-not-allowed text-[#14211d] font-bold flex items-center justify-center transition-colors text-base sm:text-sm cursor-pointer"
                        >
                          +
                        </button>
                      </div>

                      {/* Total for item */}
                      <span className="tabular text-sm font-extrabold text-[#0b3b2c]">
                        {money(item.price * item.quantity)}
                      </span>

                      {/* Delete Button */}
                      <button
                        type="button"
                        onClick={() =>
                          dispatch(
                            removeFromCart({
                              id: item.id,
                              size: item.size,
                              color: item.color,
                            })
                          )
                        }
                        aria-label={`Remove ${item.name} from bag`}
                        className="grid size-10 sm:size-8 place-items-center text-gray-400 hover:text-rose-600 transition-colors rounded-xl hover:bg-rose-50 cursor-pointer"
                      >
                        <Trash2 className="h-4 w-4" aria-hidden="true" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>

              {/* Continue Shopping Link */}
              <div className="pt-2">
                <Link
                  to="/shop"
                  className="text-xs font-semibold text-[#0b3b2c] hover:underline inline-flex items-center gap-1.5"
                >
                  &larr; Continue Shopping
                </Link>
              </div>
            </div>

            {/* Right Column: Order Summary (4 cols) */}
            <div className="lg:col-span-4 space-y-6">
              <div className="rounded-3xl bg-white p-6 sm:p-7 border border-gray-100 shadow-sm space-y-6 sticky top-28">
                <h2 className="font-serif text-xl font-bold text-[#14211d]">Order Summary</h2>

                {/* Subtotal, Shipping, Discount Calculations */}
                <div className="tabular space-y-3 text-xs sm:text-sm text-[#596b63]">
                  <div className="flex items-center justify-between">
                    <span>Subtotal</span>
                    <span className="font-bold text-[#14211d]">{money(subtotal)}</span>
                  </div>

                  <div className="flex items-center justify-between">
                    <span>Shipping</span>
                    <span>
                      {shippingCost == null ? 'At checkout' : shippingCost === 0 ? (
                        <strong className="text-emerald-700">FREE</strong>
                      ) : (
                        money(shippingCost)
                      )}
                    </span>
                  </div>

                  {discountAmount > 0 && appliedPromo && (
                    <div className="flex items-center justify-between text-rose-600">
                      <span>Discount ({appliedPromo.code})</span>
                      <span className="font-bold">-{money(discountAmount)}</span>
                    </div>
                  )}

                  <div className="flex items-center justify-between text-[#708077] text-xs">
                    <span>Sales Tax</span>
                    <span>{tax == null ? 'At checkout' : money(tax)}</span>
                  </div>

                  <div className="pt-3 border-t border-gray-100 flex items-center justify-between text-base sm:text-lg font-extrabold text-[#14211d]">
                    <span>Estimated Total</span>
                    <span className="text-[#0b3b2c]">{estimatedTotal == null ? 'At checkout' : money(estimatedTotal)}</span>
                  </div>
                </div>

                {/* Promo Code Input */}
                <form onSubmit={handleApplyPromo} className="space-y-2 pt-2 border-t border-gray-100">
                  <label htmlFor="cart-promo" className="block text-xs font-bold text-[#14211d]">Promo Code</label>
                  <div className="flex gap-2">
                    <div className="relative min-w-0 flex-1">
                      <input
                        type="text"
                        value={promoCode}
                        onChange={(e) => setPromoCode(e.target.value)}
                        id="cart-promo" placeholder="Enter code" maxLength={30}
                        className="w-full min-h-11 sm:min-h-0 rounded-xl border border-gray-200 bg-[#fbf9f5] py-2 pl-8 pr-3 text-base sm:text-xs uppercase text-[#14211d] placeholder-gray-400 focus:border-[#0b3b2c] focus:bg-white focus:outline-none"
                      />
                      <Tag className="absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-gray-400" aria-hidden="true" />
                    </div>
                    <button
                      type="submit"
                      disabled={isValidatingPromo}
                      className="min-h-11 sm:min-h-0 rounded-xl bg-[#0b3b2c] px-4 py-2 text-xs font-bold text-white hover:bg-[#124e3b] transition-colors cursor-pointer disabled:opacity-50"
                    >
                      {isValidatingPromo ? 'Validating...' : 'Apply'}
                    </button>
                  </div>

                  {promoSuccess && appliedPromo && (
                    <p role="status" className="text-[11px] font-semibold text-emerald-700 flex items-center gap-1">
                      <Check className="h-3.5 w-3.5" aria-hidden="true" />
                      {promoSuccess}
                    </p>
                  )}
                  {promoError && (
                    <p role="alert" className="text-[11px] font-semibold text-rose-600">{promoError}</p>
                  )}
                </form>

                {/* Checkout Button */}
                <button
                  type="button"
                  onClick={() =>
                    navigate('/checkout', {
                      state: {
                        appliedPromo: appliedPromo?.code || '',
                      },
                    })
                  }
                  className="w-full flex items-center justify-center gap-2 rounded-full bg-[#0b3b2c] hover:bg-[#124e3b] py-4 text-xs sm:text-sm font-bold text-white shadow-md transition-all active:scale-98 cursor-pointer"
                >
                  <span>Proceed to Checkout</span>
                  <ArrowRight className="h-4 w-4" />
                </button>

                {/* Checkout confirms the payment methods configured for the order. */}
                <div className="space-y-3 pt-2 text-center">
                  <div className="flex items-center justify-center gap-2 text-[11px] text-[#708077]">
                    <ShieldCheck className="h-4 w-4 text-[#0b3b2c]" />
                    <span>Review your order before placing it</span>
                  </div>
                </div>
              </div>
            </div>
          </div>
        ) : (
          /* Empty Cart State */
          <motion.div
            initial={{ opacity: 0, y: 15 }}
            animate={{ opacity: 1, y: 0 }}
            className="rounded-3xl bg-white p-12 sm:p-16 text-center shadow-xs border border-gray-100 max-w-xl mx-auto my-12 space-y-5"
          >
            <div className="mx-auto flex h-20 w-20 items-center justify-center rounded-3xl bg-[#0b3b2c]/10 text-[#0b3b2c]">
              <ShoppingBag className="h-10 w-10" />
            </div>
            <div className="space-y-2">
              <h2 className="font-serif text-2xl sm:text-3xl font-bold text-[#14211d]">
                Your Shopping Bag is Empty
              </h2>
              <p className="text-xs sm:text-sm text-[#596b63] max-w-md mx-auto">
                Explore our new season apparel, premium shoes, and handcrafted lifestyle essentials
                to find pieces tailored for you.
              </p>
            </div>
            <div className="pt-2">
              <Link
                to="/shop"
                className="inline-flex items-center gap-2 rounded-full bg-[#0b3b2c] hover:bg-[#124e3b] px-7 py-3.5 text-xs sm:text-sm font-bold text-white shadow-md transition-all hover:scale-103"
              >
                <span>Explore The Collection</span>
                <ArrowRight className="h-4 w-4" />
              </Link>
            </div>
          </motion.div>
        )}
      </div>
    </div>
  );
}
