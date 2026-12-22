import AsyncStorage from '@react-native-async-storage/async-storage';
import { createAsyncStoragePersister } from '@tanstack/query-async-storage-persister';
import { QueryClient } from '@tanstack/react-query';
import { PersistQueryClientProvider } from '@tanstack/react-query-persist-client';
import type { ReactNode } from 'react';

/**
 * Content is cached on the device for a week so guides, quizzes already
 * downloaded and alerts stay readable offline — and data isn't re-downloaded.
 */
export const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 5 * 60_000,
      gcTime: 7 * 24 * 60 * 60_000,
      networkMode: 'offlineFirst',
      retry: 1,
    },
  },
});

const persister = createAsyncStoragePersister({ storage: AsyncStorage, key: 'na.cache' });

export function QueryProvider({ children }: { children: ReactNode }) {
  return (
    <PersistQueryClientProvider
      client={queryClient}
      persistOptions={{
        persister,
        maxAge: 7 * 24 * 60 * 60_000,
        dehydrateOptions: {
          // Only persist content; never quiz attempts or scans.
          shouldDehydrateQuery: (q) =>
            q.state.status === 'success' && ['categories', 'articles', 'article', 'alerts', 'alert', 'sources'].includes(String(q.queryKey[0])),
        },
      }}>
      {children}
    </PersistQueryClientProvider>
  );
}
