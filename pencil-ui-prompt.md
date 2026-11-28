# Pencil UI Prompt – Maruti Service App

Copy everything below the line into Pencil.

---

Design the UI screens for **"Maruti Service"**, a field-service app for a company that maintains AC, UPS, Inverter and Battery equipment for bank branches and ATMs (SBI, Bank of Baroda) in Kutch, Gujarat. It is one web app (PWA) with three roles: **Client** (bank branch staff), **Admin** (service company office) and **Technician** (field staff).

## Style
- Simple, classic, professional, like a banking or enterprise app. Clean and trustworthy, not flashy.
- **Colors: blue, black and white only.**
  - Primary blue: `#1E3A8A` (buttons, active tabs, header, links)
  - Light blue tint: `#EFF4FF` (selected rows, info boxes, card highlights)
  - Black / near-black: `#0F172A` (headings, main text)
  - Grey text: `#475569` (secondary text), borders `#E2E8F0`
  - White: `#FFFFFF` (backgrounds, cards)
  - Status badges stay in the same family: **Raised** = black outline, **Assigned** = light blue fill, **On the way / In progress** = blue outline, **Resolved** = solid blue with white text. Use a small red dot only for "Overdue".
- Font: **Inter**. Headings semibold, body regular. Sizes: 24 / 18 / 16 / 14 / 12.
- 8px corner radius, 1px light borders, very soft shadows or none. No gradients, no illustrations, no emojis.
- Simple line icons (Lucide style).
- Generous white space, 16px side padding on mobile, 8px spacing grid.
- Large tap targets (min 44px) because field users are on phones.

## Frames
- **All three roles are a mobile app.** Every screen is a phone frame, 390 × 844. No desktop or website layouts, no sidebars, no wide tables.
- Each role has its own bottom navigation bar (4–5 tabs) and a simple top app bar with the screen title.
- Admin bottom navigation: Home, Complaints, PM Visits, AMC, More (Technicians, Branches, Profile).

## Screens

### Common
1. **Login** – app logo/name at the top, "Mobile number or Email" and "Password" fields, a blue "Login" button, and a small "Forgot password?" link.

### Client (mobile)
2. **Home** – header with branch name ("SBI – Anjar Branch", branch code). Large blue button "Raise Complaint". Three summary cards: Open complaints, PM visits (3 of 4 done), AMC (ends 31 Mar 2027 · 124 days left). A "Recent complaints" list below.
3. **Raise Complaint** – step 1: choose equipment as large tiles (AC, UPS, Inverter, Battery, Other). Step 2: problem description text box, "Add photo" box, contact mobile number, and a blue "Submit" button.
4. **Complaint Submitted** – checkmark icon, ticket number "MSS-SBI-26-00123", short message, "Track Complaint" button.
5. **Complaint Detail / Tracking** – ticket number and status badge, equipment and problem, assigned technician name with a call button, and a vertical timeline: Raised → Assigned → On the way → Reached → Resolved, with times. When resolved, show a "View Service Report" button.
6. **PM Visits** – list of this year's preventive maintenance visits with date and status (Done / Pending / Overdue).
7. **AMC** – contract card with start date, end date, days left, equipment covered, and a "Request Renewal" button.

### Admin (mobile app)
8. **Home / Dashboard** – greeting and date. A 2 × 2 grid of stat cards: New complaints, Open complaints, PM due this month, AMCs expiring in 30 days (with a small red dot for overdue items). Below: "New complaints" as a short list of cards with an "Assign" button on each, and a horizontally scrolling "Technicians today" row of small cards (name, current job, status).
9. **Complaints** – search bar at the top, filter chips (All, New, Assigned, In progress, Resolved) and a Bank filter. A vertical list of complaint cards: ticket number, bank + branch, equipment and problem, time raised, status badge and technician name. Tapping a card opens its detail.
10. **Complaint Detail (admin)** – same layout as the client tracking screen, plus an "Assign / Change technician" button and the technician's call button.
11. **Assign Technician (bottom sheet)** – slides up from the bottom: complaint summary at the top, a list of technicians showing name, area and number of jobs today, a radio select on each, and a full-width "Assign" button.
12. **PM Visits** – month selector at the top, then visits grouped by area (Bhuj, Gandhidham, Mundra, Mandvi, Anjar) in collapsible sections. Each visit is a card with a checkbox. A sticky bottom button "Assign selected (3)" opens the Assign Technician bottom sheet.
13. **AMC** – list of contract cards per branch with end date and days left. Cards expiring within 30 days have a light blue background and a "Follow up" button.
14. **Technicians** – list of technician cards: photo initial, name, area, today's job count, status (Free / On job), and a call button.

### Technician (mobile)
15. **My Jobs Today** – greeting and date at the top, tabs "Complaints" and "PM Visits", and job cards showing branch name, address, equipment, issue and status, each with a "Navigate" link.
16. **Job Detail** – branch details, contact person with a call button, the issue, and one large primary action button that changes by step: "Start – On the way" → "Check-in at site" (shows captured time and GPS location) → "Complete Job".
17. **Complete Job** – before and after photo upload boxes, remarks text box, a "Close Job" button, and a small "Pending uploads: 0" indicator at the top for offline sync.
18. **Service Report** – clean, printable report layout: company name, ticket number, bank and branch, equipment, technician name, check-in and check-out time, GPS location, photos and remarks.

## Notes
- Use realistic sample data: Kutch branch names (Bhuj, Anjar, Gandhidham, Mundra, Mandvi, Bhachau), Indian names and phone numbers in the format "98XXX XXXXX".
- Keep all three roles visually consistent so they feel like one product.
- Mobile screens use a bottom navigation bar. Client: Home, Complaints, PM Visits, AMC. Technician: Jobs, History, Profile.
