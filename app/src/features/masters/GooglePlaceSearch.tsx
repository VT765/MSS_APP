import { useEffect, useRef, useState } from "react";
import { Loader2, MapPin, Search } from "lucide-react";
import { newSessionToken, placeDetails, placesEnabled, searchPlaces, type PlaceDetails, type PlaceSuggestion } from "../../shared/lib/googlePlaces";
import { ErrorBox, Notice } from "../../shared/ui/ui";

/** Type a branch name, pick Google's match → pin, address, city and pincode are filled in */
export function GooglePlaceSearch({ initial, onPick }: { initial: string; onPick: (d: PlaceDetails & { name: string }) => void }) {
  const [q, setQ] = useState(initial);
  const [list, setList] = useState<PlaceSuggestion[]>([]);
  const [loading, setLoading] = useState(false);
  const [picking, setPicking] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [open, setOpen] = useState(false);
  const session = useRef(newSessionToken());

  useEffect(() => {
    if (!open) return;
    const text = q.trim();
    if (text.length < 3) {
      setList([]);
      return;
    }
    const ctrl = new AbortController();
    const t = setTimeout(async () => {
      setLoading(true);
      setErr(null);
      try {
        setList(await searchPlaces(text, session.current, ctrl.signal));
      } catch (e) {
        if ((e as Error).name !== "AbortError") setErr((e as Error).message);
      } finally {
        setLoading(false);
      }
    }, 350); // wait for a pause in typing: fewer calls to Google
    return () => {
      clearTimeout(t);
      ctrl.abort();
    };
  }, [q, open]);

  if (!placesEnabled)
    return <Notice tone="warn">Google search isn't set up yet. Add the Google Maps key (VITE_GOOGLE_MAPS_KEY) to the app settings to fill branch locations automatically.</Notice>;

  return (
    <div>
      <div className="relative">
        <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-muted" aria-hidden />
        <input
          type="search"
          className="input pl-9 pr-9"
          value={q}
          onChange={(e) => {
            setQ(e.target.value);
            setOpen(true);
          }}
          onFocus={() => setOpen(true)}
          placeholder="e.g. SBI Bhuj Main Branch"
          aria-label="Search the branch on Google Maps"
          autoComplete="off"
        />
        {loading && <Loader2 className="absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 animate-spin text-ink-muted" aria-hidden />}
      </div>
      {err && (
        <div className="mt-2">
          <ErrorBox message={err} />
        </div>
      )}
      {open && list.length > 0 && (
        <div className="mt-2 divide-y divide-ink-line overflow-hidden rounded border border-ink-line bg-surface" role="listbox">
          {list.map((s) => (
            <button
              key={s.placeId}
              type="button"
              role="option"
              aria-selected={false}
              disabled={!!picking}
              onClick={async () => {
                setPicking(s.placeId);
                setErr(null);
                try {
                  const d = await placeDetails(s.placeId, session.current);
                  onPick({ ...d, name: s.main });
                  session.current = newSessionToken(); // the pick ends this search session
                  setQ(s.main);
                  setOpen(false);
                  setList([]);
                } catch (e) {
                  setErr((e as Error).message);
                } finally {
                  setPicking(null);
                }
              }}
              className="flex min-h-[56px] w-full items-center gap-3 px-3 py-2 text-left hover:bg-muted active:bg-brand-tint disabled:opacity-60"
            >
              {picking === s.placeId ? (
                <Loader2 className="h-4 w-4 shrink-0 animate-spin text-accent" aria-hidden />
              ) : (
                <MapPin className="h-4 w-4 shrink-0 text-accent" aria-hidden />
              )}
              <span className="min-w-0">
                <span className="block truncate text-sm font-medium">{s.main}</span>
                <span className="block truncate text-xs text-ink-muted">{s.secondary}</span>
              </span>
            </button>
          ))}
          <p className="px-3 py-1.5 text-right text-[10px] text-ink-muted">Results from Google</p>
        </div>
      )}
      {open && !loading && q.trim().length >= 3 && list.length === 0 && !err && (
        <p className="mt-2 text-sm text-ink-muted">No match yet. Try the bank name with the area, e.g. “BOB Mundra”.</p>
      )}
    </div>
  );
}
