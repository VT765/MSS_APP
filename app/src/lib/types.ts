// Shapes of the database rows and views (see supabase/migrations)

export type Role = "admin" | "technician" | "client";
export type EquipmentType = "ac" | "ups" | "inverter" | "battery" | "other";
export type JobType = "complaint" | "pm_visit";
export type JobStatus = "new" | "assigned" | "on_the_way" | "on_site" | "resolved" | "cancelled";
export type PhotoKind = "problem" | "before" | "after";

export interface Profile {
  id: string;
  full_name: string;
  phone: string | null;
  email: string | null;
  role: Role;
  site_id: string | null;
  area: string | null;
  is_active: boolean;
}

export interface Site {
  id: string;
  bank_id: string;
  name: string;
  site_type: "branch" | "atm" | "branch_atm";
  code: string | null;
  area: string | null;
  address: string | null;
  latitude: number | null;
  longitude: number | null;
  contact_name: string | null;
  contact_phone: string | null;
  banks?: { code: string; name: string } | null;
}

/** Row of the `job_list` view: a job plus site, bank and technician names */
export interface Job {
  id: string;
  job_number: string;
  job_type: JobType;
  site_id: string;
  equipment_type: EquipmentType | null;
  problem: string | null;
  contact_phone: string | null;
  scheduled_date: string | null;
  status: JobStatus;
  technician_id: string | null;
  assigned_at: string | null;
  started_at: string | null;
  checked_in_at: string | null;
  check_in_lat: number | null;
  check_in_lng: number | null;
  check_in_distance_m: number | null;
  resolved_at: string | null;
  remarks: string | null;
  created_at: string;
  site_name: string;
  site_code: string | null;
  area: string | null;
  site_address: string | null;
  site_lat: number | null;
  site_lng: number | null;
  bank_code: string;
  technician_name: string | null;
  technician_phone: string | null;
}

export interface JobEvent {
  id: number;
  job_id: string;
  status: JobStatus;
  note: string | null;
  latitude: number | null;
  longitude: number | null;
  created_at: string;
}

export interface JobPhoto {
  id: string;
  job_id: string;
  kind: PhotoKind;
  storage_path: string;
  taken_at: string | null;
  created_at: string;
}

export interface AmcOverview {
  id: string;
  site_id: string;
  site_name: string;
  site_code: string | null;
  area: string | null;
  bank_code: string;
  contract_ref: string | null;
  start_date: string;
  end_date: string;
  days_left: number;
  pm_visits_per_year: number;
  pm_total: number;
  pm_done: number;
}

export interface Technician {
  id: string;
  full_name: string;
  phone: string | null;
  area: string | null;
}

export interface DashboardCounts {
  new_complaints: number;
  open_complaints: number;
  pm_due_this_month: number;
  pm_overdue: number;
  amc_expiring_30d: number;
}
