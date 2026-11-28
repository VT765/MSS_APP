import { supabase } from "./supabase";
import type { PhotoKind } from "./types";

/** Current GPS position (asks for permission the first time). */
export function getPosition(): Promise<{ lat: number; lng: number; accuracy: number }> {
  return new Promise((resolve, reject) => {
    if (!("geolocation" in navigator)) {
      reject(new Error("This phone does not support location"));
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (p) => resolve({ lat: p.coords.latitude, lng: p.coords.longitude, accuracy: p.coords.accuracy }),
      (err) =>
        reject(
          new Error(
            err.code === err.PERMISSION_DENIED
              ? "Location permission is off. Please allow location for this app in phone settings."
              : "Could not get your location. Move to an open area and try again.",
          ),
        ),
      { enableHighAccuracy: true, timeout: 20000, maximumAge: 0 },
    );
  });
}

/** Shrink a camera photo to max 1280px JPEG (~150–300 KB) to save mobile data. */
export async function compressImage(file: File, maxSize = 1280, quality = 0.75): Promise<Blob> {
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, maxSize / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  canvas.getContext("2d")!.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  return new Promise((resolve, reject) =>
    canvas.toBlob((b) => (b ? resolve(b) : reject(new Error("Could not process photo"))), "image/jpeg", quality),
  );
}

/** Upload a photo to Storage and record it against the job. */
export async function uploadJobPhoto(jobId: string, kind: PhotoKind, file: File) {
  const takenAt = new Date().toISOString();
  const blob = await compressImage(file);
  const path = `${jobId}/${kind}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}.jpg`;

  const up = await supabase.storage.from("job-photos").upload(path, blob, { contentType: "image/jpeg" });
  if (up.error) throw up.error;

  const { error } = await supabase.from("job_photos").insert({ job_id: jobId, kind, storage_path: path, taken_at: takenAt });
  if (error) throw error;
}

/** Temporary links (1 hour) to view private photos. */
export async function photoUrls(paths: string[]): Promise<Record<string, string>> {
  if (paths.length === 0) return {};
  const { data, error } = await supabase.storage.from("job-photos").createSignedUrls(paths, 3600);
  if (error) throw error;
  const out: Record<string, string> = {};
  for (const item of data ?? []) if (item.path && item.signedUrl) out[item.path] = item.signedUrl;
  return out;
}
