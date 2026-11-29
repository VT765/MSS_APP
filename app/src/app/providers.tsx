import { useEffect, type ReactNode } from "react";
import { clearAllDrafts } from "../features/reports/reportDraft";
import { resyncPush } from "../shared/lib/push";
import { QueryClient, useQueryClient } from "@tanstack/react-query";
import { PersistQueryClientProvider } from "@tanstack/react-query-persist-client";
import { createAsyncStoragePersister } from "@tanstack/query-async-storage-persister";
import { createStore, del, get, set } from "idb-keyval";
import { AuthProvider, useAuth } from "../shared/lib/auth";
import { invalidateJobData } from "../shared/lib/data";
import { onSynced, startOutbox } from "../shared/offline/outbox";

const WEEK = 7 * 24 * 60 * 60 * 1000;

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 30_000,
      gcTime: WEEK,
      retry: (n, err) => n < 2 && !/permission|not found/i.test(String((err as Error)?.message)),
      networkMode: "offlineFirst", // show the phone's saved copy when there is no signal
    },
  },
});

// Saved data lives in IndexedDB on the phone, so lists open without signal
const cacheStore = createStore("maruti-cache", "queries");
const persister = createAsyncStoragePersister({
  storage: {
    getItem: (k) => get(k, cacheStore),
    setItem: (k, v) => set(k, v, cacheStore),
    removeItem: (k) => del(k, cacheStore),
  },
  throttleTime: 2000,
});

export function Providers({ children }: { children: ReactNode }) {
  return (
    <PersistQueryClientProvider client={queryClient} persistOptions={{ persister, maxAge: WEEK, buster: "v1" }}>
      <AuthProvider>
        <SessionEffects />
        {children}
      </AuthProvider>
    </PersistQueryClientProvider>
  );
}

/** Start syncing when signed in; wipe saved data when someone signs out */
function SessionEffects() {
  const { session, loading } = useAuth();
  const qc = useQueryClient();
  const userId = session?.user.id;

  useEffect(() => {
    if (loading) return;
    if (!userId) {
      qc.clear();
      void persister.removeClient();
      clearAllDrafts();
      return;
    }
    startOutbox();
    void resyncPush();
    const off = onSynced(() => invalidateJobData(qc));
    return () => {
      off();
    };
  }, [userId, loading, qc]);

  return null;
}
