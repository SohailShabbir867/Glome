import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import {
  CheckCircle2,
  Printer,
  Search,
  PackageCheck,
  Loader2,
  Inbox,
} from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';
import { get, post } from '@/lib/api';
import { toast } from 'sonner';

export default function SalesPackingTab() {
  const [search, setSearch] = useState('');
  const [toastMsg, setToastMsg] = useState(null);
  const queryClient = useQueryClient();

  const { data: ordersData, isLoading } = useQuery({
    queryKey: ['staffPackingOrders'],
    queryFn: async () => {
      const res = await get('/staff/orders?limit=50');
      return res.data;
    },
    refetchInterval: 15000,
  });

  const orders = ordersData || [];

  // Filter confirmed and processing orders
  const packingOrders = orders.filter((o) =>
    ['confirmed', 'processing'].includes(o.status)
  );

  const queue = packingOrders.map((o) => {
    const firstItem = o.items?.[0] || {};
    const extraCount = (o.items?.length || 1) - 1;
    const isPacked = o.status === 'processing';

    return {
      id: o.orderNumber || `#${o._id.slice(-6).toUpperCase()}`,
      rawId: o._id,
      customer: o.shippingAddress?.fullName || o.user?.name || 'Customer',
      product: firstItem.product?.name || firstItem.name || 'Glome Footwear',
      variant: extraCount > 0 ? `${firstItem.selectedSize || 'Standard'} (+${extraCount} more items)` : (firstItem.selectedSize || 'Standard Size'),
      packageType: 'Double-Boxed Luxury Shoe Box & Velvet Dust Bag',
      notes: o.customerNotes || 'Standard signature gift packaging.',
      status: isPacked ? 'Packed & Ready' : 'In Packing Queue',
      date: new Date(o.createdAt).toLocaleDateString([], { month: 'short', day: 'numeric', year: 'numeric' }),
      image: firstItem.product?.images?.[0] || firstItem.image || '/images/hero-fashion-rack.jpg',
    };
  });

  const packMutation = useMutation({
    mutationFn: async (orderId) => {
      const res = await post(`/staff/orders/${orderId}/status`, { status: 'processing' });
      return res.data;
    },
    onSuccess: (data, orderId) => {
      queryClient.invalidateQueries({ queryKey: ['staffPackingOrders'] });
      toast.success('Order sealed in packaging and ready for courier dispatch');
    },
    onError: (err) => {
      toast.error(err?.message || 'Could not update order packing status');
    },
  });

  const showToast = (msg) => {
    setToastMsg(msg);
    setTimeout(() => setToastMsg(null), 3000);
  };

  const handleMarkPacked = (rawId, orderNumber) => {
    packMutation.mutate(rawId);
    showToast(`Order ${orderNumber} confirmed packed and moved to courier dock!`);
  };

  const filteredQueue = queue.filter(
    (item) =>
      item.id.toLowerCase().includes(search.toLowerCase()) ||
      item.customer.toLowerCase().includes(search.toLowerCase()) ||
      item.product.toLowerCase().includes(search.toLowerCase())
  );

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
      <div>
        <h2 className="font-serif text-2xl font-bold text-[#14211d]">
          Warehouse Packing Requests
        </h2>
        <p className="text-xs text-gray-500 mt-1">
          Prepare verified client orders into signature GLOME luxury boxes, attach RFID barcode tags, and print shipping labels.
        </p>
      </div>

      {/* Search Input */}
      <div className="bg-white p-4 rounded-2xl border border-gray-200/80 shadow-2xs">
        <div className="relative max-w-md">
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search order ID or customer..."
            className="w-full rounded-xl border border-gray-200 bg-[#f9fafb] py-2.5 pl-10 pr-4 min-h-[44px] text-xs text-[#14211d] placeholder-gray-400 focus:border-[#012D1D] focus:outline-none"
          />
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-gray-400" />
        </div>
      </div>

      {/* Packing Cards */}
      <div className="space-y-4">
        {isLoading ? (
          <div className="p-8 text-center text-gray-400 bg-white rounded-3xl border border-gray-100">
            <Loader2 className="w-5 h-5 animate-spin mx-auto mb-2 text-[#012D1D]" />
            <span className="text-xs">Loading pending packing orders...</span>
          </div>
        ) : filteredQueue.length === 0 ? (
          <div className="p-8 text-center text-gray-400 bg-white rounded-3xl border border-gray-100">
            <Inbox className="w-8 h-8 mx-auto mb-2 stroke-[1.5] text-gray-300" />
            <p className="text-xs font-semibold text-gray-600">Packing Queue Clear</p>
            <p className="text-[11px] text-gray-400 mt-1">Confirmed customer orders waiting for warehouse packing will appear here.</p>
          </div>
        ) : (
          filteredQueue.map((item) => (
            <div
              key={item.id}
              className="rounded-3xl bg-white border border-gray-200/80 p-5 sm:p-6 shadow-2xs space-y-4"
            >
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-gray-100">
                <div className="flex items-center gap-3">
                  <span className="font-mono font-bold text-xs text-[#012D1D] bg-emerald-50 px-2.5 py-1 rounded-lg border border-emerald-100">
                    {item.id}
                  </span>
                  <span className="font-bold text-xs text-[#14211d]">{item.customer}</span>
                  <span
                    className={`px-2.5 py-0.5 rounded-full border text-xs font-bold ${
                      item.status === 'Packed & Ready'
                        ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                        : 'bg-blue-50 text-blue-700 border-blue-200'
                    }`}
                  >
                    {item.status}
                  </span>
                </div>

                <button
                  type="button"
                  onClick={() => showToast(`Printing packing slip for ${item.id}...`)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 min-h-[44px] rounded-xl border border-gray-200 hover:bg-gray-50 text-gray-700 text-xs font-bold transition-colors cursor-pointer self-start sm:self-auto"
                >
                  <Printer className="h-3.5 w-3.5 text-[#012D1D]" />
                  <span>Print Slip & Barcode</span>
                </button>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-12 gap-4 items-center">
                <div className="md:col-span-4 flex items-center gap-3">
                  <img
                    src={item.image}
                    alt={item.product}
                    className="h-14 w-14 rounded-xl object-cover bg-stone-100 shrink-0 border border-gray-100"
                  />
                  <div>
                    <h4 className="font-bold text-xs text-[#14211d]">{item.product}</h4>
                    <p className="text-xs text-gray-500">{item.variant}</p>
                  </div>
                </div>

                <div className="md:col-span-5 space-y-1">
                  <span className="text-xs text-gray-400 font-semibold block">Packaging Standard:</span>
                  <span className="text-xs font-bold text-gray-800">{item.packageType}</span>
                  <p className="text-xs text-gray-500">{item.notes}</p>
                </div>

                <div className="md:col-span-3 flex justify-end">
                  {item.status === 'In Packing Queue' ? (
                    <button
                      type="button"
                      disabled={packMutation.isPending}
                      onClick={() => handleMarkPacked(item.rawId, item.id)}
                      className="inline-flex items-center gap-2 px-5 py-2.5 min-h-[44px] rounded-xl bg-blue-600 text-white font-bold text-xs hover:bg-blue-700 shadow-md cursor-pointer disabled:opacity-50"
                    >
                      <PackageCheck className="h-4 w-4" />
                      <span>Confirm Packed</span>
                    </button>
                  ) : (
                    <span className="text-emerald-700 font-bold text-xs flex items-center gap-1">
                      <CheckCircle2 className="h-4 w-4" />
                      <span>Ready for Courier</span>
                    </span>
                  )}
                </div>
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  );
}
