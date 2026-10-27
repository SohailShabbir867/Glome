import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Search, Package, Truck, CheckCircle2, AlertCircle, ArrowRight } from 'lucide-react';
import { useSelector } from 'react-redux';
import { selectCurrentUser } from '@/features/auth/authSlice';
import { get, getErrorMessage } from '@/lib/api';
import { money, timeAgo } from '@/lib/format';

export default function TrackOrderPage() {
  const user = useSelector(selectCurrentUser);
  const [orderQuery, setOrderQuery] = useState('');
  const [loading, setLoading] = useState(false);
  const [orderResult, setOrderResult] = useState(null);
  const [error, setError] = useState('');

  const handleTrack = async (e) => {
    e.preventDefault();
    if (!orderQuery.trim()) return;
    setError('');
    setOrderResult(null);
    setLoading(true);

    try {
      if (user) {
        const queryTerm = orderQuery.trim();
        // Query user's orders with targeted orderNumber filter (CL-015 fix)
        const res = await get('/orders/mine', { params: { orderNumber: queryTerm, limit: 50 } });
        let orders = Array.isArray(res?.data) ? res.data : res?.data?.orders || [];
        let found = orders.find(
          (o) =>
            o.orderNumber?.toLowerCase() === queryTerm.toLowerCase() ||
            o._id === queryTerm,
        );

        // If not found by exact orderNumber, search by general q
        if (!found) {
          const searchRes = await get('/orders/mine', { params: { q: queryTerm, limit: 50 } });
          orders = Array.isArray(searchRes?.data) ? searchRes.data : searchRes?.data?.orders || [];
          found = orders.find(
            (o) =>
              o.orderNumber?.toLowerCase() === queryTerm.toLowerCase() ||
              o._id === queryTerm,
          );
        }

        if (found) {
          setOrderResult(found);
        } else {
          setError(`No order found matching "${queryTerm}". Check your order number and try again.`);
        }
      } else {
        setError('Please sign in to view detailed order tracking and real-time shipment updates.');
      }
    } catch (err) {
      setError(getErrorMessage(err) || 'Unable to retrieve tracking information at this time.');
    } finally {
      setLoading(false);
    }
  };

  const getStatusStep = (status) => {
    switch (status) {
      case 'pending': return 1;
      case 'confirmed': return 2;
      case 'processing': return 3;
      case 'shipped': return 4;
      case 'delivered': return 5;
      default: return 1;
    }
  };

  return (
    <main className="min-h-screen bg-cream py-14 px-4 sm:px-6 lg:px-8">
      <div className="mx-auto max-w-3xl space-y-8">
        <div className="text-center space-y-3">
          <span className="text-xs font-bold uppercase tracking-widest text-caramel">Shipment Status</span>
          <h1 className="font-serif text-4xl sm:text-5xl font-bold text-forest">Track Your Order</h1>
          <p className="text-ink-muted text-sm max-w-md mx-auto">
            Enter your Glome order number (e.g. GL-261025-12345) to inspect fulfillment progress and delivery status.
          </p>
        </div>

        <form onSubmit={handleTrack} className="bg-white p-6 rounded-3xl border border-line shadow-card space-y-4">
          <div className="relative">
            <input
              type="text"
              value={orderQuery}
              onChange={(e) => setOrderQuery(e.target.value)}
              placeholder="Enter your order number (e.g. GL-261025-12345)"
              className="w-full rounded-2xl border border-line py-3.5 pl-11 pr-28 text-sm placeholder-gray-400 focus:outline-none focus:border-forest"
              required
            />
            <Search className="absolute left-4 top-1/2 -translate-y-1/2 h-5 w-5 text-gray-400" />
            <button
              type="submit"
              disabled={loading}
              className="absolute right-2 top-2 bottom-2 rounded-xl bg-[#0b3b2c] px-5 text-xs font-semibold text-white hover:bg-[#124e3b] transition-all disabled:opacity-50"
            >
              {loading ? 'Tracking...' : 'Track'}
            </button>
          </div>
          {user ? (
            <p className="text-xs text-ink-muted">
              Looking for past purchases?{' '}
              <Link to="/account/orders" className="text-caramel font-semibold hover:underline">
                View all your orders in your account
              </Link>
            </p>
          ) : (
            <p className="text-xs text-ink-muted">
              Have an account?{' '}
              <Link to="/login" className="text-caramel font-semibold hover:underline">
                Sign in to view your orders automatically
              </Link>
            </p>
          )}
        </form>

        {error && (
          <div className="rounded-2xl bg-rose-50 border border-rose-200 p-5 flex items-start gap-3 text-sm text-rose-800">
            <AlertCircle className="h-5 w-5 text-rose-600 shrink-0 mt-0.5" />
            <div>
              <p className="font-semibold">{error}</p>
              {!user && (
                <Link
                  to="/login"
                  className="mt-2 inline-flex items-center gap-1 text-xs font-bold text-forest hover:underline"
                >
                  Sign In Now <ArrowRight className="h-3.5 w-3.5" />
                </Link>
              )}
            </div>
          </div>
        )}

        {orderResult && (
          <div className="bg-white p-6 sm:p-8 rounded-3xl border border-line shadow-card space-y-6">
            <div className="flex flex-wrap items-center justify-between gap-4 border-b border-line pb-4">
              <div>
                <p className="text-xs uppercase tracking-wider text-ink-muted font-semibold">Order Details</p>
                <h2 className="font-serif text-2xl font-bold text-forest">{orderResult.orderNumber}</h2>
                <p className="text-xs text-ink-muted mt-0.5">Placed {timeAgo(orderResult.createdAt)}</p>
              </div>
              <div className="text-right">
                <span className="inline-block rounded-full bg-emerald-100 text-emerald-800 px-3.5 py-1 text-xs font-bold uppercase tracking-wider">
                  {orderResult.status}
                </span>
                <p className="text-sm font-bold text-forest mt-1">{money(orderResult.total)}</p>
              </div>
            </div>

            {/* Stepper */}
            <div className="grid grid-cols-5 gap-2 text-center text-xs">
              {[
                { label: 'Placed', step: 1, icon: Package },
                { label: 'Confirmed', step: 2, icon: CheckCircle2 },
                { label: 'Packing', step: 3, icon: Package },
                { label: 'Dispatched', step: 4, icon: Truck },
                { label: 'Delivered', step: 5, icon: CheckCircle2 },
              ].map(({ label, step, icon: Icon }) => {
                const currentStep = getStatusStep(orderResult.status);
                const isPassed = currentStep >= step;
                return (
                  <div key={label} className="space-y-2">
                    <div
                      className={`mx-auto h-9 w-9 rounded-full flex items-center justify-center ${
                        isPassed ? 'bg-[#0b3b2c] text-white shadow-xs' : 'bg-gray-100 text-gray-400'
                      }`}
                    >
                      <Icon className="h-4 w-4" />
                    </div>
                    <span className={`block font-semibold ${isPassed ? 'text-forest' : 'text-gray-400'}`}>
                      {label}
                    </span>
                  </div>
                );
              })}
            </div>

            <div className="border-t border-line pt-4 flex justify-between items-center text-xs">
              <span className="text-ink-muted">Need to modify or exchange this order?</span>
              <Link to="/contact" className="font-semibold text-caramel hover:underline">
                Contact Customer Support
              </Link>
            </div>
          </div>
        )}
      </div>
    </main>
  );
}
