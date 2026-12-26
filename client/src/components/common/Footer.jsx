import { useState } from 'react';
import { Link } from 'react-router-dom';
import { ShoppingBag as BagIcon, ArrowUp, CheckCircle2 } from 'lucide-react';
import { post, getErrorMessage } from '@/lib/api';

export default function Footer() {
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
    <footer className="relative bg-[#0b3b2c] text-white border-t border-[#082e22] text-xs">
      {/* Store navigation stays usable on narrow screens. */}
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 py-14 lg:py-18">
        <div className="grid grid-cols-1 min-[420px]:grid-cols-2 lg:grid-cols-5 gap-8 lg:gap-12">
          {/* Brand Info */}
          <div className="min-[420px]:col-span-2 lg:col-span-2 space-y-4">
            <Link to="/" className="flex items-center gap-2.5 group">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-white text-[#0b3b2c] shadow-md shadow-black/10 group-hover:scale-105 transition-transform">
                <BagIcon className="h-5 w-5" />
              </div>
              <div className="flex flex-col">
                <span className="font-serif text-2xl font-bold tracking-tight text-white leading-none">
                  GLOME
                </span>
                <span className="text-[10px] uppercase tracking-widest text-[#dce7e2] font-medium mt-0.5">
                  Online Mall
                </span>
              </div>
            </Link>

            <p className="text-xs text-[#dce7e2] max-w-sm leading-relaxed">
              Your one-stop destination for fashion, lifestyle and more. Quality products, better
              living.
            </p>

          </div>

          {/* Quick Links */}
          <div className="space-y-3">
            <h4 className="font-serif text-sm font-bold text-white tracking-wide">Quick Links</h4>
            <ul className="space-y-2 text-[#dce7e2]">
              <li>
                <Link to="/" className="hover:text-white transition-colors">
                  Home
                </Link>
              </li>
              <li>
                <Link to="/shop" className="hover:text-white transition-colors">
                  Shop All
                </Link>
              </li>
              <li>
                <Link to="/men" className="hover:text-white transition-colors">
                  Men&apos;s Clothing
                </Link>
              </li>
              <li>
                <Link to="/women" className="hover:text-white transition-colors">
                  Women&apos;s Wear
                </Link>
              </li>
              <li>
                <Link to="/shoes" className="hover:text-white transition-colors">
                  Footwear
                </Link>
              </li>
              <li>
                <Link to="/accessories" className="hover:text-white transition-colors">
                  Accessories
                </Link>
              </li>
              <li>
                <Link to="/about" className="hover:text-white transition-colors">
                  About Us
                </Link>
              </li>
              <li>
                <Link to="/contact" className="hover:text-white transition-colors">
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
                <Link to="/faqs" className="hover:text-white transition-colors">
                  FAQs
                </Link>
              </li>
              <li>
                <Link to="/shipping" className="hover:text-white transition-colors">
                  Shipping &amp; Delivery
                </Link>
              </li>
              <li>
                <Link to="/returns" className="hover:text-white transition-colors">
                  Returns &amp; Refunds
                </Link>
              </li>
              <li>
                <Link to="/track-order" className="hover:text-white transition-colors">
                  Track Order
                </Link>
              </li>
              <li>
                <Link to="/contact" className="hover:text-white transition-colors">
                  Contact Us
                </Link>
              </li>
            </ul>
          </div>

          {/* Give the newsletter form a full row on small screens. */}
          <div className="min-[420px]:col-span-2 lg:col-span-1 space-y-3">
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
                <div className="relative flex items-center">
                  <input
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="Enter your email address"
                    aria-label="Email address"
                    className="w-full rounded-lg bg-white py-2.5 pl-3 pr-24 text-xs text-[#14211d] placeholder-gray-400 focus:outline-none"
                    disabled={loading}
                  />
                  <button
                    type="submit"
                    disabled={loading}
                    className="absolute right-1 top-1 bottom-1 rounded-md bg-[#0b3b2c] px-3.5 text-[11px] font-semibold text-white hover:bg-[#124e3b] transition-colors disabled:opacity-50"
                  >
                    {loading ? 'Subscribing...' : 'Subscribe'}
                  </button>
                </div>
                {error && <p className="text-[11px] text-red-300">{error}</p>}
              </form>
            )}
          </div>
        </div>

        {/* Payment Icons */}
        <div className="mt-10 pt-6 border-t border-white/10 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-[#dce7e2]/70">
          <span>Available payment methods</span>
          <div className="flex flex-wrap items-center gap-2.5 text-[10px] font-extrabold text-white/90">
            <span className="bg-white/10 px-2.5 py-1 rounded-lg">CASH ON DELIVERY</span>
            <span className="bg-white/10 px-2.5 py-1 rounded-lg">BANK TRANSFER</span>
          </div>
        </div>

        {/* Bottom copyright & legal */}
        <div className="mt-6 pt-6 border-t border-white/10 flex flex-col sm:flex-row items-center justify-between gap-4 text-[#dce7e2]/70">
          <p>&copy; {new Date().getFullYear()} Glome. All rights reserved.</p>
          <div className="flex items-center gap-6">
            <Link to="/privacy" className="hover:text-white transition-colors">
              Privacy Policy
            </Link>
            <span className="text-white/20">|</span>
            <Link to="/terms" className="hover:text-white transition-colors">
              Terms &amp; Conditions
            </Link>
          </div>
        </div>
      </div>

      {/* Floating Scroll to Top button positioned cleanly above concierge chat */}
      <button
        type="button"
        onClick={scrollToTop}
        aria-label="Scroll to top"
        className="fixed bottom-24 right-4 sm:right-6 z-40 h-10 w-10 rounded-full bg-white text-[#0b3b2c] shadow-lg hover:shadow-xl hover:scale-105 active:scale-95 transition-all flex items-center justify-center border border-[#e4ded3] cursor-pointer"
      >
        <ArrowUp className="h-5 w-5" />
      </button>
    </footer>
  );
}
