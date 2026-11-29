import { useEffect, useMemo, useRef, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { Building2, FileText, ImagePlus, Phone, Trash2 } from "lucide-react";
import { qk, useCompany } from "../../shared/lib/data";
import { errorText, must, signedUrl, supabase } from "../../shared/lib/supabase";
import { Page, StickyActions, TopBar } from "../../shared/ui/AppShell";
import { LogoMark } from "../../shared/ui/LogoMark";
import { FormSection, scrollToFirstError } from "../../shared/ui/settings";
import { toast } from "../../shared/ui/toast";
import { Button, ErrorBox, Field, Input, Spinner, Textarea } from "../../shared/ui/ui";

type Form = {
  name: string;
  short_name: string;
  address: string;
  phone: string;
  email: string;
  gstin: string;
  report_footer: string;
};
const EMPTY: Form = {
  name: "",
  short_name: "",
  address: "",
  phone: "",
  email: "",
  gstin: "",
  report_footer: "",
};
const GSTIN = /^\d{2}[A-Z]{5}\d{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/;
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const MAX_LOGO = 2 * 1024 * 1024;

export default function CompanySettings() {
  const qc = useQueryClient();
  const { data: company, isLoading } = useCompany();
  const [saved, setSaved] = useState<Form>(EMPTY);
  const [f, setF] = useState<Form>(EMPTY);
  const [logoUrl, setLogoUrl] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [logoBusy, setLogoBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [tried, setTried] = useState(false);
  const fileInput = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!company) return;
    const v: Form = {
      name: company.name,
      short_name: company.short_name ?? "",
      address: company.address ?? "",
      phone: company.phone ?? "",
      email: company.email ?? "",
      gstin: company.gstin ?? "",
      report_footer: company.report_footer ?? "",
    };
    setSaved(v);
    setF(v);
    if (company.logo_path)
      signedUrl("company-assets", company.logo_path)
        .then(setLogoUrl)
        .catch(() => setLogoUrl(null));
    else setLogoUrl(null);
  }, [company]);

  const dirty = useMemo(() => (Object.keys(f) as (keyof Form)[]).some((k) => f[k].trim() !== saved[k].trim()), [f, saved]);
  // checked on the phone first; the database also only accepts what it stores
  const problems = {
    name: !f.name.trim() ? "Company name is required." : null,
    email: f.email.trim() && !EMAIL.test(f.email.trim()) ? "This doesn't look like an email address." : null,
    gstin: f.gstin.trim() && !GSTIN.test(f.gstin.trim()) ? "This GSTIN doesn't look right. Example: 24ABCDE1234F1Z5" : null,
  };
  // don't scold while typing: show after Save, or once a GSTIN is full length
  const show = (k: keyof typeof problems) => (tried || (k === "gstin" && f.gstin.length >= 15)) && problems[k];

  // warn before leaving with unsaved changes (tab close / reload)
  useEffect(() => {
    if (!dirty) return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);

  if (isLoading || !company) return <Spinner />;
  const set = (k: keyof Form) => (e: { target: { value: string } }) =>
    setF({
      ...f,
      [k]: k === "gstin" ? e.target.value.toUpperCase().replace(/\s/g, "") : e.target.value,
    });

  async function save() {
    setTried(true);
    if (Object.values(problems).some(Boolean)) return scrollToFirstError();
    setBusy(true);
    setErr(null);
    try {
      const nz = (s: string) => s.trim() || null;
      await must(
        supabase
          .from("companies")
          .update({
            name: f.name.trim(),
            short_name: nz(f.short_name),
            address: nz(f.address),
            phone: nz(f.phone),
            email: nz(f.email),
            gstin: nz(f.gstin),
            report_footer: nz(f.report_footer),
          })
          .eq("id", company!.id),
      );
      await qc.invalidateQueries({ queryKey: qk.company });
      setTried(false);
      toast("Saved. New reports will use these details.");
    } catch (e) {
      setErr(errorText(e));
    } finally {
      setBusy(false);
    }
  }

  async function uploadLogo(file: File) {
    if (!["image/png", "image/jpeg"].includes(file.type)) return setErr("Choose a PNG or JPG image.");
    if (file.size > MAX_LOGO) return setErr("The logo must be smaller than 2 MB.");
    setLogoBusy(true);
    setErr(null);
    try {
      const ext = file.type === "image/png" ? "png" : "jpg";
      const path = `${company!.id}/logo-${Date.now()}.${ext}`;
      const up = await supabase.storage.from("company-assets").upload(path, file, { contentType: file.type });
      if (up.error) throw up.error;
      await must(supabase.from("companies").update({ logo_path: path }).eq("id", company!.id));
      await qc.invalidateQueries({ queryKey: qk.company });
      toast("Logo updated");
    } catch (er) {
      setErr(errorText(er));
    } finally {
      setLogoBusy(false);
    }
  }

  async function removeLogo() {
    if (!confirm("Remove the uploaded logo? Reports will show the Maruti mark instead.")) return;
    setLogoBusy(true);
    setErr(null);
    try {
      await must(supabase.from("companies").update({ logo_path: null }).eq("id", company!.id));
      await qc.invalidateQueries({ queryKey: qk.company });
      toast("Logo removed");
    } catch (er) {
      setErr(errorText(er));
    } finally {
      setLogoBusy(false);
    }
  }

  const contact = [f.phone.trim(), f.email.trim()].filter(Boolean).join(" · ");

  return (
    <>
      <TopBar back="/o/more" title="Company details" subtitle="Printed on every service report" />
      <Page className="space-y-4">
        {/* live preview of the report's top */}
        <section aria-label="Report header preview">
          <h2 className="mb-2 px-1 text-[13px] font-semibold uppercase tracking-wide text-ink-muted">On the report</h2>
          <div className="overflow-hidden rounded-lg border border-ink-line bg-white text-slate-900 shadow-card">
            <div className="flex items-center gap-3 border-b-2 border-[#1E3A8A] p-3">
              <div className="flex h-12 w-12 shrink-0 items-center justify-center overflow-hidden rounded">
                {logoUrl ? <img src={logoUrl} alt="" className="h-full w-full object-contain" /> : <LogoMark className="h-8 w-auto text-[#1E3A8A]" />}
              </div>
              <div className="min-w-0 text-[11px] leading-snug">
                <div className="truncate text-sm font-bold text-[#1E3A8A]">{f.name.trim() || "Company name"}</div>
                {f.address.trim() && <div className="line-clamp-2 text-slate-600">{f.address.trim()}</div>}
                {contact && <div className="truncate text-slate-600">{contact}</div>}
                {f.gstin.trim() && <div className="text-slate-600">GSTIN {f.gstin.trim()}</div>}
              </div>
            </div>
            <div className="px-3 py-2 text-[10px] font-semibold uppercase tracking-wider text-slate-500">Service report …</div>
          </div>
        </section>

        <FormSection icon={ImagePlus} title="Logo" desc="PNG or JPG under 2 MB. Square works best.">
          <div className="flex items-center gap-4">
            <div className="flex h-20 w-20 shrink-0 items-center justify-center overflow-hidden rounded-lg border border-ink-line bg-white">
              {logoUrl ? (
                <img src={logoUrl} alt="Company logo" className="h-full w-full object-contain" />
              ) : (
                <LogoMark className="h-10 w-auto text-[#1E3A8A]" />
              )}
            </div>
            <div className="flex flex-1 flex-col gap-2">
              <Button small variant="secondary" loading={logoBusy} onClick={() => fileInput.current?.click()}>
                <ImagePlus className="h-4 w-4" aria-hidden /> {logoUrl ? "Change logo" : "Upload logo"}
              </Button>
              {logoUrl ? (
                <Button small variant="ghost" disabled={logoBusy} onClick={removeLogo} className="text-danger">
                  <Trash2 className="h-4 w-4" aria-hidden /> Remove
                </Button>
              ) : (
                <p className="text-xs text-ink-muted">Until you upload one, reports show the Maruti mark.</p>
              )}
            </div>
          </div>
          <input
            ref={fileInput}
            type="file"
            accept="image/png,image/jpeg"
            className="hidden"
            onChange={(e) => {
              const file = e.target.files?.[0];
              e.target.value = "";
              if (file) void uploadLogo(file);
            }}
          />
        </FormSection>

        <FormSection icon={Building2} title="Company" desc="Name and address at the top of each report">
          <Field label="Company name" required error={show("name")}>
            <Input value={f.name} onChange={set("name")} aria-invalid={!!show("name")} />
          </Field>
          <Field label="Short name" hint="Used where space is tight, e.g. “Maruti”">
            <Input value={f.short_name} onChange={set("short_name")} />
          </Field>
          <Field label="Address">
            <Textarea rows={2} value={f.address} onChange={set("address")} />
          </Field>
        </FormSection>

        <FormSection icon={Phone} title="Contact & tax" desc="Shown under the address">
          <Field label="Phone / helpline">
            <Input type="tel" inputMode="tel" value={f.phone} onChange={set("phone")} placeholder="e.g. 98250 12345" />
          </Field>
          <Field label="Email" error={show("email")}>
            <Input type="email" inputMode="email" autoCapitalize="none" value={f.email} onChange={set("email")} aria-invalid={!!show("email")} />
          </Field>
          <Field label="GSTIN" hint="15 characters" error={show("gstin")}>
            <Input
              value={f.gstin}
              maxLength={15}
              autoCapitalize="characters"
              onChange={set("gstin")}
              aria-invalid={!!show("gstin")}
              className="font-mono tracking-wide"
            />
          </Field>
        </FormSection>

        <FormSection icon={FileText} title="Report footer" desc="Small print at the bottom of each report page">
          <Textarea rows={4} value={f.report_footer} onChange={set("report_footer")} aria-label="Report footer" />
        </FormSection>

        <StickyActions>
          {err && <ErrorBox message={err} />}
          <Button full loading={busy} disabled={!dirty} onClick={save}>
            {dirty ? "Save changes" : "All changes saved"}
          </Button>
        </StickyActions>
      </Page>
    </>
  );
}
