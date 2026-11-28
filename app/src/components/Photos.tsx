import { useEffect, useRef, useState } from "react";
import { Camera, X } from "lucide-react";
import type { JobPhoto, PhotoKind } from "../lib/types";
import { photoUrls, uploadJobPhoto } from "../lib/device";
import { errorText } from "../lib/supabase";
import { fmtDateTime } from "../lib/format";

const KIND_LABEL: Record<PhotoKind, string> = { problem: "Problem", before: "Before", after: "After" };

/** Thumbnails of job photos (private files, opened with temporary links) */
export function PhotoGrid({ photos }: { photos: JobPhoto[] }) {
  const [urls, setUrls] = useState<Record<string, string>>({});
  const [open, setOpen] = useState<JobPhoto | null>(null);
  const key = photos.map((p) => p.storage_path).join("|");

  useEffect(() => {
    photoUrls(photos.map((p) => p.storage_path))
      .then(setUrls)
      .catch(() => setUrls({}));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);

  if (photos.length === 0) return <p className="text-sm text-ink-muted">No photos yet.</p>;

  return (
    <>
      <div className="grid grid-cols-3 gap-2">
        {photos.map((p) => (
          <button key={p.id} onClick={() => setOpen(p)} className="relative aspect-square overflow-hidden rounded border border-ink-line bg-slate-100">
            {urls[p.storage_path] && <img src={urls[p.storage_path]} alt={KIND_LABEL[p.kind]} className="h-full w-full object-cover" loading="lazy" />}
            <span className="absolute bottom-1 left-1 rounded bg-ink/75 px-1.5 py-0.5 text-[10px] font-semibold text-white">{KIND_LABEL[p.kind]}</span>
          </button>
        ))}
      </div>
      {open && (
        <div className="fixed inset-0 z-50 flex flex-col bg-black" onClick={() => setOpen(null)}>
          <div className="pt-safe flex items-center justify-between p-3 text-white">
            <span className="text-sm">
              {KIND_LABEL[open.kind]} · {fmtDateTime(open.taken_at ?? open.created_at)}
            </span>
            <X className="h-6 w-6" />
          </div>
          <img src={urls[open.storage_path]} alt="" className="m-auto max-h-full max-w-full object-contain" />
        </div>
      )}
    </>
  );
}

/** "Add photo" button: opens the camera, compresses and uploads */
export function AddPhotoButton({ jobId, kind, onAdded, label }: { jobId: string; kind: PhotoKind; onAdded: () => void; label?: string }) {
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function onFiles(files: FileList | null) {
    if (!files?.length) return;
    setBusy(true);
    setError(null);
    try {
      for (const f of Array.from(files)) await uploadJobPhoto(jobId, kind, f);
      onAdded();
    } catch (e) {
      setError(errorText(e));
    } finally {
      setBusy(false);
      if (input.current) input.current.value = "";
    }
  }

  return (
    <div>
      <button
        type="button"
        onClick={() => input.current?.click()}
        disabled={busy}
        className="flex w-full items-center justify-center gap-2 rounded border border-dashed border-brand/50 bg-brand-tint/50 py-4 text-sm font-semibold text-brand disabled:opacity-60"
      >
        <Camera className="h-5 w-5" />
        {busy ? "Uploading…" : (label ?? `Add ${KIND_LABEL[kind].toLowerCase()} photo`)}
      </button>
      <input ref={input} type="file" accept="image/*" capture="environment" multiple hidden onChange={(e) => onFiles(e.target.files)} />
      {error && <p className="mt-1.5 text-xs text-red-700">{error}</p>}
    </div>
  );
}
