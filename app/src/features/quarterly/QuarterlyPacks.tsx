import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { PDFDocument, StandardFonts, rgb } from "pdf-lib";
import { drawLogoMark } from "../../shared/pdf/logoMark";
import { CheckCircle2, Download, FileStack, Share2 } from "lucide-react";
import { useNavigate } from "react-router-dom";
import { FormSection, Group, MenuRow } from "../../shared/ui/settings";
import { useCompany, useRegionalOffices, useBanks } from "../../shared/lib/data";
import { fmtDate, fmtDateTime, quarterOf, quarterRange, resultLabel, todayIST } from "../../shared/lib/format";
import { downloadBlob, errorText, must, supabase } from "../../shared/lib/supabase";
import { downloadFile, shareFile } from "../../shared/lib/device";
import { fetchJobs } from "../../shared/lib/data";
import type { Job, QuarterlyPack, ReportResult } from "../../shared/lib/types";
import { Page, TopBar } from "../../shared/ui/AppShell";
import { Button, EmptyState, ErrorBox, Field, Notice, Select } from "../../shared/ui/ui";

const QLABEL = ["", "Apr–Jun", "Jul–Sep", "Oct–Dec", "Jan–Mar"];
// Indian financial-year quarters: Q1 = Apr–Jun … Q4 = Jan–Mar
const fyQuarter = (calQ: number) => (calQ === 1 ? 4 : calQ - 1);
const label = (year: number, quarter: number) => `${QLABEL[fyQuarter(quarter)]} ${year} (FY Q${fyQuarter(quarter)})`;

export default function QuarterlyPacks() {
  const navigate = useNavigate();
  const qc = useQueryClient();
  const { data: company } = useCompany();
  const { data: ros } = useRegionalOffices();
  const { data: banks } = useBanks();
  const now = quarterOf(todayIST());
  const prev = now.quarter === 1 ? { year: now.year - 1, quarter: 4 } : { year: now.year, quarter: now.quarter - 1 };
  const [ro, setRo] = useState("");
  const [period, setPeriod] = useState(`${prev.year}-${prev.quarter}`);
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState("");
  const [err, setErr] = useState<string | null>(null);
  const [result, setResult] = useState<{
    blob: Blob;
    name: string;
    missing: string[];
    count: number;
  } | null>(null);

  const packs = useQuery({
    queryKey: ["packs"],
    queryFn: () => must(supabase.from("quarterly_packs").select("*").order("generated_at", { ascending: false }).limit(50)) as Promise<QuarterlyPack[]>,
  });

  const periods = Array.from({ length: 8 }, (_, i) => {
    let y = now.year;
    let q = now.quarter - i;
    while (q < 1) {
      q += 4;
      y -= 1;
    }
    return { value: `${y}-${q}`, label: label(y, q) };
  });

  const roName = (id: string) => {
    const r = ros?.find((x) => x.id === id);
    return r ? `${banks?.find((b) => b.id === r.bank_id)?.code ?? ""} ${r.name}` : "";
  };

  async function generate() {
    if (!ro) return setErr("Choose the regional office.");
    setBusy(true);
    setErr(null);
    setResult(null);
    try {
      const [year, quarter] = period.split("-").map(Number);
      const { start, endExclusive } = quarterRange(year, quarter);
      setProgress("Finding completed jobs…");
      const jobs = (
        await fetchJobs({
          statuses: ["completed"],
          completedFrom: `${start}T00:00:00+05:30`,
          completedTo: `${endExclusive}T00:00:00+05:30`,
          order: "completed",
          limit: 5000,
        })
      )
        .filter((j) => j.regional_office_id === ro)
        .sort((a, b) => (a.completed_at ?? "").localeCompare(b.completed_at ?? ""));
      if (!jobs.length) throw new Error("No completed jobs for this regional office in that quarter.");

      const reports = (await must(
        supabase
          .from("job_reports")
          .select("job_id, version, result, pdf_path, bm_name")
          .in(
            "job_id",
            jobs.map((j) => j.id),
          )
          .order("version", { ascending: false }),
      )) as {
        job_id: string;
        version: number;
        result: ReportResult;
        pdf_path: string | null;
        bm_name: string;
      }[];
      const latest = new Map<string, (typeof reports)[number]>();
      for (const r of reports) if (!latest.has(r.job_id)) latest.set(r.job_id, r);

      const doc = await PDFDocument.create();
      await coverPages(doc, company?.name ?? "", roName(ro), label(year, quarter), jobs, latest);

      const missing: string[] = [];
      for (let i = 0; i < jobs.length; i++) {
        const j = jobs[i];
        setProgress(`Adding report ${i + 1} of ${jobs.length}…`);
        const r = latest.get(j.id);
        if (!r?.pdf_path) {
          missing.push(j.job_number);
          continue;
        }
        try {
          const bytes = new Uint8Array(await (await downloadBlob("job-files", r.pdf_path)).arrayBuffer());
          const src = await PDFDocument.load(bytes);
          const pages = await doc.copyPages(src, src.getPageIndices());
          pages.forEach((p) => doc.addPage(p));
        } catch {
          missing.push(j.job_number);
        }
      }
      setProgress("Saving pack…");
      const out = await doc.save();
      const blob = new Blob([out], { type: "application/pdf" });
      const name = `Service-Pack-${roName(ro).replace(/\s+/g, "-")}-${year}-Q${quarter}.pdf`;
      const path = `${company!.id}/packs/${ro}/${year}-Q${quarter}-${Date.now()}.pdf`;
      const up = await supabase.storage.from("company-assets").upload(path, blob, { contentType: "application/pdf" });
      if (up.error) throw up.error;
      await must(
        supabase.from("quarterly_packs").insert({
          regional_office_id: ro,
          year,
          quarter,
          pdf_path: path,
          job_count: jobs.length,
        }),
      );
      await qc.invalidateQueries({ queryKey: ["packs"] });
      setResult({ blob, name, missing, count: jobs.length });
    } catch (e) {
      setErr(errorText(e));
    } finally {
      setBusy(false);
      setProgress("");
    }
  }

  return (
    <>
      <TopBar back="/o/more" title="Quarterly report packs" subtitle="One PDF with every signed report" />
      <Page className="space-y-4">
        {ros && ros.length === 0 && (
          <Notice tone="warn">
            No regional offices yet. Add them in{" "}
            <button type="button" className="font-semibold underline" onClick={() => navigate("/o/more/branches")}>
              Banks &amp; Branches
            </button>{" "}
            and link branches to them.
          </Notice>
        )}
        <FormSection icon={FileStack} title="Make a pack" desc="Every signed report of one regional office for one quarter, in one PDF">
          <Field label="Regional office">
            <Select value={ro} onChange={(e) => setRo(e.target.value)}>
              <option value="">Choose…</option>
              {ros
                ?.filter((r) => r.is_active)
                .map((r) => (
                  <option key={r.id} value={r.id}>
                    {roName(r.id)}
                  </option>
                ))}
            </Select>
          </Field>
          <Field label="Quarter">
            <Select value={period} onChange={(e) => setPeriod(e.target.value)}>
              {periods.map((p) => (
                <option key={p.value} value={p.value}>
                  {p.label}
                </option>
              ))}
            </Select>
          </Field>
          {err && <ErrorBox message={err} />}
          <Button full loading={busy} disabled={!ro} onClick={generate}>
            {busy ? progress || "Working…" : ro ? "Make pack" : "Choose a regional office"}
          </Button>
        </FormSection>
        {result && (
          <div className="card space-y-3 border-success/30 p-4">
            <div className="flex items-center gap-2 font-semibold text-ink">
              <CheckCircle2 className="h-5 w-5 text-success" aria-hidden /> Pack ready – {result.count} jobs
            </div>
            {result.missing.length > 0 && (
              <Notice tone="warn">
                {result.missing.length} report PDF
                {result.missing.length > 1 ? "s" : ""} not uploaded yet (still on a technician's phone): {result.missing.join(", ")}. They are listed in the
                summary; make the pack again later to include them.
              </Notice>
            )}
            <div className="flex gap-2">
              <Button className="flex-1" onClick={() => shareFile(result.blob, result.name)}>
                <Share2 className="h-4 w-4" /> Share
              </Button>
              <Button className="flex-1" variant="secondary" onClick={() => downloadFile(result.blob, result.name)}>
                <Download className="h-4 w-4" /> Download
              </Button>
            </div>
          </div>
        )}

        {packs.data?.length === 0 ? (
          <div className="pt-2">
            <EmptyState icon={<FileStack className="h-8 w-8" />} title="No packs yet" text="Packs you make are kept here to download again." />
          </div>
        ) : (
          <Group title="Made earlier">
            {packs.data?.map((p) => (
              <MenuRow
                key={p.id}
                icon={FileStack}
                tone="green"
                chevron={false}
                title={`${roName(p.regional_office_id)} · ${label(p.year, p.quarter)}`}
                sub={`${p.job_count} jobs · made ${fmtDateTime(p.generated_at)}`}
                right={<Download className="h-5 w-5 text-accent" aria-label="Download" />}
                onClick={async () => {
                  try {
                    downloadFile(await downloadBlob("company-assets", p.pdf_path), `Service-Pack-${p.year}-Q${p.quarter}.pdf`);
                  } catch (e) {
                    setErr(errorText(e));
                  }
                }}
              />
            ))}
          </Group>
        )}
      </Page>
    </>
  );
}

async function coverPages(
  doc: PDFDocument,
  company: string,
  roLabel: string,
  period: string,
  jobs: Job[],
  latest: Map<string, { result: ReportResult; bm_name: string; pdf_path: string | null }>,
) {
  const font = await doc.embedFont(StandardFonts.Helvetica);
  const bold = await doc.embedFont(StandardFonts.HelveticaBold);
  const brand = rgb(0.118, 0.227, 0.541);
  const muted = rgb(0.35, 0.4, 0.47);
  const clean = (s: string) => s.replace(/[^\x20-\x7E -ÿ]/g, "?");
  const cols = [
    { h: "#", w: 22 },
    { h: "Job no.", w: 96 },
    { h: "Date", w: 66 },
    { h: "Branch", w: 150 },
    { h: "Type", w: 52 },
    { h: "Result", w: 60 },
    { h: "Signed by", w: 69 },
  ];
  let page = doc.addPage([595.28, 841.89]);
  let y = 800;
  const header = () => {
    let x = 40;
    page.drawRectangle({
      x: 40,
      y: y - 16,
      width: 515,
      height: 18,
      color: rgb(0.937, 0.957, 1),
    });
    for (const c of cols) {
      page.drawText(c.h, {
        x: x + 3,
        y: y - 11,
        size: 8,
        font: bold,
        color: brand,
      });
      x += c.w;
    }
    y -= 22;
  };
  drawLogoMark(page, 40, y + 14, 30);
  page.drawText(clean(company), {
    x: 82,
    y,
    size: 16,
    font: bold,
    color: brand,
  });
  y -= 22;
  page.drawText("Quarterly service report pack", {
    x: 40,
    y,
    size: 13,
    font: bold,
  });
  y -= 18;
  page.drawText(clean(`${roLabel}  |  ${period}  |  ${jobs.length} visits`), {
    x: 40,
    y,
    size: 10,
    font,
    color: muted,
  });
  y -= 14;
  const pm = jobs.filter((j) => j.job_type === "pm").length;
  page.drawText(`Complaints: ${jobs.length - pm}   PM visits: ${pm}   Prepared: ${fmtDate(todayIST())}`, { x: 40, y, size: 10, font, color: muted });
  y -= 24;
  header();
  jobs.forEach((j, i) => {
    if (y < 60) {
      page = doc.addPage([595.28, 841.89]);
      y = 800;
      header();
    }
    const r = latest.get(j.id);
    const cells = [
      String(i + 1),
      j.job_number,
      fmtDate(j.completed_at),
      `${j.bank_code} ${j.site_name}`,
      j.job_type === "pm" ? "PM" : "Complaint",
      r ? resultLabel(r.result) : "—",
      r?.bm_name ?? "—",
    ];
    let x = 40;
    cells.forEach((c, k) => {
      let t = clean(c);
      while (t.length > 1 && font.widthOfTextAtSize(t, 8.5) > cols[k].w - 6) t = t.slice(0, -2) + "…";
      page.drawText(t.replace("…", "..."), {
        x: x + 3,
        y: y - 9,
        size: 8.5,
        font,
        color: r?.pdf_path ? rgb(0.06, 0.09, 0.17) : muted,
      });
      x += cols[k].w;
    });
    page.drawLine({
      start: { x: 40, y: y - 14 },
      end: { x: 555, y: y - 14 },
      thickness: 0.4,
      color: rgb(0.886, 0.91, 0.941),
    });
    y -= 17;
  });
  y -= 10;
  if (y > 60)
    page.drawText("Each signed service report follows in the same order.", {
      x: 40,
      y,
      size: 9,
      font,
      color: muted,
    });
}
