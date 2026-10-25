import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import {
  CheckCircle2,
  ArrowUpRight,
  Download,
  Loader2,
  Inbox,
} from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';
import { get } from '@/lib/api';
import { money } from '@/lib/format';

export default function SalesEarningsTab() {
  const [toastMsg, setToastMsg] = useState(null);

  const { data: ordersData, isLoading: ordersLoading } = useQuery({
    queryKey: ['staffSalesOrders'],
    queryFn: async () => {
      const res = await get('/staff/orders?limit=100');
      return res.data;
    },
    refetchInterval: 15000,
  });

  const orders = ordersData || [];

  const ledger = orders.map((o) => {
    const saleAmount = Number(o.grandTotal || o.total || 0);
    const rate = 5;
    const commission = (saleAmount * rate) / 100;
    const isCleared = o.paymentStatus === 'paid' || o.status === 'delivered';

    return {
      id: o.orderNumber || `#${o._id.slice(-6).toUpperCase()}`,
      customer: o.shippingAddress?.fullName || o.user?.name || 'Customer',
      saleAmount,
      rate,
      commission,
      status: isCleared ? 'Cleared' : 'Pending Delivery',
      date: new Date(o.createdAt).toLocaleDateString([], { month: 'short', day: 'numeric', year: 'numeric' }),
    };
  });

  const totalSales = ledger.reduce((sum, item) => sum + item.saleAmount, 0);
  const totalCommission = ledger.reduce((sum, item) => sum + item.commission, 0);
  const clearedCommission = ledger
    .filter((item) => item.status === 'Cleared')
    .reduce((sum, item) => sum + item.commission, 0);
  const pendingCommission = totalCommission - clearedCommission;

  const showToast = (msg) => {
    setToastMsg(msg);
    setTimeout(() => setToastMsg(null), 3000);
  };

  return (
    <div className="space-y-6">
      {/* Toast Feedback */}
      <AnimatePresence>
        {toastMsg && (
          <motion.div
            initial={{ opacity: 0, y: -20 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -20 }}
            className="fixed top-6 right-6 z-50 rounded-2xl bg-[#012D1D] text-white px-5 py-3 shadow-xl text-xs font-bold flex items-center gap-2"
          >
            <CheckCircle2 className="h-4 w-4 text-emerald-300" />
            <span>{toastMsg}</span>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="font-serif text-2xl font-bold text-[#14211d]">
            My Sales Performance & Earnings
          </h2>
          <p className="text-xs text-gray-500 mt-1">
            Personal sales commission ledger, verified orders, and weekly bank remittance schedule.
          </p>
        </div>

        <button
          type="button"
          onClick={() => showToast('Commission statement generated and ready for export.')}
          className="inline-flex items-center gap-2 rounded-xl border border-gray-200 bg-white hover:bg-gray-50 px-4 py-2.5 min-h-[44px] text-xs font-bold text-gray-700 shadow-2xs transition-colors cursor-pointer self-start sm:self-auto"
        >
          <Download className="h-4 w-4 text-[#012D1D]" />
          <span>Download Statement</span>
        </button>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="rounded-3xl bg-white p-5 border border-gray-100 shadow-2xs space-y-2">
          <span className="text-xs font-bold text-gray-500 uppercase tracking-wider">
            Gross Sales Volume
          </span>
          <div className="font-serif text-2xl font-extrabold text-[#14211d]">
            {money(totalSales)}
          </div>
          <div className="flex items-center gap-1 text-xs font-semibold text-emerald-600">
            <ArrowUpRight className="h-3.5 w-3.5" />
            <span>{ledger.length} closed client orders</span>
          </div>
        </div>

        <div className="rounded-3xl bg-white p-5 border border-gray-100 shadow-2xs space-y-2">
          <span className="text-xs font-bold text-gray-500 uppercase tracking-wider">
            Commission Rate
          </span>
          <div className="font-serif text-2xl font-extrabold text-[#012D1D]">5.0%</div>
          <p className="text-xs text-gray-400">Total: {money(totalCommission)} earned</p>
        </div>

        <div className="rounded-3xl bg-white p-5 border border-gray-100 shadow-2xs space-y-2">
          <span className="text-xs font-bold text-gray-500 uppercase tracking-wider">
            Cleared Commission
          </span>
          <div className="font-serif text-2xl font-extrabold text-emerald-700">
            {money(clearedCommission)}
          </div>
          <p className="text-xs text-emerald-600 font-semibold">Available for Friday withdrawal</p>
        </div>

        <div className="rounded-3xl bg-white p-5 border border-gray-100 shadow-2xs space-y-2">
          <span className="text-xs font-bold text-gray-500 uppercase tracking-wider">
            Pending Delivery Escrow
          </span>
          <div className="font-serif text-2xl font-extrabold text-amber-600">
            {money(pendingCommission)}
          </div>
          <p className="text-xs text-gray-400">Releases upon order receipt</p>
        </div>
      </div>

      {/* Commission Breakdown Table */}
      <div className="rounded-3xl bg-white border border-gray-200/80 shadow-2xs overflow-hidden">
        <div className="p-5 border-b border-gray-100">
          <h3 className="font-serif text-base font-bold text-[#14211d]">
            Recent Closed Deals & Commission Statements
          </h3>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-gray-100 bg-[#f9fafb] text-gray-500 uppercase tracking-wider font-bold">
                <th className="py-3.5 px-5">Order ID</th>
                <th className="py-3.5 px-5">Client</th>
                <th className="py-3.5 px-5">Sale Volume</th>
                <th className="py-3.5 px-5">Incentive Rate</th>
                <th className="py-3.5 px-5">My Commission</th>
                <th className="py-3.5 px-5">Date</th>
                <th className="py-3.5 px-5 text-right">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {ordersLoading ? (
                <tr>
                  <td colSpan={7} className="py-8 text-center text-gray-400">
                    <Loader2 className="w-5 h-5 animate-spin mx-auto mb-2 text-[#012D1D]" />
                    <span>Loading commission ledger...</span>
                  </td>
                </tr>
              ) : ledger.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-8 text-center text-gray-400">
                    <Inbox className="w-7 h-7 mx-auto mb-2 stroke-[1.5] text-gray-300" />
                    <span className="font-medium text-gray-600 block">No sales recorded yet</span>
                    <span className="text-[11px] text-gray-400">Orders assigned and completed by sales will earn 5% commission.</span>
                  </td>
                </tr>
              ) : (
                ledger.map((item) => (
                  <tr key={item.id} className="hover:bg-gray-50/70 transition-colors">
                    <td className="py-4 px-5 font-mono font-bold text-[#012D1D]">{item.id}</td>
                    <td className="py-4 px-5 font-bold text-[#14211d]">{item.customer}</td>
                    <td className="py-4 px-5 font-bold text-gray-800">{money(item.saleAmount)}</td>
                    <td className="py-4 px-5 font-semibold text-gray-600">{item.rate}%</td>
                    <td className="py-4 px-5 font-serif font-bold text-sm text-[#012D1D]">
                      {money(item.commission)}
                    </td>
                    <td className="py-4 px-5 text-gray-500">{item.date}</td>
                    <td className="py-4 px-5 text-right">
                      <span
                        className={`px-2.5 py-1 rounded-full border text-xs font-bold ${
                          item.status === 'Cleared'
                            ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                            : 'bg-amber-50 text-amber-700 border-amber-200'
                        }`}
                      >
                        {item.status}
                      </span>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
