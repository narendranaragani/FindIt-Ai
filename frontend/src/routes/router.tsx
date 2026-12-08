import { lazy, Suspense } from 'react';
import { createBrowserRouter, Navigate } from 'react-router-dom';
import { AppShell } from '../components/layout/AppShell';
import { FullPageLoader } from '../components/common/States';
import { PublicOnly, RequireAdmin, RequireAuth } from './guards';

const Landing = lazy(() => import('../pages/public/Landing'));
const Login = lazy(() => import('../pages/public/Login'));
const Register = lazy(() => import('../pages/public/Register'));
const ForgotPassword = lazy(() => import('../pages/public/ForgotPassword'));
const NotFound = lazy(() => import('../pages/public/NotFound'));

const Dashboard = lazy(() => import('../pages/app/Dashboard'));
const ReportLost = lazy(() => import('../pages/app/ReportLost'));
const ReportFound = lazy(() => import('../pages/app/ReportFound'));
const MyReports = lazy(() => import('../pages/app/MyReports'));
const ReportDetail = lazy(() => import('../pages/app/ReportDetail'));
const Matches = lazy(() => import('../pages/app/Matches'));
const MatchDetail = lazy(() => import('../pages/app/MatchDetail'));
const Recoveries = lazy(() => import('../pages/app/Recoveries'));
const RecoveryDetail = lazy(() => import('../pages/app/RecoveryDetail'));
const Notifications = lazy(() => import('../pages/app/Notifications'));
const Settings = lazy(() => import('../pages/app/Settings'));

const AdminOverview = lazy(() => import('../pages/admin/AdminOverview'));
const AdminUsers = lazy(() => import('../pages/admin/AdminUsers'));
const AdminReports = lazy(() => import('../pages/admin/AdminReports'));
const AdminMatches = lazy(() => import('../pages/admin/AdminMatches'));
const AdminRecoveries = lazy(() => import('../pages/admin/AdminRecoveries'));
const AdminAgents = lazy(() => import('../pages/admin/AdminAgents'));

const wrap = (node: React.ReactNode) => <Suspense fallback={<FullPageLoader label="Loading…" />}>{node}</Suspense>;

export const router = createBrowserRouter([
  { path: '/', element: wrap(<Landing />) },
  {
    element: <PublicOnly />,
    children: [
      { path: '/login', element: wrap(<Login />) },
      { path: '/register', element: wrap(<Register />) },
      { path: '/forgot-password', element: wrap(<ForgotPassword />) },
    ],
  },
  {
    element: <RequireAuth />,
    children: [
      {
        element: <AppShell />,
        children: [
          { path: '/app', element: wrap(<Dashboard />) },
          { path: '/app/report-lost', element: wrap(<ReportLost />) },
          { path: '/app/report-found', element: wrap(<ReportFound />) },
          { path: '/app/reports', element: wrap(<MyReports />) },
          { path: '/app/reports/:kind/:id', element: wrap(<ReportDetail />) },
          { path: '/app/matches', element: wrap(<Matches />) },
          { path: '/app/matches/:matchId', element: wrap(<MatchDetail />) },
          { path: '/app/recoveries', element: wrap(<Recoveries />) },
          { path: '/app/recoveries/:recoveryId', element: wrap(<RecoveryDetail />) },
          { path: '/app/notifications', element: wrap(<Notifications />) },
          { path: '/app/settings', element: wrap(<Settings />) },
          {
            element: <RequireAdmin />,
            children: [
              { path: '/admin', element: wrap(<AdminOverview />) },
              { path: '/admin/users', element: wrap(<AdminUsers />) },
              { path: '/admin/reports', element: wrap(<AdminReports />) },
              { path: '/admin/matches', element: wrap(<AdminMatches />) },
              { path: '/admin/recoveries', element: wrap(<AdminRecoveries />) },
              { path: '/admin/agents', element: wrap(<AdminAgents />) },
            ],
          },
        ],
      },
    ],
  },
  { path: '/dashboard', element: <Navigate to="/app" replace /> },
  { path: '*', element: wrap(<NotFound />) },
]);
