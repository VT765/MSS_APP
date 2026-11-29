// Google Places API (New), called straight from the browser.
// The key is public by design: it must be restricted in Google Cloud to this app's
// web address and to Places API (New) only. Only "Essentials" fields are requested,
// which stay inside Google's free monthly allowance.
const KEY = (import.meta.env.VITE_GOOGLE_MAPS_KEY || import.meta.env.GOOGLE_API_KEY) as string | undefined;
export const placesEnabled = Boolean(KEY);

// Kutch and nearby (biases results here, still allows elsewhere in India)
const KUTCH = { low: { latitude: 22.5, longitude: 68.0 }, high: { latitude: 24.8, longitude: 71.5 } };

export interface PlaceSuggestion {
  placeId: string;
  main: string; // "State Bank of India"
  secondary: string; // "Station Road, Bhuj, Gujarat"
}

export interface PlaceDetails {
  lat: number;
  lng: number;
  address: string;
  city: string | null;
  area: string | null;
  pincode: string | null;
}

/** A search "session" groups typing + the final pick, which Google bills as one */
export const newSessionToken = () => crypto.randomUUID();

async function call<T>(url: string, init: RequestInit, fieldMask: string): Promise<T> {
  if (!KEY) throw new Error("Google search is not set up yet (GOOGLE_API_KEY missing).");
  const res = await fetch(url, {
    ...init,
    headers: { "Content-Type": "application/json", "X-Goog-Api-Key": KEY, "X-Goog-FieldMask": fieldMask, ...(init.headers ?? {}) },
  });
  const body = await res.json().catch(() => ({}));
  if (!res.ok) {
    const msg = (body as { error?: { message?: string } })?.error?.message ?? `Google returned ${res.status}`;
    throw new Error(/API key|referer|referrer|not authorized/i.test(msg) ? "Google rejected the key. Check the key's website restriction and that Places API (New) is enabled." : msg);
  }
  return body as T;
}

export async function searchPlaces(input: string, sessionToken: string, signal?: AbortSignal): Promise<PlaceSuggestion[]> {
  type Resp = {
    suggestions?: {
      placePrediction?: {
        placeId: string;
        text?: { text: string };
        structuredFormat?: { mainText?: { text: string }; secondaryText?: { text: string } };
      };
    }[];
  };
  const r = await call<Resp>(
    "https://places.googleapis.com/v1/places:autocomplete",
    {
      method: "POST",
      signal,
      body: JSON.stringify({ input, sessionToken, includedRegionCodes: ["in"], locationBias: { rectangle: KUTCH }, languageCode: "en" }),
    },
    "suggestions.placePrediction.placeId,suggestions.placePrediction.text.text,suggestions.placePrediction.structuredFormat",
  );
  return (r.suggestions ?? [])
    .map((s) => s.placePrediction)
    .filter((p): p is NonNullable<typeof p> => !!p?.placeId)
    .map((p) => ({
      placeId: p.placeId,
      main: p.structuredFormat?.mainText?.text ?? p.text?.text ?? "",
      secondary: p.structuredFormat?.secondaryText?.text ?? "",
    }));
}

/** Pin and address of the chosen place (Essentials fields only) */
export async function placeDetails(placeId: string, sessionToken: string): Promise<PlaceDetails> {
  type Comp = { longText?: string; types?: string[] };
  type Resp = { location?: { latitude: number; longitude: number }; formattedAddress?: string; addressComponents?: Comp[] };
  const r = await call<Resp>(
    `https://places.googleapis.com/v1/places/${encodeURIComponent(placeId)}?sessionToken=${encodeURIComponent(sessionToken)}&languageCode=en`,
    { method: "GET" },
    "location,formattedAddress,addressComponents",
  );
  if (!r.location) throw new Error("Google has no pin for this place. Pick another result.");
  // first address part matching any of the given kinds (Google omits "types" on some parts)
  const part = (...types: string[]) => {
    for (const t of types) {
      const hit = r.addressComponents?.find((c) => (c.types ?? []).includes(t) && c.longText);
      if (hit) return hit.longText!;
    }
    return null;
  };
  return {
    lat: r.location.latitude,
    lng: r.location.longitude,
    address: r.formattedAddress ?? "",
    city: part("locality", "administrative_area_level_3", "administrative_area_level_2"),
    area: part("sublocality_level_1", "sublocality", "neighborhood", "locality"),
    pincode: part("postal_code"),
  };
}
