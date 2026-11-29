import { Suspense, lazy, useEffect } from "react";
import { hideSplash } from "./splash";
import { Navigate, Route, Routes, useLocation } from "react-router-dom";
import { BriefcaseBusiness, CalendarCheck, ClipboardList, FileSignature, History, Home, Menu, User } from "lucide-react";
import { useAuth } from "../shared/lib/auth";
import { useLiveJobs } from "../shared/lib/data";
import { AppShell, type NavItem } from "../shared/ui/AppShell";
import { Spinner } from "../shared/ui/ui";
import Login, { NoAccess } from "../features/auth/Login";
import JobDetail from "../features/jobs/JobDetail";
import OfficeHome from "../features/office/OfficeHome";
import JobsPage from "../features/office/JobsPage";
import NewComplaint from "../features/office/NewComplaint";
import PmPlanner from "../features/office/PmPlanner";
import AmcPage, { AmcForm } from "../features/amc/AmcPage";
import MorePage from "../features/settings/MorePage";
import { BranchForm, BranchesPage, BranchImport } from "../features/masters/Branches";
import UsersPage from "../features/users/UsersPage";
import ReportOptionsPage from "../features/settings/ReportOptions";
import CompanySettings from "../features/settings/CompanySettings";
import ProfilePage from "../features/settings/ProfilePage";
import PrivacyPage from "../features/settings/PrivacyPage";
import TechToday, { TechHistory } from "../features/tech/TechToday";
// PDF-heavy screens load only when opened
const ReportFlow = lazy(() => import("../features/reports/ReportFlow"));
const QuarterlyPacks = lazy(() => import("../features/quarterly/QuarterlyPacks"));

const OFFICE_NAV: NavItem[] = [
  { to: "/o", label: "Home", icon: Home, end: true },
  { to: "/o/jobs", label: "Jobs", icon: ClipboardList },
  { to: "/o/pm", label: "PM Plan", icon: CalendarCheck },
  { to: "/o/amc", label: "AMC", icon: FileSignature },
  { to: "/o/more", label: "More", icon: Menu },
];

const TECH_NAV: NavItem[] = [
  { to: "/t", label: "Today", icon: BriefcaseBusiness, end: true },
  { to: "/t/history", label: "History", icon: History },
  { to: "/t/profile", label: "Profile", icon: User },
];

export default function App() {
  const { session, profile, loading } = useAuth();
  const { pathname } = useLocation();
  useLiveJobs(!!profile);
  useEffect(() => {
    if (!loading) hideSplash();
  }, [loading]);

  if (loading) return null; // the splash screen is showing
  if (!session) return pathname === "/privacy" ? <PrivacyPage back="/" /> : <Login />;
  if (!profile || !profile.is_active) return <NoAccess />;

  if (profile.role === "technician") {
    return (
      <AppShell nav={TECH_NAV}>
        <Suspense fallback={<Spinner />}>
        <Routes>
          <Route path="/t" element={<TechToday />} />
          <Route path="/t/history" element={<TechHistory />} />
          <Route path="/t/profile" element={<ProfilePage />} />
          <Route path="/t/privacy" element={<PrivacyPage />} />
          <Route path="/t/jobs/:id" element={<JobDetail />} />
          <Route path="/t/jobs/:id/report" element={<ReportFlow />} />
          <Route path="*" element={<Navigate to="/t" replace />} />
        </Routes>
        </Suspense>
      </AppShell>
    );
  }

  const admin = profile.role === "admin";
  return (
    <AppShell nav={OFFICE_NAV}>
      <Suspense fallback={<Spinner />}>
      <Routes>
        <Route path="/o" element={<OfficeHome />} />
        <Route path="/o/jobs" element={<JobsPage />} />
        <Route path="/o/jobs/new" element={<NewComplaint />} />
        <Route path="/o/jobs/:id" element={<JobDetail />} />
        <Route path="/o/jobs/:id/report" element={<ReportFlow />} />
        <Route path="/o/pm" element={<PmPlanner />} />
        <Route path="/o/amc" element={<AmcPage />} />
        {admin && <Route path="/o/amc/new" element={<AmcForm />} />}
        {admin && <Route path="/o/amc/:id" element={<AmcForm />} />}
        <Route path="/o/more" element={<MorePage />} />
        <Route path="/o/more/branches" element={<BranchesPage />} />
        <Route path="/o/more/branches/:id" element={<BranchForm />} />
        {admin && <Route path="/o/more/branches/import" element={<BranchImport />} />}
        <Route path="/o/more/banks" element={<Navigate to="/o/more/branches" replace />} />
        <Route path="/o/more/quarterly" element={<QuarterlyPacks />} />
        <Route path="/o/more/profile" element={<ProfilePage />} />
        <Route path="/o/more/privacy" element={<PrivacyPage />} />
        {admin && <Route path="/o/more/users" element={<UsersPage />} />}
        {admin && <Route path="/o/more/options" element={<ReportOptionsPage />} />}
        {admin && <Route path="/o/more/company" element={<CompanySettings />} />}
        <Route path="*" element={<Navigate to="/o" replace />} />
      </Routes>
      </Suspense>
    </AppShell>
  );
}
