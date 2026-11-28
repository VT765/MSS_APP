import type { EquipmentType, Job, JobStatus } from "./types";

export const EQUIPMENT: { value: EquipmentType; label: string }[] = [
  { value: "ac", label: "AC" },
  { value: "ups", label: "UPS" },
  { value: "inverter", label: "Inverter" },
  { value: "battery", label: "Battery" },
  { value: "other", label: "Other" },
];

export const equipmentLabel = (e: EquipmentType | null) =>
  EQUIPMENT.find((x) => x.value === e)?.label ?? "—";

export function statusLabel(status: JobStatus, jobType: Job["job_type"] = "complaint"): string {
  switch (status) {
    case "new":
      return jobType === "pm_visit" ? "Pending" : "Raised";
    case "assigned":
      return "Assigned";
    case "on_the_way":
      return "On the way";
    case "on_site":
      return "At site";
    case "resolved":
      return jobType === "pm_visit" ? "Done" : "Resolved";
    case "cancelled":
      return "Cancelled";
  }
}

export const OPEN_STATUSES: JobStatus[] = ["new", "assigned", "on_the_way", "on_site"];
export const isOpen = (s: JobStatus) => OPEN_STATUSES.includes(s);

const IST = "Asia/Kolkata";

export const fmtDate = (iso: string | null) =>
  iso
    ? new Date(iso.length === 10 ? iso + "T00:00:00" : iso).toLocaleDateString("en-IN", {
        day: "numeric",
        month: "short",
        year: "numeric",
        timeZone: IST,
      })
    : "—";

export const fmtDateTime = (iso: string | null) =>
  iso
    ? new Date(iso).toLocaleString("en-IN", {
        day: "numeric",
        month: "short",
        hour: "numeric",
        minute: "2-digit",
        hour12: true,
        timeZone: IST,
      })
    : "—";

export const fmtTime = (iso: string | null) =>
  iso
    ? new Date(iso).toLocaleTimeString("en-IN", {
        hour: "numeric",
        minute: "2-digit",
        hour12: true,
        timeZone: IST,
      })
    : "—";

/** Today's date in India as YYYY-MM-DD */
export const todayIST = () =>
  new Date().toLocaleDateString("en-CA", { timeZone: IST });

export const isOverdue = (job: Job) =>
  job.job_type === "pm_visit" && isOpen(job.status) && !!job.scheduled_date && job.scheduled_date < todayIST();

export const mapsLink = (lat: number | null, lng: number | null, fallback?: string | null) =>
  lat != null && lng != null
    ? `https://www.google.com/maps/dir/?api=1&destination=${lat},${lng}`
    : fallback
      ? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(fallback)}`
      : null;
