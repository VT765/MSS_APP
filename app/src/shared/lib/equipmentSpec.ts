// What the technician records for each kind of equipment.
// Capacity + readings differ per equipment; they print in the report's equipment table.
import type { EquipmentType } from "./types";

export interface SpecField {
  key: string;
  label: string; // shown in the form
  short: string; // shown in the PDF
  unit?: string;
  kind: "number" | "text" | "select";
  options?: string[];
}

export interface EquipmentSpec {
  capacityOptions: string[];
  fields: SpecField[];
}

const num = (key: string, label: string, short: string, unit: string): SpecField => ({ key, label, short, unit, kind: "number" });

export const EQUIPMENT_SPEC: Record<EquipmentType, EquipmentSpec> = {
  ac: {
    capacityOptions: ["0.75 Ton", "1 Ton", "1.5 Ton", "2 Ton", "2.5 Ton", "3 Ton", "4 Ton", "5.5 Ton"],
    fields: [
      { key: "ac_type", label: "AC type", short: "Type", kind: "select", options: ["Split", "Window", "Cassette", "Tower", "Ductable"] },
      { key: "location", label: "Location (cabin, ATM room…)", short: "Location", kind: "text" },
      num("gas_pressure", "Gas pressure", "Gas", "psi"),
      num("supply_temp", "Supply air temp", "Supply air", "°C"),
      num("room_temp", "Room temp", "Room", "°C"),
      num("current", "Compressor current", "Current", "A"),
    ],
  },
  ups: {
    capacityOptions: ["1 kVA", "2 kVA", "3 kVA", "5 kVA", "6 kVA", "10 kVA", "15 kVA", "20 kVA"],
    fields: [
      num("input_v", "Input voltage", "Input", "V"),
      num("output_v", "Output voltage", "Output", "V"),
      num("battery_v", "Battery voltage", "Battery", "V DC"),
      num("load", "Load", "Load", "%"),
      num("backup", "Backup time", "Backup", "min"),
    ],
  },
  inverter: {
    capacityOptions: ["600 VA", "900 VA", "1100 VA", "1500 VA", "2 kVA", "3 kVA", "5 kVA"],
    fields: [
      num("output_v", "Output voltage", "Output", "V"),
      num("battery_v", "Battery voltage", "Battery", "V DC"),
      num("charging_a", "Charging current", "Charging", "A"),
    ],
  },
  battery: {
    capacityOptions: ["26 Ah", "42 Ah", "65 Ah", "100 Ah", "150 Ah", "200 Ah"],
    fields: [
      num("voltage", "Voltage", "Voltage", "V"),
      num("specific_gravity", "Specific gravity", "SG", ""),
      { key: "water_level", label: "Water level", short: "Water", kind: "select", options: ["OK", "Low", "Topped up", "Sealed (SMF)"] },
    ],
  },
  stabilizer: {
    capacityOptions: ["1 kVA", "2 kVA", "3 kVA", "5 kVA", "10 kVA"],
    fields: [num("input_v", "Input voltage", "Input", "V"), num("output_v", "Output voltage", "Output", "V")],
  },
  other: {
    capacityOptions: [],
    fields: [{ key: "description", label: "What equipment", short: "Item", kind: "text" }],
  },
};

/** "Gas 65 psi, Supply air 12 °C" for the PDF */
export function readingsText(type: EquipmentType, readings: Record<string, string> | undefined): string {
  if (!readings) return "";
  return EQUIPMENT_SPEC[type].fields
    .filter((f) => readings[f.key]?.toString().trim())
    .map((f) => `${f.short} ${readings[f.key]}${f.unit ? ` ${f.unit}` : ""}`)
    .join(", ");
}
