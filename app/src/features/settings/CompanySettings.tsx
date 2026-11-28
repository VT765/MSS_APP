import { useEffect, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { qk, useCompany } from "../../shared/lib/data";
import { errorText, must, signedUrl, supabase } from "../../shared/lib/supabase";
import { Page, TopBar } from "../../shared/ui/AppShell";
import { Button, ErrorBox, Field, Input, Notice, Spinner, Textarea } from "../../shared/ui/ui";

export default function CompanySettings() {
  const qc = useQueryClient();
  const { data: company, isLoading } = useCompany();
  const [f, setF] = useState({ name: "", short_name: "", address: "", phone: "", email: "", gstin: "", report_footer: "" });
  const [logoUrl, setLogoUrl] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [logoBusy, setLogoBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [msg, setMsg] = useState<string | null>(null);

  useEffect(() => {
    if (!company) return;
    setF({
      name: company.name,
      short_name: company.short_name ?? "",
      address: company.address ?? "",
      phone: company.phone ?? "",
      email: company.email ?? "",
      gstin: company.gstin ?? "",
      report_footer: company.report_footer ?? "",
    });
    if (company.logo_path) signedUrl("company-assets", company.logo_path).then(setLogoUrl).catch(() => setLogoUrl(null));
  }, [company]);

  if (isLoading || !company) return <Spinner />;

  async function save() {
    if (!f.name.trim()) return setErr("Company name is required.");
    setBusy(true);
    setErr(null);
    setMsg(null);
    try {
      const nz = (s: string) => s.trim() || null;
      await must(
        supabase
          .from("companies")
          .update({ name: f.name.trim(), short_name: nz(f.short_name), address: nz(f.address), phone: nz(f.phone), email: nz(f.email), gstin: nz(f.gstin), report_footer: nz(f.report_footer) })
          .eq("id", company!.id),
      );
      await qc.invalidateQueries({ queryKey: qk.company });
      setMsg("Saved. New reports will use these details.");
    } catch (e) {
      setErr(errorText(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <TopBar back="/o/more" title="Company details" subtitle="Printed on every service report" />
      <Page className="space-y-4">
        <Field label="Logo" hint="PNG or JPG, square works best. Shown at the top of reports.">
          <div className="flex items-center gap-3">
            <div className="flex h-16 w-16 items-center justify-center overflow-hidden rounded border border-ink-line bg-surface">
              {logoUrl ? <img src={logoUrl} alt="Logo" className="h-full w-full object-contain" /> : <span className="text-xs text-ink-muted">None</span>}
            </div>
            <label className="cursor-pointer">
              <span className="inline-flex min-h-[36px] items-center rounded border border-brand px-3 text-sm font-semibold text-accent">{logoBusy ? "Uploading…" : "Choose logo"}</span>
              <input
                type="file"
                accept="image/png,image/jpeg"
                className="hidden"
                onChange={async (e) => {
                  const file = e.target.files?.[0];
                  e.target.value = "";
                  if (!file) return;
                  setLogoBusy(true);
                  setErr(null);
                  try {
                    const ext = file.type.includes("png") ? "png" : "jpg";
                    const path = `${company!.id}/logo-${Date.now()}.${ext}`;
                    const up = await supabase.storage.from("company-assets").upload(path, file, { contentType: file.type });
                    if (up.error) throw up.error;
                    await must(supabase.from("companies").update({ logo_path: path }).eq("id", company!.id));
                    await qc.invalidateQueries({ queryKey: qk.company });
                    setLogoUrl(await signedUrl("company-assets", path));
                  } catch (er) {
                    setErr(errorText(er));
                  } finally {
                    setLogoBusy(false);
                  }
                }}
              />
            </label>
          </div>
        </Field>
        <Field label="Company name" required>
          <Input value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} />
        </Field>
        <Field label="Address">
          <Textarea rows={2} value={f.address} onChange={(e) => setF({ ...f, address: e.target.value })} />
        </Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Phone / helpline">
            <Input inputMode="tel" value={f.phone} onChange={(e) => setF({ ...f, phone: e.target.value })} />
          </Field>
          <Field label="Email">
            <Input type="email" value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} />
          </Field>
        </div>
        <Field label="GSTIN">
          <Input value={f.gstin} onChange={(e) => setF({ ...f, gstin: e.target.value.toUpperCase() })} />
        </Field>
        <Field label="Report footer" hint="Small print at the bottom of each report page">
          <Textarea value={f.report_footer} onChange={(e) => setF({ ...f, report_footer: e.target.value })} />
        </Field>
        {err && <ErrorBox message={err} />}
        {msg && <Notice>{msg}</Notice>}
        <Button full loading={busy} onClick={save}>Save</Button>
      </Page>
    </>
  );
}
