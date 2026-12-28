import { usePublicSettings } from '@/lib/usePublicSettings';
import { paymentLabels } from '@/lib/paymentLabels';
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { ShoppingBag as BagIcon, ArrowUp, CheckCircle2 } from 'lucide-react';
import { post, getErrorMessage } from '@/lib/api';

export default function Footer() {
  // The footer must reflect the live checkout configuration, including demo mode.
  const { data: settings } = usePublicSettings();
  const methods = paymentLabels(settings);
  const [email, setEmail] = useState('');
  const [subscribed, setSubscribed] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const handleSubscribe = async (e) => {
    e.preventDefault();
    if (!email) return;
    setLoading(true);
    setError('');
    try {
      await post('/newsletter/subscribe', { email });
      setSubscribed(true);
      setEmail('');
    } catch (err) {
      setError(getErrorMessage(err) || 'Subscription failed');
    } finally {
      setLoading(false);
    }
  };

  const scrollToTop = () => {
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  return (
    <footer className="relative bg-[#0b3b2c] flow-root text-white border-t border-[#082e22] text-xs">
      {/* Store navigation stays usable on narrow screens. */}
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 pt-12 pb-7 lg:pt-16">
        <div className="grid grid-cols-2 lg:grid-cols-6 gap-x-4 gap-y-9 xl:gap-10">
          {/* Brand Info */}
          <div className="col-span-2 lg:col-span-2 space-y-4">
            <Link to="/" className="flex items-center gap-2.5 group">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-white text-[#0b3b2c] shadow-md shadow-black/10 group-hover:scale-105 transition-transform">
                <BagIcon className="h-5 w-5" />
              </div>
              <div className="flex flex-col">
                <span className="font-serif text-2xl font-bold tracking-tight text-white leading-none">
                  GLOME
                </span>
                <span className="text-[10px] uppercase tracking-widest text-[#dce7e2] font-medium mt-0.5">
                  {settings?.store?.demo ? 'Demo Store' : 'Online Mall'}
                </span>
              </div>
            </Link>

            <p className="text-xs text-[#dce7e2] max-w-sm leading-relaxed">
              Explore shoes, hoodies, shirts, T-shirts and everyday leather goods.
            </p>

          </div>

          {/* Quick Links */}
          <div className="space-y-3">
            <h4 className="font-serif text-sm font-bold text-white tracking-wide">Quick Links</h4>
            <ul className="space-y-2 text-[#dce7e2]">
              <li>
                <Link to="/" className="inline-flex min-h-11 items-center hover:text-white transition-colors">
                  Home
                </Link>
              </li>
              <li>
                <Link to="/shop" className="inline-flex min-h-11 items-center hover:text-white transition-colors">
                  Shop All
                </Link>
              </li>
              <li>
                <Link to="/men" className="inline-flex min-h-11 items-center hover:text-white transition-colors">
                  Men&apos;s Clothing
                </Link>
              </li>
              <li>
                <Link to="/women" className="inline-flex min-h-11 items-center hover:text-white transition-colors">
                  Women&apos;s Wear
                </Link>
              </li>
              <li>
                <Link to="/shoes" className="inline-flex min-h-11 items-center hover:text-white transition-colors">
                  Shoes
                </Link>
              </li>
              <li>
                <Link to="/accessories" className="inline-flex min-h-11 items-center hover:text-white transition-colors">
                  Accessories
                </Link>
              </li>
              <li>
                <Link to="/about" className="inline-flex min-h-11 items-center hover:text-white transition-colors">
                  About Us
                </Link>
              </li>
              <li>
                <Link to="/contact" className="inline-flex min-h-11 items-center hover:text-white transition-colors">
                  Contact
                </Link>
              </li>
            </ul>
          </div>

          {/* Customer Care */}
          <div className="space-y-3">
            <h4 className="font-serif text-sm font-bold text-white tracking-wide">Customer Care</h4>
            <ul className="space-y-2 text-[#dce7e2]">
              <li>
                <Link to="/faqs" className="inline-flex min-h-11 items-center hover:text-white transition-colors">
                  FAQs
                </Link>
              </li>
              <li>
                <Link to="/shipping" className="inline-flex min-h-11 items-center hover:text-white transition-colors">
                  Shipping &amp; Delivery
                </Link>
              </li>
              <li>
                <Link to="/returns" className="inline-flex min-h-11 items-center hover:text-white transition-colors">
                  Returns &amp; Refunds
                </Link>
              </li>
              <li>
                <Link to="/track-order" className="inline-flex min-h-11 items-center hover:text-white transition-colors">
                  Track Order
                </Link>
              </li>
              <li>
                <Link to="/contact" className="inline-flex min-h-11 items-center hover:text-white transition-colors">
                  Contact Us
                </Link>
              </li>
            </ul>
          </div>

          {/* Give the newsletter form a full row on small screens. */}
          <div className="col-span-2 space-y-3">
            <h4 className="font-serif text-sm font-bold text-white tracking-wide">
              Get Exclusive Offers
            </h4>
            <p className="text-[#dce7e2] leading-relaxed">
              Subscribe to get the latest updates, special offers and style inspiration.
            </p>
            {subscribed ? (
              <div className="flex items-center gap-2 text-xs text-[#7dd3fc] py-2">
                <CheckCircle2 className="h-4 w-4 text-emerald-400" />
                <span>Thank you for subscribing! Check your inbox.</span>
              </div>
            ) : (
              <form onSubmit={handleSubscribe} className="pt-1 flex flex-col gap-2">
                <div className="flex flex-wrap gap-2">
                  <input
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="Enter your email address"
                    aria-label="Email address"
                    className="min-w-0 flex-[1_1_10rem] rounded-lg bg-white py-3 px-3 text-base sm:text-xs text-[#14211d] placeholder-gray-500 focus:outline-2 focus:outline-offset-2 focus:outline-white"
                    disabled={loading}
                  />
                  <button
                    type="submit"
                    disabled={loading}
                    className="min-h-11 rounded-lg bg-cream px-4 py-3 text-xs font-bold text-forest hover:bg-white transition-colors disabled:opacity-50 cursor-pointer"
                  >
                    {loading ? 'Subscribing...' : 'Subscribe'}
                  </button>
                </div>
                {error && <p role="alert" className="text-[11px] text-red-300">{error}</p>}
              </form>
            )}
          </div>
        </div>

        {/* In demo mode, identify sample data instead of advertising a way to pay. */}
        {settings?.store?.demo ? (
          <p className="mt-10 border-t border-white/10 pt-6 text-center text-[#dce7e2] sm:text-left">
            Demo store · Products, ratings and sales figures are examples. No payments are collected.
          </p>
        ) : methods.length > 0 && (
          <div className="mt-10 flex flex-col items-center justify-between gap-4 border-t border-white/10 pt-6 text-xs text-[#dce7e2] sm:flex-row">
            <span>Available payment methods</span>
            <div className="flex flex-wrap justify-center gap-2.5 text-[10px] font-extrabold uppercase text-white/90">
              {methods.map((method) => <span key={method} className="rounded-lg bg-white/10 px-2.5 py-1">{method}</span>)}
            </div>
          </div>
        )}

        {/* Bottom copyright & legal */}
        <div className="mt-6 pt-6 border-t border-white/10 flex flex-col sm:flex-row items-center justify-between gap-4 text-[#dce7e2]">
          <p>&copy; {new Date().getFullYear()} Glome. All rights reserved.</p>
          <div className="flex items-center gap-6">
            <Link to="/privacy" className="inline-flex min-h-11 items-center hover:text-white transition-colors">
              Privacy Policy
            </Link>
            <span className="text-white/20">|</span>
            <Link to="/terms" className="inline-flex min-h-11 items-center hover:text-white transition-colors">
              Terms &amp; Conditions
            </Link>
          </div>
        </div>
      </div>

      {/* Keep back-to-top clear of the mobile bottom navigation bar and safe area. */}
      <div className="pb-24 md:pb-8 pb-safe-flush">
        <button
          type="button"
          onClick={scrollToTop}
          aria-label="Scroll to top"
          className="mx-auto size-11 rounded-full bg-white text-[#0b3b2c] shadow-lg hover:shadow-xl hover:scale-105 active:scale-95 transition-all flex items-center justify-center border border-[#e4ded3] cursor-pointer"
        >
          <ArrowUp className="h-5 w-5" aria-hidden="true" />
        </button>
      </div>
    </footer>
  );
}
