import SessionStatus from '@/features/auth/components/SessionStatus';
import { useState, useEffect, useCallback, useRef } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useSelector, useDispatch } from 'react-redux';
import {
  ShieldCheck,
  Lock,
  Truck,
  ArrowLeft,
  CheckCircle2,
  AlertCircle,
  Building2,
  CreditCard,
  Check,
  Copy,
  AlertTriangle,
  UserCheck,
  ShoppingBag,
} from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';
import { toast } from 'sonner';
import {
  selectCartItems,
  selectCartSubtotal,
  clearCart,
} from '@/features/cart/cartSlice';
import { selectCurrentUser, selectIsAuthReady } from '@/features/auth/authSlice';
import { api } from '@/lib/api';
import { imageUrl } from '@/lib/format';
import { loadCheckoutSettings } from '../loadCheckoutSettings';
import { buildQuoteRequest, createQuoteRequester } from '../quoteRequest';

export default function CheckoutPage() {
  const navigate = useNavigate();
  const location = useLocation();
  const dispatch = useDispatch();

  const cartItems = useSelector(selectCartItems);
  const cartSubtotal = useSelector(selectCartSubtotal);
  const currentUser = useSelector(selectCurrentUser);
  const isAuthReady = useSelector(selectIsAuthReady);

  // Settings from server
  const [settings, setSettings] = useState({
    currency: 'USD',
    shipping: { flatFee: 5, freeShippingThreshold: 75 },
    taxRate: 0,
    // Until settings arrive, never show bank details or a card option.
    paymentMethods: ['cod'],
    bankDetails: null,
  });

  // Location promo transfer if available
  const locationState = location.state || {};
  const [promoCode, setPromoCode] = useState(locationState.appliedPromo || '');
  const [couponFeedback, setCouponFeedback] = useState(null);

  // Server quote state
  const [quote, setQuote] = useState(null);
  const [quoteLoading, setQuoteLoading] = useState(false);
  const [quoteError, setQuoteError] = useState(null);

  // Form Fields
  const [formData, setFormData] = useState({
    email: currentUser?.email || '',
    phone: currentUser?.phone || '',
    firstName: currentUser?.name ? currentUser.name.split(' ')[0] : '',
    lastName: currentUser?.name ? currentUser.name.split(' ').slice(1).join(' ') : '',
    address: '',
    apartment: '',
    city: '',
    state: '',
    postalCode: '',
    country: 'Pakistan',
    customerNote: '',
  });

  // Use the server's demo flag for every payment instruction and confirmation.
  const demo = settings.store?.demo;
  const [paymentMethod, setPaymentMethod] = useState('cod');

  // UI state
  const [isProcessing, setIsProcessing] = useState(false);
  const [orderConfirmed, setOrderConfirmed] = useState(false);
  const [confirmedOrderData, setConfirmedOrderData] = useState(null);
  const [formErrors, setFormErrors] = useState({});
  const [submitError, setSubmitError] = useState(null);
  const [copiedOrderId, setCopiedOrderId] = useState(false);

  // Idempotency key for preventing duplicate orders on double click
  const checkoutKeyRef = useRef(
    typeof crypto !== 'undefined' && crypto.randomUUID
      ? crypto.randomUUID()
      : `chk-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`,
  );

  // Staff restriction check: Sales, Sales Manager, Security, Admin, Super Admin
  const isStaff = currentUser?.role && currentUser.role !== 'customer';

  // Format currency with server settings
  const formatPrice = useCallback(
    (amount) => {
      const curr = settings?.currency || 'PKR';
      const sym = curr === 'PKR' ? 'Rs. ' : curr === 'USD' ? '$' : `${curr} `;
      return `${sym}${Number(amount || 0).toLocaleString(undefined, {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
      })}`;
    },
    [settings?.currency]
  );

  // Sync contact fields if session hydrates after initial mount
  useEffect(() => {
    if (!currentUser) return;
    const parts = (currentUser.name || '').trim().split(/\s+/).filter(Boolean);
    setFormData((prev) => ({
      ...prev,
      email: prev.email || currentUser.email || '',
      phone: prev.phone || currentUser.phone || '',
      firstName: prev.firstName || parts[0] || '',
      lastName: prev.lastName || parts.slice(1).join(' ') || '',
    }));
  }, [currentUser]);

  // Redirect if cart is empty and not confirmed (wait for session + user cart hydration first)
  useEffect(() => {
    if (!isAuthReady) return;
    if (cartItems.length === 0 && !orderConfirmed) {
      navigate('/cart');
    }
  }, [isAuthReady, cartItems, orderConfirmed, navigate]);

  // Load public settings from backend
  useEffect(() => {
    return loadCheckoutSettings(api, setSettings);
  }, []);

  // Refs for deduplicating quote requests and tracking mount state
  const mountedRef = useRef(true);
  const cartItemsRef = useRef(cartItems);
  cartItemsRef.current = cartItems;
  const appliedCouponRef = useRef(locationState.appliedPromo || '');
  const quoteRequesterRef = useRef(null);
  if (!quoteRequesterRef.current) {
    quoteRequesterRef.current = createQuoteRequester((payload, config) =>
      api.post('/orders/quote', payload, config)
    );
  }

  const userKey = currentUser?._id || currentUser?.id || (currentUser ? 'authenticated' : '');
  const itemsSignature = JSON.stringify(
    cartItems.map((item) => ({
      productId: item.productId || item.id || '',
      variantId: item.variantId || '',
      quantity: item.quantity,
    }))
  );

  // Fetch real quote from server (deduplicated for identical cart/coupon/user state)
  const fetchQuote = useCallback(
    async (codeToEvaluate = appliedCouponRef.current, { force = false, isActive } = {}) => {
      const activeCheck = isActive || (() => mountedRef.current);
      const items = cartItemsRef.current;
      const preview = buildQuoteRequest(items, codeToEvaluate, userKey);

      if (preview.status === 'skip') {
        quoteRequesterRef.current.abort();
        return;
      }

      if (preview.status === 'invalid') {
        if (activeCheck()) {
          setQuoteError(preview.message);
          setQuoteLoading(false);
        }
        return;
      }

      let started = false;
      try {
        const result = await quoteRequesterRef.current.request({
          cartItems: items,
          couponCode: codeToEvaluate,
          userKey,
          force,
          onStart: () => {
            started = true;
            if (activeCheck()) {
              setQuoteLoading(true);
            }
          },
        });

        if (!activeCheck() || result.status === 'stale') {
          return;
        }
        if (started) {
          setQuoteLoading(false);
        }
        if (result.status !== 'ok') {
          return;
        }

        const { data, requestedCode, resolvedCode } = result;
        setQuote({
          subtotal: data.subtotal,
          discount: data.discount,
          shippingFee: data.shippingFee,
          tax: data.tax,
          total: data.total,
          coupon: resolvedCode ? { code: resolvedCode, description: data.coupon?.description } : null,
          couponError: data.couponError,
        });
        setQuoteError(null);
        if (data.settings) {
          setSettings((prev) => ({ ...prev, ...data.settings }));
        }

        if (requestedCode) {
          if (data.couponError) {
            setCouponFeedback({ type: 'error', message: data.couponError });
            appliedCouponRef.current = '';
          } else if (resolvedCode) {
            appliedCouponRef.current = resolvedCode;
            setCouponFeedback({
              type: 'success',
              message: data.coupon?.description
                ? `Coupon "${resolvedCode}" applied: ${data.coupon.description}`
                : `Coupon "${resolvedCode}" applied! Discount activated.`,
            });
          }
        } else {
          appliedCouponRef.current = '';
          setCouponFeedback(null);
        }
      } catch (err) {
        if (!activeCheck()) return;
        setQuoteError(err.response?.data?.message || err.message || 'Unable to calculate quote for your cart items');
        setQuote(null);
        if (started) {
          setQuoteLoading(false);
        }
      }
    },
    [userKey]
  );

  useEffect(() => {
    mountedRef.current = true;
    let active = true;
    fetchQuote(appliedCouponRef.current, { isActive: () => active && mountedRef.current });
    return () => {
      active = false;
      mountedRef.current = false;
    };
  }, [fetchQuote, itemsSignature]);

  // Handle promo code submit
  const handleApplyPromo = (e) => {
    e.preventDefault();
    const trimmed = promoCode.trim();
    if (!trimmed) {
      appliedCouponRef.current = '';
      setCouponFeedback(null);
      fetchQuote('');
      return;
    }
    fetchQuote(trimmed);
  };

  // Validation
  const validateForm = () => {
    const errors = {};
    if (!formData.email.trim() || !/\S+@\S+\.\S+/.test(formData.email)) {
      errors.email = 'Please provide a valid email address';
    }
    if (!formData.phone.trim() || formData.phone.trim().length < 7) {
      errors.phone = 'Valid contact phone number is required';
    }
    if (!formData.firstName.trim()) errors.firstName = 'First name is required';
    if (!formData.lastName.trim()) errors.lastName = 'Last name is required';
    if (!formData.address.trim()) errors.address = 'Street address is required';
    if (!formData.city.trim()) errors.city = 'City is required';

    setFormErrors(errors);
    return Object.keys(errors).length === 0;
  };

  // Submit Real Order
  const handleProcessPayment = async (e) => {
    e.preventDefault();
    setSubmitError(null);

    if (isStaff) {
      setSubmitError(
        'Admin accounts cannot place store orders. Please sign in with a customer account.'
      );
      return;
    }

    if (!currentUser) {
      navigate('/login?redirect=/checkout');
      return;
    }

    if (!validateForm()) {
      window.scrollTo({ top: 300, behavior: 'smooth' });
      return;
    }

    const invalidItem = cartItems.find((item) => !item.variantId);
    if (invalidItem) {
      toast.error(`"${invalidItem.name || 'Item in bag'}" is missing a valid size/variant. Please re-select it before placing your order.`);
      return;
    }

    setIsProcessing(true);

    try {
      const orderPayload = {
        items: cartItems.map((item) => ({
          productId: item.productId || item.id,
          variantId: item.variantId || undefined,
          quantity: item.quantity,
        })),
        couponCode: quote?.coupon?.code || undefined,
        // Pass the actual selection. The server rechecks availability before reserving stock.
        paymentMethod,
        address: {
          fullName: `${formData.firstName.trim()} ${formData.lastName.trim()}`,
          phone: formData.phone.trim(),
          line1: formData.address.trim(),
          line2: formData.apartment.trim() || undefined,
          city: formData.city.trim(),
          state: formData.state.trim() || undefined,
          postalCode: formData.postalCode.trim() || undefined,
          country: formData.country || 'Pakistan',
        },
        customerNote: formData.customerNote.trim() || undefined,
        idempotencyKey: checkoutKeyRef.current,
      };

      const res = await api.post('/orders', orderPayload, {
        headers: { 'Idempotency-Key': checkoutKeyRef.current },
      });
      if (res.data?.data) {
        // A reserved card order is unpaid until Stripe sends a verified event.
        const order = res.data.data;
        if (order.payment?.method === 'card') {
          setOrderConfirmed(true);
          dispatch(clearCart());
          const orderPath = '/account/orders/' + order._id;
          navigate(orderPath, { replace: true });
          try {
            const checkout = await api.post('/orders/mine/' + order._id + '/checkout');
            window.location.assign(checkout.data.data.url);
          } catch {
            toast.error('Your order is reserved. Use Continue to Stripe to retry payment.');
          }
          return;
        }
        setConfirmedOrderData(order);
        setOrderConfirmed(true);
        dispatch(clearCart());
        window.scrollTo({ top: 0, behavior: 'smooth' });
        // Generate new key for next order
        checkoutKeyRef.current =
          typeof crypto !== 'undefined' && crypto.randomUUID
            ? crypto.randomUUID()
            : `chk-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;
      }
    } catch (err) {
      const msg =
        err.response?.data?.message ||
        err.response?.data?.error ||
        err.message ||
        'Unable to complete order. Please verify your items and bag.';
      setSubmitError(msg);
      window.scrollTo({ top: 200, behavior: 'smooth' });
    } finally {
      setIsProcessing(false);
    }
  };

  const copyOrderId = () => {
    if (confirmedOrderData?.orderNumber) {
      navigator.clipboard.writeText(confirmedOrderData.orderNumber);
      setCopiedOrderId(true);
      setTimeout(() => setCopiedOrderId(false), 2000);
    }
  };

  if (!isAuthReady) {
    return <SessionStatus label="Preparing checkout..." />;
  }

  return (
    <div className="min-h-dvh bg-[#faf7f2] text-[#14211d] pb-safe">
      {/* 1. Header Bar */}
      <div className="border-b border-[#e5dcce] bg-white sticky top-0 z-30 shadow-2xs">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 h-18 flex items-center justify-between">
          <Link
            to="/cart"
            className="flex items-center gap-2 text-xs font-semibold text-[#596b63] hover:text-[#0b3b2c] transition-colors"
          >
            <ArrowLeft className="h-4 w-4" />
            <span className="hidden sm:inline">Return to Bag</span>
          </Link>

          <Link to="/" className="flex items-center gap-2 group">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#0b3b2c] text-white shadow-xs">
              <ShoppingBag className="h-4 w-4" />
            </div>
            <div className="flex flex-col">
              <span className="font-serif text-xl font-black tracking-tight text-[#0b3b2c] leading-none">
                GLOME
              </span>
              <span className="text-[8px] uppercase tracking-[0.24em] text-[#708077] font-bold">
                {demo ? 'Demo Checkout' : 'Checkout'}
              </span>
            </div>
          </Link>

          <div className="flex items-center gap-1.5 text-xs font-medium text-emerald-800 bg-emerald-50 border border-emerald-200/80 rounded-full px-3 py-1">
            <ShieldCheck className="h-3.5 w-3.5 text-emerald-700" />
            <span className="font-semibold">{demo ? 'Preview' : 'Checkout'}</span>
          </div>
        </div>
      </div>

      {/* Make it clear before any information is entered that the order is for testing. */}
      {demo && (
        <p role="status" className="bg-forest px-4 py-3 text-center text-sm text-white">
          Demo store · Use sample contact details. Orders are saved for testing. No payment is collected.
        </p>
      )}

      {/* Staff Account Restriction Alert Card */}
      {isStaff && (
        <div className="bg-amber-500/10 border-b border-amber-500/30 px-4 py-4">
          <div className="mx-auto max-w-7xl flex items-start sm:items-center gap-3">
            <div className="h-9 w-9 rounded-xl bg-amber-500/20 text-amber-700 flex items-center justify-center shrink-0">
              <AlertTriangle className="h-5 w-5" />
            </div>
            <div className="flex-1">
              <h4 className="text-xs font-bold uppercase tracking-wider text-amber-900">
                Staff Account Detected ({currentUser.role.replace('_', ' ').toUpperCase()})
              </h4>
              <p className="text-xs text-amber-800 mt-0.5">
                Staff members ({currentUser.name} · {currentUser.email}) cannot place customer orders.
                To test or place a real purchase, please create or sign in with a dedicated customer account.
              </p>
            </div>
            <Link
              to="/login?redirect=/checkout"
              className="rounded-full bg-amber-600 px-4 py-1.5 text-xs font-bold text-white hover:bg-amber-700 transition-colors shrink-0"
            >
              Switch Account
            </Link>
          </div>
        </div>
      )}

      {/* Guest Authentication Prompt */}
      {!currentUser && (
        <div className="bg-emerald-500/10 border-b border-emerald-500/20 px-4 py-3">
          <div className="mx-auto max-w-7xl flex items-center justify-between gap-3 text-xs">
            <div className="flex items-center gap-2 text-emerald-950 font-medium">
              <UserCheck className="h-4 w-4 text-emerald-700" />
              <span>Signed in accounts enjoy automatic order tracking and saved delivery addresses.</span>
            </div>
            <Link
              to="/login?redirect=/checkout"
              className="font-bold text-[#0b3b2c] underline hover:text-[#124e3b] shrink-0"
            >
              Sign In to Continue
            </Link>
          </div>
        </div>
      )}

      {/* Main Checkout Grid */}
      <main className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 py-8 sm:py-12">
        <form onSubmit={handleProcessPayment} className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12">
          {/* Left Column: Form Details (7 cols) */}
          <div className="lg:col-span-7 space-y-8">
            {submitError && (
              <div className="rounded-2xl bg-rose-50 border border-rose-200 p-4 text-xs font-medium text-rose-800 flex items-start gap-3">
                <AlertCircle className="h-4 w-4 text-rose-600 shrink-0 mt-0.5" />
                <p>{submitError}</p>
              </div>
            )}

            {/* Step 1: Customer Info */}
            <div className="rounded-3xl bg-white p-6 sm:p-8 shadow-xs border border-gray-200/80 space-y-4">
              <div className="flex items-center justify-between">
                <h2 className="font-serif text-lg sm:text-xl font-bold text-[#14211d]">
                  1. Contact Information
                </h2>
                {currentUser && (
                  <span className="text-xs text-gray-500">
                    Logged in as <strong className="text-gray-800">{currentUser.email}</strong>
                  </span>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-gray-700 mb-1">Email Address *</label>
                  <input
                    type="email"
                    value={formData.email}
                    onChange={(e) => setFormData({ ...formData, email: e.target.value })}
                    placeholder="you@domain.com"
                    className={`w-full min-h-11 sm:min-h-0 rounded-xl border px-3.5 py-2.5 text-base sm:text-xs text-[#14211d] bg-[#fbf9f5] focus:bg-white focus:outline-none ${
                      formErrors.email ? 'border-rose-500' : 'border-gray-200 focus:border-[#0b3b2c]'
                    }`}
                  />
                  {formErrors.email && (
                    <p className="mt-1 text-[11px] font-semibold text-rose-600">{formErrors.email}</p>
                  )}
                </div>

                <div>
                  <label className="block text-xs font-semibold text-gray-700 mb-1">Phone Number *</label>
                  <input
                    type="tel"
                    value={formData.phone}
                    onChange={(e) => setFormData({ ...formData, phone: e.target.value })}
                    placeholder="+92 300 1234567"
                    className={`w-full min-h-11 sm:min-h-0 rounded-xl border px-3.5 py-2.5 text-base sm:text-xs text-[#14211d] bg-[#fbf9f5] focus:bg-white focus:outline-none ${
                      formErrors.phone ? 'border-rose-500' : 'border-gray-200 focus:border-[#0b3b2c]'
                    }`}
                  />
                  {formErrors.phone && (
                    <p className="mt-1 text-[11px] font-semibold text-rose-600">{formErrors.phone}</p>
                  )}
                </div>
              </div>
            </div>

            {/* Step 2: Shipping Address */}
            <div className="rounded-3xl bg-white p-6 sm:p-8 shadow-xs border border-gray-200/80 space-y-4">
              <h2 className="font-serif text-lg sm:text-xl font-bold text-[#14211d]">
                2. Delivery Destination
              </h2>

              <div className="space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-semibold text-gray-700 mb-1">First Name *</label>
                    <input
                      type="text"
                      value={formData.firstName}
                      onChange={(e) => setFormData({ ...formData, firstName: e.target.value })}
                      placeholder="First name"
                      className={`w-full min-h-11 sm:min-h-0 rounded-xl border px-3.5 py-2.5 text-base sm:text-xs text-[#14211d] bg-[#fbf9f5] focus:bg-white focus:outline-none ${
                        formErrors.firstName ? 'border-rose-500' : 'border-gray-200 focus:border-[#0b3b2c]'
                      }`}
                    />
                    {formErrors.firstName && (
                      <p className="mt-1 text-[11px] font-semibold text-rose-600">{formErrors.firstName}</p>
                    )}
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-gray-700 mb-1">Last Name *</label>
                    <input
                      type="text"
                      value={formData.lastName}
                      onChange={(e) => setFormData({ ...formData, lastName: e.target.value })}
                      placeholder="Last name"
                      className={`w-full min-h-11 sm:min-h-0 rounded-xl border px-3.5 py-2.5 text-base sm:text-xs text-[#14211d] bg-[#fbf9f5] focus:bg-white focus:outline-none ${
                        formErrors.lastName ? 'border-rose-500' : 'border-gray-200 focus:border-[#0b3b2c]'
                      }`}
                    />
                    {formErrors.lastName && (
                      <p className="mt-1 text-[11px] font-semibold text-rose-600">{formErrors.lastName}</p>
                    )}
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-gray-700 mb-1">Street Address *</label>
                  <input
                    type="text"
                    value={formData.address}
                    onChange={(e) => setFormData({ ...formData, address: e.target.value })}
                    placeholder="House / Street / Apartment details"
                    className={`w-full min-h-11 sm:min-h-0 rounded-xl border px-3.5 py-2.5 text-base sm:text-xs text-[#14211d] bg-[#fbf9f5] focus:bg-white focus:outline-none ${
                      formErrors.address ? 'border-rose-500' : 'border-gray-200 focus:border-[#0b3b2c]'
                    }`}
                  />
                  {formErrors.address && (
                    <p className="mt-1 text-[11px] font-semibold text-rose-600">{formErrors.address}</p>
                  )}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                  <div>
                    <label className="block text-xs font-semibold text-gray-700 mb-1">City *</label>
                    <input
                      type="text"
                      value={formData.city}
                      onChange={(e) => setFormData({ ...formData, city: e.target.value })}
                      placeholder="e.g. Lahore, Karachi"
                      className={`w-full min-h-11 sm:min-h-0 rounded-xl border px-3.5 py-2.5 text-base sm:text-xs text-[#14211d] bg-[#fbf9f5] focus:bg-white focus:outline-none ${
                        formErrors.city ? 'border-rose-500' : 'border-gray-200 focus:border-[#0b3b2c]'
                      }`}
                    />
                    {formErrors.city && (
                      <p className="mt-1 text-[11px] font-semibold text-rose-600">{formErrors.city}</p>
                    )}
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-gray-700 mb-1">Province / State</label>
                    <input
                      type="text"
                      value={formData.state}
                      onChange={(e) => setFormData({ ...formData, state: e.target.value })}
                      placeholder="e.g. Punjab, Sindh"
                      className="w-full min-h-11 sm:min-h-0 rounded-xl border border-gray-200 bg-[#fbf9f5] px-3.5 py-2.5 text-base sm:text-xs text-[#14211d] focus:border-[#0b3b2c] focus:bg-white focus:outline-none"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-gray-700 mb-1">Postal Code</label>
                    <input
                      type="text"
                      value={formData.postalCode}
                      onChange={(e) => setFormData({ ...formData, postalCode: e.target.value })}
                      placeholder="e.g. 54000"
                      className="w-full min-h-11 sm:min-h-0 rounded-xl border border-gray-200 bg-[#fbf9f5] px-3.5 py-2.5 text-base sm:text-xs text-[#14211d] focus:border-[#0b3b2c] focus:bg-white focus:outline-none"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-gray-700 mb-1">Delivery Notes (Optional)</label>
                  <input
                    type="text"
                    value={formData.customerNote}
                    onChange={(e) => setFormData({ ...formData, customerNote: e.target.value })}
                    placeholder="Special instructions for rider (e.g., ring bell twice)"
                    className="w-full min-h-11 sm:min-h-0 rounded-xl border border-gray-200 bg-[#fbf9f5] px-3.5 py-2.5 text-base sm:text-xs text-[#14211d] focus:border-[#0b3b2c] focus:bg-white focus:outline-none"
                  />
                </div>
              </div>
            </div>

            {/* Step 3: Payment Method */}
            <div className="rounded-3xl bg-white p-6 sm:p-8 shadow-xs border border-gray-200/80 space-y-6">
              <div className="flex items-center justify-between">
                <div>
                  <h2 className="font-serif text-lg sm:text-xl font-bold text-[#14211d]">
                    3. Payment Selection
                  </h2>
                  <p className="text-xs text-gray-500">
                    {demo ? 'Try the checkout without paying.' : 'Choose how you would like to pay.'}
                  </p>
                </div>
                <ShieldCheck className="h-6 w-6 text-[#0b3b2c]" />
              </div>

              {/* No raw card details are collected on the store domain. */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <button
                  type="button"
                  aria-pressed={paymentMethod === 'cod'} onClick={() => setPaymentMethod('cod')}
                  className={`p-4 rounded-2xl border-2 text-left transition-all flex items-start gap-3 cursor-pointer ${
                    paymentMethod === 'cod'
                      ? 'border-[#0b3b2c] bg-[#0b3b2c]/5 text-[#0b3b2c] font-bold shadow-2xs'
                      : 'border-gray-200 text-gray-600 hover:border-gray-300'
                  }`}
                >
                  <Truck className="h-5 w-5 shrink-0 mt-0.5 text-[#0b3b2c]" />
                  <div>
                    <span className="text-xs font-bold block text-gray-900">{demo ? 'Demo order' : 'Cash on delivery'}</span>
                    <span className="text-[11px] font-normal text-gray-500 block mt-0.5">
                      {demo ? 'No payment required.' : 'Pay the courier when your parcel arrives.'}
                    </span>
                  </div>
                </button>

                {/* Never offer a transfer when bank information is missing or disabled. */}
                {settings.paymentMethods?.includes('bank_transfer') && (
                <button
                  type="button" aria-pressed={paymentMethod === 'bank_transfer'}
                  onClick={() => setPaymentMethod('bank_transfer')}
                  className={`p-4 rounded-2xl border-2 text-left transition-all flex items-start gap-3 cursor-pointer ${
                    paymentMethod === 'bank_transfer'
                      ? 'border-[#0b3b2c] bg-[#0b3b2c]/5 text-[#0b3b2c] font-bold shadow-2xs'
                      : 'border-gray-200 text-gray-600 hover:border-gray-300'
                  }`}
                >
                  <Building2 className="h-5 w-5 shrink-0 mt-0.5 text-[#0b3b2c]" />
                  <div>
                    <span className="text-xs font-bold block text-gray-900">Direct Bank Transfer</span>
                    <span className="text-[11px] font-normal text-gray-500 block mt-0.5">
                      Transfer directly to our official corporate store account.
                    </span>
                  </div>
                </button>
                )}
                {settings.paymentMethods?.includes('card') && (
                  <button type="button" aria-pressed={paymentMethod === 'card'} onClick={() => setPaymentMethod('card')}
                    className="flex items-start gap-3 rounded-2xl border-2 border-gray-200 p-4 text-left text-forest aria-pressed:border-forest aria-pressed:bg-forest/5 sm:col-span-2">
                    <CreditCard className="mt-0.5 size-5 shrink-0" />
                    <span><strong className="block text-sm">Credit or debit card</strong>
                      <span className="text-xs text-ink-muted">Pay securely on Stripe, then return here to track your order.</span></span>
                  </button>
                )}
              </div>

              {/* Payment Details */}
              {!demo && paymentMethod === 'cod' && (
                <div className="p-4 rounded-2xl bg-emerald-50/70 border border-emerald-200 text-xs text-emerald-900 space-y-1">
                  <p className="font-bold">Cash on delivery</p>
                  <p className="text-emerald-800">
                    Please have the exact total of{' '}
                    <strong>{formatPrice(quote?.total ?? cartSubtotal)}</strong> ready for our courier.
                  </p>
                </div>
              )}

              {paymentMethod === 'bank_transfer' && (
                <div className="p-4 rounded-2xl bg-stone-50 border border-gray-200 text-xs text-stone-800 space-y-2">
                  <p className="font-bold text-gray-900">Official Store Bank Details:</p>
                  {settings.bankDetails && (settings.bankDetails.bankName || settings.bankDetails.accountTitle || settings.bankDetails.accountNumber || settings.bankDetails.iban) ? (
                    <>
                      <div className="font-mono text-[11px] space-y-1 text-gray-700">
                        {settings.bankDetails.bankName && <p><strong>Bank:</strong> {settings.bankDetails.bankName}</p>}
                        {settings.bankDetails.accountTitle && <p><strong>Title:</strong> {settings.bankDetails.accountTitle}</p>}
                        {settings.bankDetails.accountNumber && <p><strong>Account #:</strong> {settings.bankDetails.accountNumber}</p>}
                        {settings.bankDetails.iban && <p><strong>IBAN:</strong> {settings.bankDetails.iban}</p>}
                      </div>
                      {settings.bankDetails.instructions && (
                        <p className="text-[11px] text-gray-500">
                          {settings.bankDetails.instructions}
                        </p>
                      )}
                    </>
                  ) : (
                    <p className="text-gray-500 italic">Please contact support or check order confirmation for official bank transfer account details.</p>
                  )}
                </div>
              )}
            </div>
          </div>

          {/* Right Column: Order Summary (5 cols) */}
          <div className="lg:col-span-5 space-y-6 lg:sticky lg:top-24">
            <div className="rounded-3xl bg-white p-6 sm:p-8 shadow-xs border border-gray-200/80 space-y-6">
              <h3 className="font-serif text-lg font-bold text-[#14211d] flex items-center justify-between">
                <span>Order Summary</span>
                <span className="text-xs font-sans font-normal text-gray-500">
                  {cartItems.reduce((acc, i) => acc + i.quantity, 0)} item(s)
                </span>
              </h3>

              {/* Items List */}
              <div className="divide-y divide-gray-100 max-h-72 overflow-y-auto space-y-3 pr-1">
                {cartItems.map((item) => (
                  <div
                    key={`${item.id}-${item.size}-${item.color}`}
                    className="flex items-center gap-3.5 pt-3 first:pt-0"
                  >
                    <div className="relative h-16 w-16 shrink-0">
                      <div className="h-full w-full overflow-hidden rounded-2xl bg-stone-100 border border-gray-200">
                        <img src={imageUrl(item.image)} alt={item.name} className="h-full w-full object-cover" />
                      </div>
                      <span className="absolute -top-1.5 -right-1.5 flex h-5 w-5 items-center justify-center rounded-full bg-[#0b3b2c] text-[10px] font-bold text-white shadow-2xs">
                        {item.quantity}
                      </span>
                    </div>
                    <div className="flex-1 min-w-0">
                      <h4 className="text-xs font-bold text-[#14211d] truncate">{item.name}</h4>
                      <p className="text-[11px] text-gray-500">
                        Size: {item.size} • Color: {item.color}
                      </p>
                    </div>
                    <span className="text-xs font-bold text-[#14211d]">
                      {formatPrice(item.price * item.quantity)}
                    </span>
                  </div>
                ))}
              </div>

              {/* Promo Code Input */}
              <div className="space-y-2 pt-2 border-t border-gray-100">
                <div className="flex gap-2">
                  <input
                    type="text"
                    aria-label="Coupon code"
                    value={promoCode}
                    onChange={(e) => setPromoCode(e.target.value)}
                    placeholder="Coupon code"
                    className="min-w-0 flex-1 min-h-11 sm:min-h-0 rounded-xl border border-gray-200 bg-[#fbf9f5] px-3.5 py-2.5 sm:py-2 text-base sm:text-xs uppercase text-[#14211d] focus:border-[#0b3b2c] focus:bg-white focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={handleApplyPromo}
                    disabled={quoteLoading}
                    className="min-h-11 sm:min-h-0 shrink-0 rounded-xl bg-[#0b3b2c] px-4 py-2.5 sm:py-2 text-xs font-bold text-white hover:bg-[#124e3b] transition-colors cursor-pointer disabled:opacity-50"
                  >
                    Apply
                  </button>
                </div>
                {couponFeedback && (
                  <p
                    className={`text-[11px] font-semibold flex items-center gap-1 ${
                      couponFeedback.type === 'success' ? 'text-emerald-700' : 'text-rose-600'
                    }`}
                  >
                    {couponFeedback.type === 'success' && <Check className="h-3 w-3" />}
                    {couponFeedback.message}
                  </p>
                )}
              </div>

              {/* Financial Breakdown */}
              {quoteError ? (
                <div className="p-3 bg-rose-50 border border-rose-200 rounded-2xl text-xs text-rose-800 space-y-1.5">
                  <p className="font-bold flex items-center gap-1.5 text-rose-900">
                    <AlertCircle className="h-4 w-4 text-rose-600 shrink-0" />
                    Quote Calculation Error
                  </p>
                  <p>{quoteError}</p>
                  <button
                    type="button"
                    onClick={() => fetchQuote(appliedCouponRef.current, { force: true })}
                    className="text-rose-900 font-semibold underline hover:no-underline cursor-pointer"
                  >
                    Retry Quote
                  </button>
                </div>
              ) : quoteLoading ? (
                <div className="py-6 flex items-center justify-center gap-2 text-xs text-gray-500">
                  <div className="h-4 w-4 rounded-full border-2 border-[#0b3b2c] border-t-transparent animate-spin" />
                  <span>Calculating taxes & shipping...</span>
                </div>
              ) : quote ? (
                <div className="space-y-2 pt-2 border-t border-gray-100 text-xs">
                  <div className="flex justify-between text-gray-600">
                    <span>Subtotal</span>
                    <span className="font-semibold text-gray-900">{formatPrice(quote.subtotal)}</span>
                  </div>

                  {quote.discount > 0 && (
                    <div className="flex justify-between text-rose-600 font-semibold">
                      <span>Coupon Discount</span>
                      <span>-{formatPrice(quote.discount)}</span>
                    </div>
                  )}

                  <div className="flex justify-between text-gray-600">
                    <span>Delivery Shipping</span>
                    <span className="font-semibold text-gray-900">
                      {quote.shippingFee === 0 ? 'FREE' : formatPrice(quote.shippingFee)}
                    </span>
                  </div>

                  <div className="flex justify-between text-gray-600">
                    <span>Estimated Tax ({settings.taxRate ?? 0}%)</span>
                    <span className="font-semibold text-gray-900">{formatPrice(quote.tax)}</span>
                  </div>

                  <div className="pt-3 border-t border-gray-200 flex items-center justify-between text-base font-extrabold text-[#14211d]">
                    <span>Total Due</span>
                    <span className="text-[#0b3b2c] font-serif text-xl sm:text-2xl">
                      {formatPrice(quote.total)}
                    </span>
                  </div>
                </div>
              ) : null}

              {/* Submit Order Button */}
              <button
                type="submit"
                disabled={isProcessing || isStaff || quoteLoading || !quote || Boolean(quoteError)}
                className={`w-full flex items-center justify-center gap-2 rounded-full py-4 px-6 text-sm font-bold text-white transition-all shadow-md ${
                  isStaff || quoteLoading || !quote || Boolean(quoteError)
                    ? 'bg-gray-400 cursor-not-allowed'
                    : 'bg-[#0b3b2c] hover:bg-[#124e3b] shadow-[#0b3b2c]/20 hover:scale-[1.01] active:scale-[0.98] cursor-pointer'
                }`}
              >
                {isProcessing ? (
                  <div className="flex items-center gap-2">
                    <div className="h-4 w-4 rounded-full border-2 border-white border-t-transparent animate-spin" />
                    <span>Placing Order...</span>
                  </div>
                ) : isStaff ? (
                  <span>Staff Account Restricted</span>
                ) : (
                  <>
                    <Lock className="h-4 w-4" />
                    <span>{demo ? 'Place demo order' : paymentMethod === 'card' ? 'Continue to Stripe' : 'Confirm Order'}{quote ? ` · ${formatPrice(quote.total)}` : ''}</span>
                  </>
                )}
              </button>

              <div className="space-y-2 pt-2 text-center text-[11px] text-gray-500">
                <div className="flex items-center justify-center gap-1.5 text-emerald-800 font-semibold">
                  <ShieldCheck className="h-3.5 w-3.5" />
                  <span>14-Day Doorstep Replacement Guarantee</span>
                </div>
                <p>Delivery verified by Glome Dispatch & Logistics.</p>
              </div>
            </div>
          </div>
        </form>
      </main>

      {/* Confirmation Modal / Screen */}
      <AnimatePresence>
        {orderConfirmed && confirmedOrderData && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs">
            <motion.div
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
              className="w-full max-w-lg rounded-3xl bg-white p-6 sm:p-8 shadow-2xl border border-gray-100 space-y-6 overflow-hidden"
            >
              <div className="text-center space-y-2">
                <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-emerald-100 text-emerald-700">
                  <CheckCircle2 className="h-8 w-8" />
                </div>
                <h3 className="font-serif text-2xl font-bold text-gray-900">{confirmedOrderData.isDemo ? 'Demo order saved' : 'Order confirmed'}</h3>
                <p className="text-xs text-gray-600">
                  {confirmedOrderData.isDemo ? 'Your test order is saved in your account. No payment is due.' : 'Thank you for shopping with Glome. You can track this order in your account.'}
                </p>
                <div className="inline-flex items-center gap-2 rounded-full bg-stone-100 px-4 py-1.5 border border-gray-200">
                  <span className="text-xs font-mono font-bold text-[#0b3b2c]">
                    Order #{confirmedOrderData.orderNumber}
                  </span>
                  <button
                    type="button"
                    onClick={copyOrderId}
                    className="p-1 text-gray-500 hover:text-[#0b3b2c]"
                    title="Copy Order ID"
                  >
                    {copiedOrderId ? <Check className="h-3.5 w-3.5 text-emerald-600" /> : <Copy className="h-3.5 w-3.5" />}
                  </button>
                </div>
              </div>

              <div className="rounded-2xl bg-stone-50 p-4 border border-gray-200 text-xs space-y-2">
                <div className="flex justify-between font-bold text-gray-900 border-b border-gray-200 pb-2">
                  <span>Total Amount</span>
                  <span>{formatPrice(confirmedOrderData.total)}</span>
                </div>
                <div className="flex justify-between text-gray-600">
                  <span>Payment Method</span>
                  <span className="font-semibold text-gray-900">
                    {confirmedOrderData.isDemo ? 'Demo' : confirmedOrderData.payment?.method === 'bank_transfer'
                      ? 'Direct Bank Transfer'
                      : 'Cash on Delivery'}
                  </span>
                </div>
                <div className="flex justify-between text-gray-600">
                  <span>Deliver To</span>
                  <span className="font-semibold text-gray-900 text-right truncate max-w-[200px]">
                    {confirmedOrderData.shippingAddress?.fullName},{' '}
                    {confirmedOrderData.shippingAddress?.city}
                  </span>
                </div>
              </div>

              <div className="flex gap-3">
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="flex-1 rounded-full border border-gray-300 bg-white py-3 px-4 text-xs font-bold text-gray-800 hover:bg-gray-50"
                >
                  Print Receipt
                </button>
                <button
                  type="button"
                  onClick={() => navigate('/shop')}
                  className="flex-1 rounded-full bg-[#0b3b2c] py-3 px-4 text-xs font-bold text-white hover:bg-[#124e3b]"
                >
                  Continue Shopping
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
}
