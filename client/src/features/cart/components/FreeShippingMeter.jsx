import { Truck } from 'lucide-react';
import { useQuery } from '@tanstack/react-query';
import { get } from '@/lib/api';
import { money } from '@/lib/format';

// Reads the owner's free-shipping rule, so changing it in settings changes it here too.
export const useShippingRules = () =>
  useQuery({ queryKey: ['settings', 'public'], queryFn: async () => (await get('/settings/public')).data, staleTime: 10 * 60 * 1000 });

export default function FreeShippingMeter({ subtotal }) {
  const { data } = useShippingRules();
  const threshold = data?.shipping?.freeShippingThreshold;
  if (!threshold) return null;

  const remaining = Math.max(0, threshold - subtotal);
  const pct = Math.min(100, (subtotal / threshold) * 100);

  return (
    <div className="rounded-2xl bg-cream p-4">
      <p className="flex items-center gap-2 text-sm font-semibold text-forest">
        <Truck className="h-4 w-4 text-caramel" aria-hidden />
        {remaining > 0 ? `Add ${money(remaining)} for free delivery` : 'You get free delivery'}
      </p>
      <div className="mt-2.5 h-2 overflow-hidden rounded-full bg-white" role="progressbar" aria-valuenow={Math.round(pct)} aria-valuemin={0} aria-valuemax={100} aria-label="Progress to free delivery">
        <div className="h-full rounded-full bg-forest transition-all duration-500" style={{ width: `${pct}%` }} />
      </div>
    </div>
  );
}
