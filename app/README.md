# Maruti Service – App (React PWA)

One installable app for every role. Login is a simple **ID + password**; the screens depend on the role.

| Role | Screens |
| --- | --- |
| Office / Admin | Home (counts, needs attention, today by technician) · Jobs (search, filters, Excel export) · New complaint · PM planner (pick visits by area → assign technician + day) · AMC (add, edit, renew) · More |
| Admin only (in More) | Users & roles · Report dropdowns · Company details + logo · Activity log · Branch import |
| Technician | Today · Job (Reached → On hold / Resolved → report) · Report form → BM signs on phone → PDF → Share on WhatsApp · History · Profile (sync status) |

Stack: React 18 + Vite + TypeScript + Tailwind, TanStack Query, Supabase JS, pdf-lib, vite-plugin-pwa.

## Works offline (technicians)

- Lists and job details are cached on the phone (IndexedDB) and open without signal.
- Every technician action (Reached, On hold, Resolved, photos, the signed report) is saved to an
  **outbox** on the phone first and sent when signal returns. Each action has its own ID, so retries
  never create duplicates.
- The report PDF is made on the phone, so it can be shared on WhatsApp even with no signal.

## Run

```bash
cd app
cp .env.example .env.local   # fill in the Supabase URL and publishable key
npm install
npm run dev                  # http://localhost:5173
```

GPS and camera need HTTPS on phones, so full phone testing is easiest after deploying.

## Deploy

```bash
npm run build                # output in dist/
```

Host `dist/` on Vercel, Netlify or Cloudflare Pages (set the same `VITE_` variables there), with all
routes falling back to `index.html`. Users open the link once and choose **Install** (Android) or
**Share → Add to Home Screen** (iPhone).

## Folder guide

```
src/
  app/          App (routes per role), providers (cache, auth, sync)
  shared/
    lib/        supabase client, auth, data hooks, types, formatting, device helpers
    offline/    outbox (offline queue)
    pdf/        service report PDF builder
    ui/         app shell, bottom sheets, form parts
  features/
    auth/ jobs/ office/ tech/ reports/ amc/ masters/ users/ settings/ quarterly/
```

## Later

- Push notifications when a job is assigned (live updates already work while the app is open)
- Bank stamp on reports, if the bank approves it in writing
- Billing / invoices, parts stock
