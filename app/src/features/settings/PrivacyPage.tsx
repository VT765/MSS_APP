import type { ReactNode } from "react";
import { Bell, Camera, Cookie, Database, Eye, MapPin, ShieldCheck, Smartphone, Trash2, type LucideIcon } from "lucide-react";
import { Page, TopBar } from "../../shared/ui/AppShell";
import { IconTile } from "../../shared/ui/settings";

const UPDATED = "29 Nov 2026";

/** Plain-language notice: what the app keeps, where, and who sees it */
export default function PrivacyPage({ back = true }: { back?: boolean | string }) {
  return (
    <>
      <TopBar back={back} title="Privacy & data" subtitle={`Last updated ${UPDATED}`} />
      <Page className="space-y-3">
        <section className="card bg-gradient-to-b from-brand-tint to-surface p-4">
          <h2 className="text-[15px] font-semibold text-ink">In short</h2>
          <ul className="mt-2 space-y-1.5 text-sm text-ink">
            <li>• No cookies, no ads, no tracking. Nothing is sold or shared for marketing.</li>
            <li>• Location is taken only at two moments: “Reached site” and signing a report. Never in the background.</li>
            <li>• Only Maruti Sales &amp; Service staff can see the data, each role only what it needs.</li>
          </ul>
        </section>

        <Item icon={Database} title="What the app keeps">
          <p>
            <b>Staff:</b> name, login ID, phone and work area. Passwords are stored only in a scrambled (hashed) form; nobody can read them.
          </p>
          <p>
            <b>Banks and branches:</b> branch name, code, address, map location, and the branch manager's name and phone.
          </p>
          <p>
            <b>Jobs:</b> complaints, who reported them, visits, notes and the history of each job.
          </p>
          <p>
            <b>Service reports:</b> the work done, the bank contact person's name, optional designation and signature, the time and place of signing, and the
            PDF.
          </p>
        </Item>

        <Item icon={MapPin} title="Location">
          <p>
            The phone's location is read once when a technician taps <b>Reached site</b> and once when the bank signs the report. It is saved with that job to
            show the visit really happened. The app never follows anyone's location in the background. The phone asks for permission the first time.
          </p>
        </Item>

        <Item icon={Camera} title="Photos and signatures">
          <p>
            Photos are taken only when a technician taps Add photo. Photos, signatures and PDFs are kept in private storage that only signed-in staff can open.
          </p>
        </Item>

        <Item icon={Cookie} title="Cookies and this phone's storage">
          <p>
            The app sets <b>no cookies</b>. It keeps a few things in the phone's own app storage so it works without signal: your login, a copy of your jobs,
            actions waiting to be sent, unfinished reports and your light/dark choice.
          </p>
          <p>Signing out removes the copy of jobs and unfinished reports from the phone. Actions not yet sent stay until they are sent, so no work is lost.</p>
        </Item>

        <Item icon={Bell} title="Notifications">
          <p>
            Only if you turn them on. Alerts carry the job number and branch name and are delivered through your phone's own service (Google on Android, Apple
            on iPhone). Turn them off any time in My profile; signing out stops them on that phone.
          </p>
        </Item>

        <Item icon={ShieldCheck} title="Where it is stored and who sees it">
          <p>
            Data is stored with Supabase (Singapore data centre) and the app is served by Vercel. All connections are encrypted. Searching a branch on Google
            Maps sends the typed search to Google; tapping Directions opens Google Maps.
          </p>
          <p>
            <b>Admin</b> sees everything. <b>Office</b> sees all jobs and branches. <b>Technicians</b> see only the jobs assigned to them. The bank receives the
            signed report PDF that is shared with it.
          </p>
        </Item>

        <Item icon={Trash2} title="Keeping, correcting and deleting">
          <p>
            Service records and signed reports are kept as business records of the work done. Signed reports are locked; a correction is saved as a new version.
            If your own details are wrong, or you want them removed, ask the office or admin. When someone leaves, their login is switched off; their past jobs
            stay on record.
          </p>
        </Item>

        <Item icon={Eye} title="Questions">
          <p>Ask the Maruti Sales &amp; Service office. They can show you what is stored about you.</p>
        </Item>

        <p className="flex items-center justify-center gap-1.5 pt-1 text-xs text-ink-muted">
          <Smartphone className="h-3.5 w-3.5" aria-hidden /> Maruti Sales &amp; Service app
        </p>
      </Page>
    </>
  );
}

function Item({ icon, title, children }: { icon: LucideIcon; title: string; children: ReactNode }) {
  return (
    <section className="card flex gap-3 p-4">
      <IconTile icon={icon} />
      <div className="min-w-0 flex-1">
        <h2 className="text-[15px] font-semibold text-ink">{title}</h2>
        <div className="mt-1 space-y-2 text-sm leading-relaxed text-ink-muted">{children}</div>
      </div>
    </section>
  );
}
