// Builds the A4 service report PDF on the phone (works offline).
// Wording comes from a fixed template, so every report reads the same.
import { PDFDocument, StandardFonts, rgb, type PDFFont, type PDFImage, type PDFPage } from "pdf-lib";
import type { Company, Job, PartUsed, ReportItem, ReportResult } from "../lib/types";
import { RESULTS, equipmentLabel, fmtDate, fmtDateTime, fmtTime, sourceLabel } from "../lib/format";
import { readingsText } from "../lib/equipmentSpec";
import { drawLogoMark } from "./logoMark";

export interface ReportPdfInput {
  company: Company;
  logo?: { bytes: Uint8Array; type: "png" | "jpg" } | null;
  job: Job;
  version: number;
  items: ReportItem[];
  parts: PartUsed[];
  result: ReportResult;
  remarks: string;
  technicianName: string;
  bmName: string;
  bmDesignation: string | null; // optional: Branch Manager, Deputy Branch Manager …
  signaturePng: Uint8Array;
  signedAt: string;
  signedLat: number | null;
  signedLng: number | null;
  reachedAt: string | null;
}

const BRAND = rgb(0.118, 0.227, 0.541); // #1E3A8A
const INK = rgb(0.059, 0.09, 0.165);
const MUTED = rgb(0.278, 0.333, 0.412);
const LINE = rgb(0.886, 0.91, 0.941);
const TINT = rgb(0.937, 0.957, 1);

// Standard PDF fonts only cover Western characters; replace anything else
const WIN_ANSI_EXTRA = "€‚ƒ„…†‡ˆ‰Š‹ŒŽ‘’“”•–—˜™š›œžŸ";
function safe(s: string | null | undefined): string {
  if (!s) return "";
  return [...s.replace(/₹/g, "Rs.").replace(/\t/g, " ")]
    .map((c) => {
      const n = c.charCodeAt(0);
      return (n >= 32 && n <= 126) || (n >= 160 && n <= 255) || WIN_ANSI_EXTRA.includes(c) || c === "\n" ? c : "?";
    })
    .join("");
}

class Writer {
  doc: PDFDocument;
  page!: PDFPage;
  y = 0;
  readonly m = 40;
  readonly w = 595.28;
  readonly h = 841.89;
  constructor(
    doc: PDFDocument,
    public font: PDFFont,
    public bold: PDFFont,
    private footer: string,
  ) {
    this.doc = doc;
    this.newPage();
  }
  get cw() {
    return this.w - this.m * 2;
  }
  newPage() {
    this.page = this.doc.addPage([this.w, this.h]);
    this.y = this.h - this.m;
  }
  ensure(space: number) {
    if (this.y - space < this.m + 30) this.newPage();
  }
  wrap(text: string, size: number, width: number, f = this.font): string[] {
    const out: string[] = [];
    for (const para of safe(text).split("\n")) {
      let line = "";
      for (const word of para.split(/\s+/)) {
        const t = line ? `${line} ${word}` : word;
        if (f.widthOfTextAtSize(t, size) <= width) line = t;
        else {
          if (line) out.push(line);
          // very long word: hard-break
          let wd = word;
          while (f.widthOfTextAtSize(wd, size) > width && wd.length > 1) {
            let k = wd.length;
            while (k > 1 && f.widthOfTextAtSize(wd.slice(0, k), size) > width) k--;
            out.push(wd.slice(0, k));
            wd = wd.slice(k);
          }
          line = wd;
        }
      }
      out.push(line);
    }
    return out;
  }
  text(s: string, o: { x?: number; size?: number; bold?: boolean; color?: ReturnType<typeof rgb>; width?: number; gap?: number } = {}) {
    const size = o.size ?? 10;
    const f = o.bold ? this.bold : this.font;
    const lines = this.wrap(s, size, o.width ?? this.cw - ((o.x ?? this.m) - this.m), f);
    const lh = size * 1.35;
    for (const ln of lines) {
      this.ensure(lh);
      this.page.drawText(ln, { x: o.x ?? this.m, y: this.y - size, size, font: f, color: o.color ?? INK });
      this.y -= lh;
    }
    this.y -= o.gap ?? 0;
  }
  rule(color = LINE, thickness = 0.8) {
    this.page.drawLine({ start: { x: this.m, y: this.y }, end: { x: this.w - this.m, y: this.y }, thickness, color });
  }
  heading(s: string) {
    this.ensure(40);
    this.y -= 6;
    this.page.drawRectangle({ x: this.m, y: this.y - 15, width: this.cw, height: 15, color: TINT });
    this.page.drawText(safe(s).toUpperCase(), { x: this.m + 6, y: this.y - 11, size: 8, font: this.bold, color: BRAND });
    this.y -= 21;
  }
  /** label/value pairs in two columns */
  grid(rows: [string, string][]) {
    const colW = this.cw / 2;
    for (let i = 0; i < rows.length; i += 2) {
      const pair = rows.slice(i, i + 2);
      const heights = pair.map(([, v]) => this.wrap(v || "—", 9.5, colW - 12, this.bold).length);
      const hgt = Math.max(...heights) * 12 + 9;
      this.ensure(hgt);
      pair.forEach(([k, v], j) => {
        const x = this.m + j * colW;
        this.page.drawText(safe(k), { x, y: this.y - 7, size: 7, font: this.font, color: MUTED });
        this.wrap(v || "—", 9.5, colW - 12, this.bold).forEach((ln, n) =>
          this.page.drawText(ln, { x, y: this.y - 18 - n * 12, size: 9.5, font: this.bold, color: INK }),
        );
      });
      this.y -= hgt + 3;
    }
  }
  table(head: string[], widths: number[], rows: string[][]) {
    const total = widths.reduce((a, b) => a + b, 0);
    const ws = widths.map((w) => (w / total) * this.cw);
    const row = (cells: string[], isHead: boolean) => {
      const f = isHead ? this.bold : this.font;
      const size = isHead ? 7.5 : 9;
      const wrapped = cells.map((c, i) => this.wrap(c || "—", size, ws[i] - 8, f));
      const hgt = Math.max(...wrapped.map((w) => w.length)) * size * 1.3 + 7;
      this.ensure(hgt);
      if (isHead) this.page.drawRectangle({ x: this.m, y: this.y - hgt, width: this.cw, height: hgt, color: TINT });
      let x = this.m;
      wrapped.forEach((lines, i) => {
        lines.forEach((ln, n) =>
          this.page.drawText(ln, { x: x + 4, y: this.y - 3.5 - size - n * size * 1.3, size, font: f, color: isHead ? BRAND : INK }),
        );
        x += ws[i];
      });
      this.y -= hgt;
      this.rule();
    };
    row(head, true);
    rows.forEach((r) => row(r, false));
    this.y -= 4;
  }
  finish() {
    const pages = this.doc.getPages();
    pages.forEach((p, i) => {
      p.drawLine({ start: { x: this.m, y: 34 }, end: { x: this.w - this.m, y: 34 }, thickness: 0.6, color: LINE });
      const f = this.wrap(this.footer, 7, this.cw - 60);
      f.slice(0, 2).forEach((ln, n) => p.drawText(ln, { x: this.m, y: 24 - n * 9, size: 7, font: this.font, color: MUTED }));
      const pg = `Page ${i + 1} of ${pages.length}`;
      p.drawText(pg, { x: this.w - this.m - this.font.widthOfTextAtSize(pg, 7), y: 24, size: 7, font: this.font, color: MUTED });
    });
  }
}

const list = (a: string[] | undefined) => (a && a.length ? a.join(", ") : "—");
const lower = (s: string) => s.charAt(0).toLowerCase() + s.slice(1);

/** One-paragraph summary in plain professional English */
export function reportSummary(i: ReportPdfInput): string {
  const visit = i.job.job_type === "pm" ? "a scheduled preventive maintenance (PM) visit" : "a service complaint";
  const when = i.reachedAt ?? i.signedAt;
  const parts: string[] = [
    `Our technician ${i.technicianName} attended ${i.job.bank_code} ${i.job.site_name} on ${fmtDate(when)} at ${fmtTime(when)} for ${visit}.`,
  ];
  if (i.job.job_type === "complaint" && i.job.problem) parts.push(`The problem reported was: "${i.job.problem.trim().replace(/\.$/, "")}".`);
  // "2 x AC (Voltas), 1 x UPS (APC)" – units of the same type and make counted together
  const counts = new Map<string, number>();
  for (const it of i.items) {
    const k = `${equipmentLabel(it.equipment_type)}${it.make ? ` (${it.make})` : ""}`;
    counts.set(k, (counts.get(k) ?? 0) + (it.quantity ?? 1));
  }
  const machines = [...counts].map(([k, n]) => `${n > 1 ? `${n} x ` : ""}${k}`);
  if (machines.length) parts.push(`The following equipment was checked: ${machines.join(", ")}.`);
  const faults = [...new Set(i.items.flatMap((it) => it.faults))].filter((f) => !/no fault/i.test(f));
  parts.push(faults.length ? `On inspection, the following was found: ${faults.map(lower).join("; ")}.` : "On inspection, no fault was found.");
  const work = [...new Set(i.items.flatMap((it) => it.work_done))];
  if (work.length) parts.push(`Work carried out: ${work.map(lower).join("; ")}.`);
  if (i.parts.length) parts.push(`Parts replaced: ${i.parts.map((p) => `${p.name} (qty ${p.qty})`).join(", ")}.`);
  parts.push(RESULTS.find((r) => r.value === i.result)?.sentence ?? "");
  return parts.filter(Boolean).join(" ");
}

export async function buildReportPdf(i: ReportPdfInput): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  const reportNo = `${i.job.job_number}${i.version > 1 ? `-v${i.version}` : ""}`;
  doc.setTitle(`Service Report ${reportNo}`);
  doc.setAuthor(i.company.name);
  doc.setSubject(`${i.job.bank_code} ${i.job.site_name}`);
  doc.setCreator("Maruti Service app");
  doc.setCreationDate(new Date(i.signedAt));

  const font = await doc.embedFont(StandardFonts.Helvetica);
  const bold = await doc.embedFont(StandardFonts.HelveticaBold);
  const w = new Writer(
    doc,
    font,
    bold,
    i.company.report_footer ??
      "This report was signed digitally by the Branch Manager at the branch. Time and location are recorded by the service app.",
  );

  // ---------- Header ----------
  let logo: PDFImage | null = null;
  if (i.logo) {
    try {
      logo = i.logo.type === "png" ? await doc.embedPng(i.logo.bytes) : await doc.embedJpg(i.logo.bytes);
    } catch {
      logo = null;
    }
  }
  const top = w.y;
  let textX = w.m;
  if (logo) {
    const s = logo.scaleToFit(56, 56);
    w.page.drawImage(logo, { x: w.m, y: top - s.height, width: s.width, height: s.height });
    textX = w.m + s.width + 12;
  } else {
    // no logo uploaded in Company details: use the app's own mark
    drawLogoMark(w.page, w.m, top - 4, 38);
    textX = w.m + 38 + 12;
  }
  w.page.drawText(safe(i.company.name), { x: textX, y: top - 18, size: 16, font: bold, color: BRAND });
  const contact = [i.company.address, i.company.phone && `Ph: ${i.company.phone}`, i.company.email].filter(Boolean).join("  |  ");
  w.page.drawText(safe(contact), { x: textX, y: top - 32, size: 8.5, font, color: MUTED });
  if (i.company.gstin) w.page.drawText(safe(`GSTIN: ${i.company.gstin}`), { x: textX, y: top - 44, size: 8.5, font, color: MUTED });

  const title = "SERVICE REPORT";
  w.page.drawText(title, { x: w.w - w.m - bold.widthOfTextAtSize(title, 14), y: top - 18, size: 14, font: bold, color: INK });
  const no = `No. ${reportNo}`;
  w.page.drawText(safe(no), { x: w.w - w.m - font.widthOfTextAtSize(no, 9), y: top - 32, size: 9, font, color: MUTED });
  const dt = `Date: ${fmtDate(i.signedAt)}`;
  w.page.drawText(dt, { x: w.w - w.m - font.widthOfTextAtSize(dt, 9), y: top - 44, size: 9, font, color: MUTED });
  w.y = top - 56;
  w.rule(BRAND, 1.5);
  w.y -= 4;

  // ---------- Site ----------
  w.heading("Bank and branch");
  w.grid([
    ["Bank", i.job.bank_name],
    ["Branch / site", `${i.job.site_name}${i.job.branch_code ? ` (Code ${i.job.branch_code})` : ""}`],
    ["Address", [i.job.site_address, i.job.city].filter(Boolean).join(", ")],
    ["Regional office", i.job.regional_office_name ?? "—"],
  ]);

  // ---------- Visit ----------
  w.heading("Visit details");
  const visitRows: [string, string][] = [["Type of visit", i.job.job_type === "pm" ? "Preventive maintenance (AMC)" : "Complaint"]];
  if (i.job.job_type === "complaint") {
    visitRows.push(["Complaint received", `${fmtDateTime(i.job.created_at)} via ${sourceLabel(i.job.source)}`]);
    visitRows.push(["Reported by", [i.job.caller_name, i.job.caller_phone].filter(Boolean).join(", ") || "—"]);
    visitRows.push(["Problem reported", i.job.problem ?? "—"]);
  } else {
    visitRows.push(["PM due date", fmtDate(i.job.due_date)]);
    visitRows.push(["Planned for", fmtDate(i.job.scheduled_date)]);
  }
  visitRows.push(["Technician reached", i.reachedAt ? fmtDateTime(i.reachedAt) : "—"]);
  visitRows.push(["Work completed", fmtDateTime(i.signedAt)]);
  w.grid(visitRows);

  // ---------- Summary ----------
  w.heading("Service summary");
  w.text(reportSummary(i), { size: 9.5, gap: 2 });

  // ---------- Equipment ----------
  w.heading("Equipment checked");
  w.table(
    ["Equipment", "Make / model / capacity", "Readings", "Fault found", "Work done", "Condition"],
    [11, 17, 18, 17, 21, 16],
    i.items.map((it) => [
      `${equipmentLabel(it.equipment_type)}${it.unit_no ? ` ${it.unit_no}` : ""}${it.quantity && it.quantity > 1 ? ` x ${it.quantity}` : ""}${
        it.readings?.location ? `\n${it.readings.location}` : ""
      }`,
      [[it.make, it.model].filter(Boolean).join(" "), it.capacity, it.serial_no && `S/N ${it.serial_no}`].filter(Boolean).join(", ") || "—",
      readingsText(it.equipment_type, Object.fromEntries(Object.entries(it.readings ?? {}).filter(([k]) => k !== "location"))) || "—",
      list(it.faults),
      list(it.work_done),
      it.condition ?? "—",
    ]),
  );

  if (i.parts.length) {
    w.heading("Parts replaced");
    w.table(["Part", "Qty"], [80, 20], i.parts.map((p) => [p.name, String(p.qty)]));
  }

  w.y -= 2;
  w.text(`Result of visit: ${RESULTS.find((r) => r.value === i.result)?.label ?? i.result}`, { size: 9.5, bold: true });
  if (i.remarks) w.text(`Remarks: ${i.remarks}`, { size: 9.5, gap: 2 });

  // ---------- Verification ----------
  w.ensure(150);
  w.heading("Verified by bank");
  const boxTop = w.y;
  const boxH = 118;
  w.page.drawRectangle({ x: w.m, y: boxTop - boxH, width: w.cw, height: boxH, borderColor: BRAND, borderWidth: 1 });
  const sig = await doc.embedPng(i.signaturePng);
  const ss = sig.scaleToFit(210, 64);
  w.page.drawImage(sig, { x: w.m + 14, y: boxTop - 10 - ss.height, width: ss.width, height: ss.height });
  w.page.drawLine({ start: { x: w.m + 14, y: boxTop - 80 }, end: { x: w.m + 240, y: boxTop - 80 }, thickness: 0.6, color: MUTED });
  w.page.drawText(safe(i.bmName), { x: w.m + 14, y: boxTop - 94, size: 10, font: bold, color: INK });
  w.page.drawText(safe([i.bmDesignation, `${i.job.bank_code} ${i.job.site_name}`].filter(Boolean).join(", ")), {
    x: w.m + 14,
    y: boxTop - 107,
    size: 8.5,
    font,
    color: MUTED,
  });

  const rx = w.m + 262;
  const facts: [string, string][] = [
    ["Signed on", fmtDateTime(i.signedAt)],
    [
      "Location at signing",
      i.signedLat != null && i.signedLng != null ? `${i.signedLat.toFixed(5)}, ${i.signedLng.toFixed(5)}` : "Not available",
    ],
    ["Technician", i.technicianName],
    ["Report ID", reportNo],
  ];
  facts.forEach(([k, v], n) => {
    w.page.drawText(safe(k), { x: rx, y: boxTop - 16 - n * 26, size: 7, font, color: MUTED });
    w.page.drawText(safe(v), { x: rx, y: boxTop - 27 - n * 26, size: 9.5, font: bold, color: INK });
  });
  w.y = boxTop - boxH - 10;
  w.text("I confirm that the above work was carried out at our branch to my satisfaction.", { size: 8.5, color: MUTED });

  w.finish();
  return doc.save();
}

export { reportFileName } from "../../features/reports/reportFiles";
