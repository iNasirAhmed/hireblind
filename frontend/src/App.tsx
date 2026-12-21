import { Suspense, lazy, type ReactNode } from 'react';
import { BrowserRouter, Navigate, Route, Routes, useParams } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { useAuthStore } from '@/store/authStore';
import { hasAdminPrivileges } from '@/lib/roles';
import { getErrorStatus } from '@/lib/errors';
import { ErrorBoundary } from '@/components/ErrorBoundary';
import { Toaster } from '@/components/ui/toast';
import AppLayout from '@/components/layout/AppLayout';

// Public pages load immediately; the signed-in app is split into per-page chunks.
import LandingPage from '@/pages/LandingPage';
import Login from '@/pages/Login';
const Register = lazy(() => import('@/pages/Register'));
const AcceptInvite = lazy(() => import('@/pages/AcceptInvite'));
const AuthCallback = lazy(() => import('@/pages/AuthCallback'));
const ForgotPassword = lazy(() => import('@/pages/ForgotPassword'));
const ResetPassword = lazy(() => import('@/pages/ResetPassword'));
const Careers = lazy(() => import('@/pages/Careers'));
const Reports = lazy(() => import('@/pages/Reports'));
const PublicApplication = lazy(() => import('@/pages/PublicApplication'));
const NotFound = lazy(() => import('@/pages/NotFound'));
const Dashboard = lazy(() => import('@/pages/Dashboard'));
const Campaigns = lazy(() => import('@/pages/Campaigns'));
const CreateCampaign = lazy(() => import('@/pages/CreateCampaign'));
const CampaignDetail = lazy(() => import('@/pages/CampaignDetail'));
const CompareCandidates = lazy(() => import('@/pages/CompareCandidates'));
const Candidates = lazy(() => import('@/pages/Candidates'));
const CandidateDetail = lazy(() => import('@/pages/CandidateDetail'));
const TeamSettings = lazy(() => import('@/pages/TeamSettings'));
const AuditLog = lazy(() => import('@/pages/AuditLog'));
const Settings = lazy(() => import('@/pages/Settings'));
const ProfileSettings = lazy(() => import('@/pages/settings/ProfileSettings'));
const CompanySettings = lazy(() => import('@/pages/settings/CompanySettings'));

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      refetchOnWindowFocus: false,
      staleTime: 15_000,
      // Retry transient failures once; never retry "not found" or "not allowed".
      retry: (failureCount, error) => {
        const status = getErrorStatus(error);
        return failureCount < 1 && (status === undefined || status >= 500);
      },
    },
  },
});

/** Pages for owners and admins. The API enforces the same rule; this only avoids a dead end. */
function AdminOnly({ children }: { children: ReactNode }) {
  const role = useAuthStore((state) => state.user?.role);
  return hasAdminPrivileges(role) ? <>{children}</> : <Navigate to="/dashboard" replace />;
}

function LegacyCampaignRedirect() {
  const { id } = useParams();
  return <Navigate to={id ? `/jobs/${id}` : '/jobs'} replace />;
}

function PageFallback() {
  return <div className="p-8 text-sm text-muted-foreground" role="status">Loading…</div>;
}

export default function App() {
  return (
    <ErrorBoundary>
      <QueryClientProvider client={queryClient}>
        <BrowserRouter>
          <Suspense fallback={<PageFallback />}>
            <Routes>
              <Route path="/" element={<LandingPage />} />
              <Route path="/login" element={<Login />} />
              <Route path="/register" element={<Register />} />
              <Route path="/auth/callback" element={<AuthCallback />} />
              <Route path="/accept-invite" element={<AcceptInvite />} />
              <Route path="/forgot-password" element={<ForgotPassword />} />
              <Route path="/reset-password" element={<ResetPassword />} />
              <Route path="/apply/:slug" element={<PublicApplication />} />
              <Route path="/careers/:company" element={<Careers />} />
              <Route path="/campaigns" element={<LegacyCampaignRedirect />} />
              <Route path="/campaigns/:id" element={<LegacyCampaignRedirect />} />

              <Route element={<AppLayout />}>
                <Route path="/dashboard" element={<Dashboard />} />
                <Route path="/jobs" element={<Campaigns />} />
                <Route path="/jobs/new" element={<AdminOnly><CreateCampaign /></AdminOnly>} />
                <Route path="/jobs/:id" element={<CampaignDetail />} />
                <Route path="/jobs/:id/edit" element={<AdminOnly><CreateCampaign /></AdminOnly>} />
                <Route path="/jobs/:id/compare" element={<CompareCandidates />} />
                <Route path="/candidates" element={<Candidates />} />
                <Route path="/candidates/:id" element={<CandidateDetail />} />
                <Route path="/team" element={<AdminOnly><TeamSettings /></AdminOnly>} />
                <Route path="/audit" element={<AdminOnly><AuditLog /></AdminOnly>} />
                <Route path="/reports" element={<AdminOnly><Reports /></AdminOnly>} />
                <Route path="/settings" element={<Settings />}>
                  <Route path="profile" element={<ProfileSettings />} />
                  <Route path="company" element={<AdminOnly><CompanySettings /></AdminOnly>} />
                </Route>
              </Route>

              <Route path="*" element={<NotFound />} />
            </Routes>
          </Suspense>
        </BrowserRouter>
        <Toaster />
      </QueryClientProvider>
    </ErrorBoundary>
  );
}
