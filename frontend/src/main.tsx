import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { createBrowserRouter, Navigate, Outlet } from 'react-router';
import { RouterProvider } from 'react-router/dom';
import { AppShell } from '@/components/AppShell';
import { Loading, ToastProvider } from '@/components/shared';
import { AuthProvider, useAuth } from '@/lib/auth';
import type { Role } from '@/lib/types';
import { ComplaintCreatePage } from '@/pages/ComplaintCreatePage';
import { ComplaintDetailPage } from '@/pages/ComplaintDetailPage';
import { ComplaintsPage } from '@/pages/ComplaintsPage';
import { ContractsPage } from '@/pages/ContractsPage';
import { CustomerDetailPage } from '@/pages/CustomerDetailPage';
import { CustomersPage } from '@/pages/CustomersPage';
import { DashboardPage } from '@/pages/DashboardPage';
import { ForgotPasswordPage } from '@/pages/ForgotPasswordPage';
import { LoginPage } from '@/pages/LoginPage';
import { ResetPasswordPage } from '@/pages/ResetPasswordPage';
import { NotFoundPage } from '@/pages/NotFoundPage';
import { ProfilePage } from '@/pages/ProfilePage';
import { ReportsPage } from '@/pages/ReportsPage';
import { SystemsPage } from '@/pages/SystemsPage';
import { TechniciansPage } from '@/pages/TechniciansPage';
import '@fontsource-variable/inter';
import './index.css';

function RequireAuth() {
  const { user, loading } = useAuth();
  if (loading) return <Loading label="Checking your session…" />;
  if (!user) return <Navigate to="/login" replace />;
  return <AppShell />;
}

/** Hides staff-only pages from technicians (the API enforces the same rules). */
function RequireRole({ roles }: { roles: Role[] }) {
  const { user } = useAuth();
  if (!user || !roles.includes(user.role)) return <Navigate to={user?.role === 'TECHNICIAN' ? '/my-complaints' : '/'} replace />;
  return <Outlet />;
}

const STAFF: Role[] = ['ADMIN', 'COORDINATOR'];

const router = createBrowserRouter([
  { path: '/login', element: <LoginPage /> },
  { path: '/forgot-password', element: <ForgotPasswordPage /> },
  { path: '/reset-password', element: <ResetPasswordPage /> },
  {
    element: <RequireAuth />,
    children: [
      {
        element: <RequireRole roles={STAFF} />,
        children: [
          { index: true, element: <DashboardPage /> },
          { path: 'complaints', element: <ComplaintsPage scope="all" /> },
          { path: 'complaints/new', element: <ComplaintCreatePage /> },
          { path: 'customers', element: <CustomersPage /> },
          { path: 'customers/:id', element: <CustomerDetailPage /> },
          { path: 'systems', element: <SystemsPage /> },
          { path: 'contracts', element: <ContractsPage /> },
          { path: 'technicians', element: <TechniciansPage /> },
          { path: 'reports', element: <ReportsPage /> },
        ],
      },
      { path: 'my-complaints', element: <ComplaintsPage scope="mine" /> },
      { path: 'complaints/:id', element: <ComplaintDetailPage /> },
      { path: 'profile', element: <ProfilePage /> },
      { path: '*', element: <NotFoundPage /> },
    ],
  },
]);

createRoot(document.getElementById('root') as HTMLElement).render(
  <StrictMode>
    <AuthProvider>
      <ToastProvider>
        <RouterProvider router={router} />
      </ToastProvider>
    </AuthProvider>
  </StrictMode>,
);
