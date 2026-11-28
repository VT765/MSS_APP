import { useCallback, useEffect, useRef, useState } from "react";
import { supabase, errorText } from "./supabase";

/**
 * Small data-loading hook: runs `fn`, keeps data / loading / error,
 * and re-runs when `deps` change or `refetch()` is called.
 */
export function useQuery<T>(fn: () => PromiseLike<{ data: T | null; error: unknown }>, deps: unknown[]) {
  const [data, setData] = useState<T | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const fnRef = useRef(fn);
  fnRef.current = fn;

  const refetch = useCallback(async () => {
    const res = await fnRef.current();
    if (res.error) {
      setError(errorText(res.error));
    } else {
      setError(null);
      setData(res.data);
    }
    setLoading(false);
  }, []);

  useEffect(() => {
    setLoading(true);
    refetch();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);

  return { data, loading, error, refetch };
}

/** Re-run `onChange` whenever rows in these tables change (Supabase Realtime). */
export function useLiveRefresh(tables: string[], onChange: () => void, filter?: string) {
  const cb = useRef(onChange);
  cb.current = onChange;
  const key = tables.join(",") + (filter ?? "");

  useEffect(() => {
    const channel = supabase.channel(`live:${key}:${Math.random().toString(36).slice(2)}`);
    for (const table of tables) {
      channel.on("postgres_changes", { event: "*", schema: "public", table, filter }, () => cb.current());
    }
    channel.subscribe();
    return () => {
      supabase.removeChannel(channel);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
}
