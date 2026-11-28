// Shows a PDF inside the app. Phones (especially an installed iPhone app) often
// can't open a PDF in a new tab, so the pages are drawn here instead.
import { useEffect, useRef, useState } from "react";
import { Download, Share2, X } from "lucide-react";
import { downloadFile, shareFile } from "../lib/device";
import { Spinner } from "./ui";

export function PdfViewer({ blob, filename, shareText, onClose }: { blob: Blob; filename: string; shareText?: string; onClose: () => void }) {
  const pages = useRef<HTMLDivElement>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    (async () => {
      try {
        // loaded only when someone opens a PDF
        const pdfjs = await import("pdfjs-dist");
        const worker = (await import("pdfjs-dist/build/pdf.worker.min.mjs?url")).default;
        pdfjs.GlobalWorkerOptions.workerSrc = worker;
        const doc = await pdfjs.getDocument({ data: new Uint8Array(await blob.arrayBuffer()), isEvalSupported: false }).promise;
        const box = pages.current!;
        const width = box.clientWidth;
        const ratio = Math.min(window.devicePixelRatio || 1, 3);
        for (let n = 1; n <= doc.numPages && !cancelled; n++) {
          const page = await doc.getPage(n);
          const vp = page.getViewport({ scale: (width / page.getViewport({ scale: 1 }).width) * ratio });
          const canvas = document.createElement("canvas");
          canvas.width = vp.width;
          canvas.height = vp.height;
          canvas.style.width = "100%";
          canvas.className = "mb-3 bg-white shadow";
          canvas.setAttribute("aria-label", `Page ${n} of ${doc.numPages}`);
          await page.render({ canvasContext: canvas.getContext("2d")!, viewport: vp }).promise;
          if (!cancelled) box.appendChild(canvas);
        }
      } catch (e) {
        if (!cancelled) setError(`Could not show the PDF here (${(e as Error).message}). Use Download or Share instead.`);
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
      document.body.style.overflow = prev;
    };
  }, [blob]);

  return (
    <div className="fixed inset-0 z-50 flex flex-col bg-muted-strong" role="dialog" aria-label={filename}>
      <div className="pt-safe flex items-center gap-2 bg-chrome px-3 py-2 text-white">
        <button onClick={onClose} className="rounded p-2" aria-label="Close">
          <X className="h-5 w-5" />
        </button>
        <div className="min-w-0 flex-1 truncate text-sm font-medium">{filename}</div>
        <button onClick={() => shareFile(blob, filename, shareText)} className="rounded p-2" aria-label="Share">
          <Share2 className="h-5 w-5" />
        </button>
        <button onClick={() => downloadFile(blob, filename)} className="rounded p-2" aria-label="Download">
          <Download className="h-5 w-5" />
        </button>
      </div>
      <div className="pb-safe flex-1 overflow-y-auto p-3">
        {loading && <Spinner label="Opening report…" />}
        {error && <p className="rounded bg-surface p-3 text-sm text-danger">{error}</p>}
        <div ref={pages} className="mx-auto max-w-2xl" />
      </div>
    </div>
  );
}
