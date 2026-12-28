import { useState } from 'react';
import { Link, useNavigate, useLocation } from 'react-router-dom';
import { useDispatch } from 'react-redux';
import {
  Sparkles,
  ArrowRight,
  Eye,
  EyeOff,
  Lock,
  Mail,
  Truck,
  RotateCcw,
  ShieldCheck,
} from 'lucide-react';
import { setCredentials } from '@/features/auth/authSlice';
import { setCartUser } from '@/features/cart/cartSlice';
import { HOME_BY_ROLE } from '@/constants/roles';
import { post, getErrorMessage } from '@/lib/api';
import SocialAuthButtons from '@/features/auth/components/SocialAuthButtons';

export default function LoginPage() {
  const navigate = useNavigate();
  const location = useLocation();
  const dispatch = useDispatch();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [rememberMe, setRememberMe] = useState(true);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const getSafeDestination = (user) => {
    const searchParams = new URLSearchParams(location.search);
    const redirectQuery = searchParams.get('redirect');

    let candidate = null;
    if (location.state?.from) {
      if (typeof location.state.from === 'string') {
        candidate = location.state.from;
      } else if (location.state.from.pathname) {
        candidate = `${location.state.from.pathname}${location.state.from.search || ''}`;
      }
    } else if (redirectQuery) {
      candidate = redirectQuery;
    }

    // Security check: validate candidate is a relative path starting with a single '/'
    // to strictly prohibit open redirects like '//evil.com' or 'javascript:' or protocols
    if (
      candidate &&
      typeof candidate === 'string' &&
      candidate.startsWith('/') &&
      !candidate.startsWith('//') &&
      !candidate.includes('\\')
    ) {
      return candidate;
    }

    return HOME_BY_ROLE[user.role] || '/';
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    const trimmedEmail = email.trim();
    if (!trimmedEmail || !password) {
      setError('Please provide both email and password.');
      return;
    }

    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailRegex.test(trimmedEmail)) {
      setError('Please enter a valid email address.');
      return;
    }

    setLoading(true);

    try {
      const res = await post('/auth/login', { email: trimmedEmail, password, rememberMe });
      const { accessToken, user } = res.data;
      // Switch cart scope before setting credentials so routes immediately see user's bag.
      dispatch(setCartUser(user._id || user.id));
      dispatch(setCredentials({ accessToken, user }));
      if (user.mustChangePassword) {
        navigate('/first-login', { replace: true });
        return;
      }
      const destination = getSafeDestination(user);
      navigate(destination, { replace: true });
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-dvh flex bg-[#faf7f2]">
      {/* Left Column: Brand & Lifestyle Showcase (Hidden on small mobile) */}
      <div className="hidden lg:flex lg:w-1/2 relative bg-[#0b3b2c] overflow-hidden text-white flex-col justify-between p-12 xl:p-16">
        {/* Background photo with overlay */}
        <img
          src="/images/auth-hero.jpg"
          alt="Glome luxury collection"
          className="absolute inset-0 h-full w-full object-cover opacity-35 filter brightness-90"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-[#06261b] via-[#0b3b2c]/85 to-[#0b3b2c]/75 pointer-events-none" />

        {/* Top: Logo */}
        <div className="relative z-10">
          <Link to="/" className="inline-flex items-center gap-2.5 group">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-white text-[#0b3b2c] shadow-md group-hover:scale-105 transition-transform">
              <Sparkles className="h-5 w-5" />
            </div>
            <div className="flex flex-col">
              <span className="font-serif text-2xl font-bold tracking-tight text-white leading-none">
                GLOME
              </span>
              <span className="text-[9px] uppercase tracking-[0.25em] text-[#dce7e2] font-semibold mt-0.5">
                Online Mall
              </span>
            </div>
          </Link>
        </div>

        {/* Center: Editorial Quote */}
        <div className="relative z-10 max-w-lg space-y-4">
          <span className="inline-block rounded-full bg-white/10 px-3.5 py-1 text-xs font-semibold tracking-wider text-[#dce7e2]">
            Timeless Wardrobe Essentials
          </span>
          <h2 className="font-serif text-3xl xl:text-4xl font-bold leading-tight text-white">
            &ldquo;Style is a way to say who you are without having to speak.&rdquo;
          </h2>
          <p className="text-sm text-[#dce7e2] leading-relaxed">
            Join over 50,000 discerning shoppers who trust Glome for curated footwear, artisanal
            apparel, and elevated lifestyle essentials.
          </p>
        </div>

        {/* Bottom: Perks Bar */}
        <div className="relative z-10 pt-8 border-t border-white/15 grid grid-cols-3 gap-4 text-xs text-[#dce7e2]">
          <div className="flex items-center gap-2">
            <Truck className="h-4 w-4 text-[#cf7a3a]" />
            <span>Free Shipping &gt; $75</span>
          </div>
          <div className="flex items-center gap-2">
            <RotateCcw className="h-4 w-4 text-[#cf7a3a]" />
            <span>14-Day Easy Returns</span>
          </div>
          <div className="flex items-center gap-2">
            <ShieldCheck className="h-4 w-4 text-[#cf7a3a]" />
            <span>100% Genuine</span>
          </div>
        </div>
      </div>

      {/* Right Column: Authentication Form */}
      <div className="w-full lg:w-1/2 flex flex-col justify-between p-6 sm:p-12 xl:p-16 overflow-y-auto">
        {/* Top: Back Link */}
        <div className="flex items-center justify-between">
          <Link
            to="/"
            className="text-xs font-semibold text-[#596b63] hover:text-[#0b3b2c] flex items-center gap-1 transition-colors"
          >
            &larr; Back to store
          </Link>

          <span className="text-xs text-[#708077]">
            Don&apos;t have an account?{' '}
            <Link to="/register" className="font-bold text-[#0b3b2c] hover:underline">
              Sign Up
            </Link>
          </span>
        </div>

        {/* Center Form Container */}
        <div className="mx-auto w-full max-w-md py-8 space-y-6">
          <div className="space-y-2">
            <h1 className="font-serif text-3xl font-bold text-[#012D1D]">Welcome Back</h1>
            <p className="text-xs sm:text-sm text-gray-500">
              Sign in to manage your bag, track orders, or access your account.
            </p>
          </div>



          {error && (
            <div role="alert" aria-live="polite" className="rounded-xl bg-rose-50 border border-rose-200 p-3 text-xs text-rose-700">
              {error}
            </div>
          )}

          {/* Use the same cart ownership and safe destination as password sign-in. */}
          <SocialAuthButtons rememberMe={rememberMe} disabled={loading} onError={setError} onSuccess={({ accessToken, user }) => {
            dispatch(setCartUser(user._id || user.id));
            dispatch(setCredentials({ accessToken, user }));
            navigate(getSafeDestination(user), { replace: true });
          }} />

          {/* Form */}
          <form onSubmit={handleSubmit} className="space-y-4">
            {/* Email */}
            <div>
              <label htmlFor="login-email" className="block text-xs font-bold text-[#012D1D] mb-1.5">
                Email Address
              </label>
              <div className="relative">
                <input
                  id="login-email"
                  type="email"
                  autoComplete="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@example.com"
                  className="w-full min-h-11 rounded-xl border border-gray-200 bg-white py-2.5 pl-10 pr-4 text-base sm:text-sm text-[#012D1D] placeholder-gray-400 focus:border-[#012D1D] focus:outline-none transition-all"
                />
                <Mail className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-gray-400" aria-hidden="true" />
              </div>
            </div>

            {/* Password */}
            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label htmlFor="login-password" className="text-xs font-bold text-[#012D1D]">Password</label>
                <Link
                  to="/forgot-password"
                  className="text-[11px] font-semibold text-[#8E4E14] hover:underline"
                >
                  Forgot password?
                </Link>
              </div>
              <div className="relative">
                <input
                  id="login-password"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="current-password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                  className="w-full min-h-11 rounded-xl border border-gray-200 bg-white py-2.5 pl-10 pr-12 sm:pr-11 text-base sm:text-sm text-[#012D1D] placeholder-gray-400 focus:border-[#012D1D] focus:outline-none transition-all"
                />
                <Lock className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-gray-400" aria-hidden="true" />
                <button
                  type="button"
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                  onClick={() => setShowPassword(!showPassword)}
                  className="absolute right-0.5 sm:right-1.5 top-1/2 -translate-y-1/2 grid size-11 sm:size-9 place-items-center text-gray-400 hover:text-gray-600 cursor-pointer"
                >
                  {showPassword ? <EyeOff className="h-4 w-4" aria-hidden="true" /> : <Eye className="h-4 w-4" aria-hidden="true" />}
                </button>
              </div>
            </div>

            {/* Remember Me */}
            <div className="flex items-center">
              <label className="inline-flex min-h-11 sm:min-h-0 items-center gap-2.5 text-xs text-[#596b63] cursor-pointer">
                <input
                  type="checkbox"
                  checked={rememberMe}
                  onChange={(e) => setRememberMe(e.target.checked)}
                  className="relative h-4 w-4 rounded border-gray-300 text-[#012D1D] focus:ring-[#012D1D] before:absolute before:-inset-3.5 sm:before:hidden"
                />
                <span>Remember me for 30 days</span>
              </label>
            </div>

            {/* Submit Button */}
            <button
              type="submit"
              disabled={loading}
              className="w-full flex items-center justify-center gap-2 rounded-xl py-3.5 min-h-[44px] text-xs sm:text-sm font-bold text-white shadow-md transition-all active:scale-98 disabled:opacity-60 cursor-pointer hover:opacity-90"
              style={{ backgroundColor: '#012D1D' }}
            >
              {loading ? (
                <span>Signing in...</span>
              ) : (
                <>
                  <span>Sign In</span>
                  <ArrowRight className="h-4 w-4" />
                </>
              )}
            </button>
          </form>
        </div>

        {/* Footer info */}
        <div className="pt-4 text-center text-[11px] text-[#708077]">
          Protected by TLS encryption. By signing in, you agree to Glome&apos;s{' '}
          <Link to="/terms" className="underline hover:text-[#012D1D]">
            Terms of Service
          </Link>{' '}
          and{' '}
          <Link to="/privacy" className="underline hover:text-[#012D1D]">
            Privacy Policy
          </Link>
          .
        </div>
      </div>
    </div>
  );
}
