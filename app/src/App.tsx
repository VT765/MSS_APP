import { Navigate, Route, Routes } from "react-router-dom";
import { BriefcaseBusiness, CalendarCheck, ClipboardList, FileSignature, History, Home, Menu, User } from "lucide-react";
import { useAuth } from "./lib/auth";
import { AppShell, type NavItem } from "./components/AppShell";
import { Spinner } from "./components/ui";
import Login, { NoAccess } from "./pages/Login";
import JobDetail from "./pages/JobDetail";
import ServiceReport from "./pages/ServiceReport";
import ClientHome from "./pages/client/ClientHome";
import RaiseComplaint from "./pages/client/RaiseComplaint";
import { ClientAmc, ClientComplaints, ClientPmVisits } from "./pages/client/ClientLists";
import AdminHome from "./pages/admin/AdminHome";
import AdminComplaints from "./pages/admin/AdminComplaints";
import AdminPmVisits from "./pages/admin/AdminPmVisits";
import AdminAmc from "./pages/admin/AdminAmc";
import AdminMore from "./pages/admin/AdminMore";
import { TechHistory, TechJobs, TechProfile } from "./pages/tech/TechPages";

const CLIENT_NAV: NavItem[] = [
  { to: "/c", label: "Home", icon: Home, end: true },
  { to: "/c/complaints", label: "Complaints", icon: ClipboardList },
  { to: "/c/pm", label: "PM Visits", icon: CalendarCheck },
  { to: "/c/amc", label: "AMC", icon: FileSignature },
];

const ADMIN_NAV: NavItem[] = [
  { to: "/a", label: "Home", icon: Home, end: true },
  { to: "/a/complaints", label: "Complaints", icon: ClipboardList },
  { to: "/a/pm", label: "PM Visits", icon: CalendarCheck },
  { to: "/a/amc", label: "AMC", icon: FileSignature },
  { to: "/a/more", label: "More", icon: Menu },
];

const TECH_NAV: NavItem[] = [
  { to: "/t", label: "Jobs", icon: BriefcaseBusiness, end: true },
  { to: "/t/history", label: "History", icon: History },
  { to: "/t/profile", label: "Profile", icon: User },
];

export default function App() {
  const { session, profile, loading } = useAuth();

  if (loading) return <Spinner label="Starting…" />;
  if (!session) return <Login />;
  if (!profile || !profile.is_active) return <NoAccess />;

  if (profile.role === "client") {
    return (
      <AppShell nav={CLIENT_NAV}>
        <Routes>
          <Route path="/c" element={<ClientHome />} />
          <Route path="/c/raise" element={<RaiseComplaint />} />
          <Route path="/c/complaints" element={<ClientComplaints />} />
          <Route path="/c/pm" element={<ClientPmVisits />} />
          <Route path="/c/amc" element={<ClientAmc />} />
          <Route path="/c/jobs/:id" element={<JobDetail />} />
          <Route path="/c/jobs/:id/report" element={<ServiceReport />} />
          <Route path="*" element={<Navigate to="/c" replace />} />
        </Routes>
      </AppShell>
    );
  }

  if (profile.role === "admin") {
    return (
      <AppShell nav={ADMIN_NAV}>
        <Routes>
          <Route path="/a" element={<AdminHome />} />
          <Route path="/a/complaints" element={<AdminComplaints />} />
          <Route path="/a/pm" element={<AdminPmVisits />} />
          <Route path="/a/amc" element={<AdminAmc />} />
          <Route path="/a/more" element={<AdminMore />} />
          <Route path="/a/jobs/:id" element={<JobDetail />} />
          <Route path="/a/jobs/:id/report" element={<ServiceReport />} />
          <Route path="*" element={<Navigate to="/a" replace />} />
        </Routes>
      </AppShell>
    );
  }

  return (
    <AppShell nav={TECH_NAV}>
      <Routes>
        <Route path="/t" element={<TechJobs />} />
        <Route path="/t/history" element={<TechHistory />} />
        <Route path="/t/profile" element={<TechProfile />} />
        <Route path="/t/jobs/:id" element={<JobDetail />} />
        <Route path="/t/jobs/:id/report" element={<ServiceReport />} />
        <Route path="*" element={<Navigate to="/t" replace />} />
      </Routes>
    </AppShell>
  );
}
