import { QueryClient } from '@tanstack/react-query';
import { shouldRetryQuery } from './requestPolicy';

export const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 60 * 1000,
      retry: shouldRetryQuery,
      refetchOnWindowFocus: false,
    },
  },
});
