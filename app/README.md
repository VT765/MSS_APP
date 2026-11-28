# Maruti Service – App (React PWA)

One installable web app for all three roles. The screens shown depend on who logs in:

| Role | Screens |
| --- | --- |
| Bank user (client) | Home, Raise complaint, Complaints, PM visits, AMC, Job tracking, Service report |
| Admin | Dashboard, Complaints (search + filters), PM visits (by month and area, bulk assign), AMC, More (users, add user) |
| Technician | My jobs, Job detail (Start → Check in with GPS → photos + remarks → Complete), History, Profile |

Stack: React 18 + Vite + TypeScript + Tailwind, Supabase JS, vite-plugin-pwa.

## Run

```bash
cd app
cp .env.example .env.local   # then fill in the Supabase URL and anon key
npm install
npm run dev                  # http://localhost:5173
```

To test on a phone on the same Wi-Fi: `npm run dev -- --host`, then open the shown network address.
(GPS and camera need HTTPS on phones, so full testing is easiest after deploying.)

## Deploy

```bash
npm run build                # output in dist/
```

Host `dist/` on Vercel or Netlify (set the same `VITE_` variables there), with all routes
falling back to `index.html`. Users open the link once and choose **Install** (Android) or
**Share → Add to Home Screen** (iPhone).

## Folder guide

```
src/
  lib/          supabase client, auth, types, formatting, GPS + photo upload
  components/   app shell + bottom nav, job card, timeline, photos, assign sheet, UI parts
  pages/        Login, JobDetail (all roles), ServiceReport
    client/     bank user screens
    admin/      admin screens
    tech/       technician screens
```

## Not in this first version

- Offline queue for technicians (actions need internet for now)
- Push notifications (live updates work while the app is open)
- Adding branches / AMC contracts from the app (use the Supabase dashboard or CSV import)
