// Shapes of the database rows (see supabase/migrations)

export type Role = "admin" | "office" | "technician";
export type SiteType = "branch" | "atm" | "branch_atm" | "office" | "other";
export type EquipmentType = "ac" | "ups" | "inverter" | "battery" | "stabilizer" | "other";
export type JobType = "complaint" | "pm";
export type JobStatus = "new" | "assigned" | "reached" | "on_hold" | "resolved" | "completed" | "cancelled";
export type JobSource = "call" | "whatsapp" | "email" | "visit" | "other";
export type Priority = "normal" | "urgent";
export type ReportResult = "fixed" | "partially_fixed" | "not_fixed" | "needs_part";
export type OptionCategory = "make" | "fault" | "work_done" | "part" | "condition" | "hold_reason" | "cancel_reason";

export interface Company {
  id: string;
  name: string;
  short_name: string | null;
  address: string | null;
  phone: string | null;
  email: string | null;
  gstin: string | null;
  logo_path: string | null;
  report_footer: string | null;
}

export interface Profile {
  id: string;
  company_id: string;
  username: string;
  full_name: string;
  phone: string | null;
  role: Role;
  area: string | null;
  is_active: boolean;
  created_at: string;
}

export interface Bank {
  id: string;
  code: string;
  name: string;
  is_active: boolean;
}

export interface RegionalOffice {
  id: string;
  bank_id: string;
  name: string;
  city: string | null;
  address: string | null;
  contact_person: string | null;
  phone: string | null;
  email: string | null;
  is_active: boolean;
}

export interface Site {
  id: string;
  bank_id: string;
  regional_office_id: string | null;
  site_type: SiteType;
  name: string;
  branch_code: string | null;
  area: string | null;
  city: string | null;
  address: string | null;
  pincode: string | null;
  lat: number | null;
  lng: number | null;
  bm_name: string | null;
  bm_phone: string | null;
  contact_phone: string | null;
  email: string | null;
  notes: string | null;
  is_active: boolean;
}

export interface Equipment {
  id: string;
  site_id: string;
  equipment_type: EquipmentType;
  make: string | null;
  model: string | null;
  capacity: string | null;
  serial_no: string | null;
  quantity: number;
  is_active: boolean;
}

export interface AmcRow {
  id: string;
  site_id: string;
  contract_ref: string | null;
  start_date: string;
  end_date: string;
  pm_visits: number;
  equipment_types: EquipmentType[];
  contract_value: number | null;
  renewed_from: string | null;
  is_cancelled: boolean;
  notes: string | null;
  // from amc_overview
  site_name: string;
  branch_code: string | null;
  area: string | null;
  bank_code: string;
  days_left: number;
  amc_status: "active" | "expiring" | "expired" | "upcoming" | "cancelled";
  pm_total: number;
  pm_done: number;
  is_renewed: boolean;
}

export interface Job {
  id: string;
  company_id: string;
  job_number: string;
  job_type: JobType;
  site_id: string;
  amc_contract_id: string | null;
  equipment_type: EquipmentType | null;
  problem: string | null;
  source: JobSource | null;
  caller_name: string | null;
  caller_phone: string | null;
  priority: Priority;
  due_date: string | null;
  scheduled_date: string | null;
  status: JobStatus;
  technician_id: string | null;
  hold_reason: string | null;
  hold_note: string | null;
  cancel_reason: string | null;
  assigned_at: string | null;
  reached_at: string | null;
  reached_distance_m: number | null;
  resolved_at: string | null;
  completed_at: string | null;
  created_at: string;
  // from job_list
  site_name: string;
  branch_code: string | null;
  site_type: SiteType;
  area: string | null;
  city: string | null;
  site_address: string | null;
  site_lat: number | null;
  site_lng: number | null;
  bm_name: string | null;
  bm_phone: string | null;
  site_phone: string | null;
  bank_id: string;
  bank_code: string;
  bank_name: string;
  regional_office_id: string | null;
  regional_office_name: string | null;
  technician_name: string | null;
  technician_phone: string | null;
  report_id: string | null;
  report_version: number | null;
  report_pdf_path: string | null;
}

export interface JobEvent {
  id: string;
  job_id: string;
  event: string;
  from_status: JobStatus | null;
  to_status: JobStatus | null;
  note: string | null;
  lat: number | null;
  lng: number | null;
  actor_id: string | null;
  happened_at: string;
}

export interface ReportItem {
  equipment_type: EquipmentType;
  unit_no?: number; // AC 1, AC 2 … within the same equipment type
  readings?: Record<string, string>; // equipment-specific readings (see equipmentSpec.ts)
  make?: string;
  model?: string;
  capacity?: string;
  serial_no?: string;
  quantity?: number;
  faults: string[];
  work_done: string[];
  condition?: string;
}

export interface PartUsed {
  name: string;
  qty: number;
}

export interface JobReport {
  id: string;
  job_id: string;
  version: number;
  supersedes: string | null;
  items: ReportItem[];
  parts_replaced: PartUsed[];
  result: ReportResult;
  remarks: string | null;
  technician_id: string;
  bm_name: string;
  bm_designation: string | null;
  signature_path: string;
  signed_at: string;
  signed_lat: number | null;
  signed_lng: number | null;
  signed_distance_m: number | null;
  pdf_path: string | null;
  pdf_sha256: string | null;
  created_at: string;
}

export interface Attachment {
  id: string;
  job_id: string;
  kind: "photo" | "signature" | "report_pdf" | "other";
  storage_path: string;
  caption: string | null;
  taken_at: string;
}

export interface ReportOption {
  id: string;
  category: OptionCategory;
  equipment_type: EquipmentType | null;
  label: string;
  sort_order: number;
  is_active: boolean;
}

export interface DashboardCounts {
  new_complaints: number;
  open_jobs: number;
  on_hold: number;
  today_planned: number;
  completed_today: number;
  pm_overdue: number;
  pm_due_month: number;
  amc_expiring_30d: number;
}

export interface QuarterlyPack {
  id: string;
  regional_office_id: string;
  year: number;
  quarter: number;
  pdf_path: string;
  job_count: number;
  generated_at: string;
}

export interface ActivityRow {
  id: number;
  actor_id: string | null;
  entity: string;
  entity_id: string | null;
  action: string;
  changes: Record<string, unknown> | null;
  created_at: string;
}
