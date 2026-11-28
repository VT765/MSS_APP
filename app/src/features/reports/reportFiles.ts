import { downloadBlob } from "../../shared/lib/supabase";
import { getBlob } from "../../shared/offline/outbox";

export const localPdfKey = (jobId: string, version: number) => `localpdf-${jobId}-v${version}`;

/** The report PDF: from the phone if it was just made (maybe not uploaded yet), else from the server */
export async function getReportPdf(jobId: string, version: number, pdfPath: string | null): Promise<Blob | null> {
  const local = await getBlob(localPdfKey(jobId, version)).catch(() => undefined);
  if (local) return local;
  if (!pdfPath) return null;
  return downloadBlob("job-files", pdfPath);
}

export const reportFileName = (job: { job_number: string }, version: number) =>
  `Service-Report-${job.job_number}${version > 1 ? `-v${version}` : ""}.pdf`;
