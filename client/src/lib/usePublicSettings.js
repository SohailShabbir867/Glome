import { useQuery } from '@tanstack/react-query';
import { get } from './api';
import { setCurrency } from './format';

// All storefront subscribers use the same request, including its currency initialization.
export function usePublicSettings() {
  return useQuery({
    queryKey: ['settings', 'public'],
    queryFn: async () => {
      const { data } = await get('/settings/public');
      setCurrency(data.currency);
      return data;
    },
    staleTime: 10 * 60 * 1000,
  });
}
