import type { EquipmentType, Job, JobSource, JobStatus, ReportResult, Role, SiteType } from "./types";

export const EQUIPMENT: { value: EquipmentType; label: string }[] = [
  { value: "ac", label: "AC" },
  { value: "ups", label: "UPS" },
  { value: "inverter", label: "Inverter" },
  { value: "battery", label: "Battery" },
  { value: "stabilizer", label: "Stabilizer" },
  { value: "other", label: "Other" },
];
export const equipmentLabel = (e: EquipmentType | null | undefined) => EQUIPMENT.find((x) => x.value === e)?.label ?? "All equipment";

export const SOURCES: { value: JobSource; label: string }[] = [
  { value: "call", label: "Phone call" },
  { value: "whatsapp", label: "WhatsApp" },
  { value: "email", label: "Email" },
  { value: "visit", label: "In person" },
  { value: "other", label: "Other" },
];
export const sourceLabel = (s: JobSource | null) => SOURCES.find((x) => x.value === s)?.label ?? "—";

export const SITE_TYPES: { value: SiteType; label: string }[] = [
  { value: "branch", label: "Branch" },
  { value: "atm", label: "ATM" },
  { value: "branch_atm", label: "Branch + ATM" },
  { value: "office", label: "Office" },
  { value: "other", label: "Other" },
];
export const siteTypeLabel = (s: SiteType) => SITE_TYPES.find((x) => x.value === s)?.label ?? s;

export const ROLES: { value: Role; label: string; help: string }[] = [
  { value: "technician", label: "Technician", help: "Sees only their assigned jobs" },
  { value: "office", label: "Office", help: "Complaints, planning, reports" },
  { value: "admin", label: "Admin", help: "Everything, including settings and users" },
];
export const roleLabel = (r: Role) => ROLES.find((x) => x.value === r)?.label ?? r;

export const RESULTS: { value: ReportResult; label: string; sentence: string }[] = [
  { value: "fixed", label: "Fixed", sentence: "The fault has been rectified and the equipment is working properly." },
  { value: "partially_fixed", label: "Partly fixed", sentence: "The fault has been partly rectified; further work is required." },
  { value: "needs_part", label: "Part needed", sentence: "A replacement part is required to complete the repair." },
  { value: "not_fixed", label: "Not fixed", sentence: "The fault could not be rectified during this visit." },
];
export const resultLabel = (r: ReportResult) => RESULTS.find((x) => x.value === r)?.label ?? r;

export function statusLabel(status: JobStatus, jobType: Job["job_type"] = "complaint"): string {
  switch (status) {
    case "new":
      return jobType === "pm" ? "Not planned" : "New";
    case "assigned":
      return "Assigned";
    case "reached":
      return "At site";
    case "on_hold":
      return "On hold";
    case "resolved":
      return "Report pending";
    case "completed":
      return "Completed";
    case "cancelled":
      return "Cancelled";
  }
}

export const OPEN_STATUSES: JobStatus[] = ["new", "assigned", "reached", "on_hold", "resolved"];
export const isOpen = (s: JobStatus) => OPEN_STATUSES.includes(s);

const IST = "Asia/Kolkata";
const asDate = (iso: string) => new Date(iso.length === 10 ? iso + "T00:00:00+05:30" : iso);

export const fmtDate = (iso: string | null | undefined) =>
  iso ? asDate(iso).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric", timeZone: IST }) : "—";

export const fmtShortDate = (iso: string | null | undefined) =>
  iso ? asDate(iso).toLocaleDateString("en-IN", { day: "numeric", month: "short", timeZone: IST }) : "—";

export const fmtDateTime = (iso: string | null | undefined) =>
  iso
    ? asDate(iso).toLocaleString("en-IN", {
        day: "numeric",
        month: "short",
        year: "numeric",
        hour: "numeric",
        minute: "2-digit",
        hour12: true,
        timeZone: IST,
      })
    : "—";

export const fmtTime = (iso: string | null | undefined) =>
  iso ? asDate(iso).toLocaleTimeString("en-IN", { hour: "numeric", minute: "2-digit", hour12: true, timeZone: IST }) : "—";

/** Date in India as YYYY-MM-DD */
export const dateIST = (d = new Date()) => d.toLocaleDateString("en-CA", { timeZone: IST });
export const todayIST = () => dateIST();
export const addDays = (ymd: string, n: number) => {
  const d = asDate(ymd);
  d.setDate(d.getDate() + n);
  return dateIST(d);
};

export const isPmOverdue = (job: Pick<Job, "job_type" | "status" | "due_date">) =>
  job.job_type === "pm" && ["new", "assigned", "on_hold"].includes(job.status) && !!job.due_date && job.due_date < todayIST();

export const mapsLink = (lat: number | null, lng: number | null, fallback?: string | null) =>
  lat != null && lng != null
    ? `https://www.google.com/maps/dir/?api=1&destination=${lat},${lng}`
    : fallback
      ? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(fallback)}`
      : null;

export const telLink = (phone: string | null | undefined) => (phone ? `tel:${phone.replace(/[^\d+]/g, "")}` : null);

export const quarterOf = (ymd: string) => {
  const [y, m] = ymd.split("-").map(Number);
  return { year: y, quarter: Math.floor((m - 1) / 3) + 1 };
};
export const quarterRange = (year: number, quarter: number) => {
  const m = (quarter - 1) * 3 + 1;
  const start = `${year}-${String(m).padStart(2, "0")}-01`;
  const endMonth = new Date(Date.UTC(year, m + 2, 1));
  const end = new Date(endMonth.getTime() + 0); // first day after the quarter
  return { start, endExclusive: end.toISOString().slice(0, 10) };
};

export const plural = (n: number, one: string, many = one + "s") => `${n} ${n === 1 ? one : many}`;
