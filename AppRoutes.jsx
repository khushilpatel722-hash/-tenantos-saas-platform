/**
 * routes/AppRoutes.jsx - every page of the app
 *
 *  PUBLIC
 *   /                  Landing page
 *   /login             Login (tenant-aware)
 *   /register          Organization registration
 *   /forgot-password   Forgot password (UI only in Week 1)
 *   /unauthorized      Tenant mismatch / access denied
 *  TENANT APP (protected)
 *   /app               Dashboard
 *   /app/projects      Projects (tenant-scoped data, Week 2)
 *   /app/team          Team members + invitations (Week 3, users:view)
 *   /app/roles         Roles and feature flags (Week 3, roles:view)
 *   /accept-invite     Accept an invitation and set a password (Week 3)
 *   /app/profile       Profile
 *   /app/settings      Organization settings
 *  *                   404
 */
import { Route, Routes } from 'react-router-dom';
import PublicLayout from '../layouts/PublicLayout';
import AuthLayout from '../layouts/AuthLayout';
import DashboardLayout from '../layouts/DashboardLayout';
import ProtectedRoute from './ProtectedRoute';

import LandingPage from '../pages/public/LandingPage';
import LoginPage from '../pages/public/LoginPage';
import RegisterPage from '../pages/public/RegisterPage';
import ForgotPasswordPage from '../pages/public/ForgotPasswordPage';
import UnauthorizedPage from '../pages/public/UnauthorizedPage';
import NotFoundPage from '../pages/public/NotFoundPage';
import DashboardPage from '../pages/app/DashboardPage';
import ProfilePage from '../pages/app/ProfilePage';
import SettingsPage from '../pages/app/SettingsPage';
import ProjectsPage from '../pages/app/ProjectsPage';
import TeamPage from '../pages/app/TeamPage';
import RolesPage from '../pages/app/RolesPage';
import AcceptInvitePage from '../pages/public/AcceptInvitePage';
import RequireAccess from './RequireAccess';

export default function AppRoutes() {
  return (
    <Routes>
      <Route element={<PublicLayout />}>
        <Route path="/" element={<LandingPage />} />
        <Route path="/unauthorized" element={<UnauthorizedPage />} />
        <Route path="*" element={<NotFoundPage />} />
      </Route>

      <Route element={<AuthLayout />}>
        <Route path="/login" element={<LoginPage />} />
        <Route path="/register" element={<RegisterPage />} />
        <Route path="/forgot-password" element={<ForgotPasswordPage />} />
        <Route path="/accept-invite" element={<AcceptInvitePage />} />
      </Route>

      <Route path="/app" element={<ProtectedRoute />}>
        <Route element={<DashboardLayout />}>
          <Route index element={<DashboardPage />} />
          <Route element={<RequireAccess permission="projects:view" feature="projects" />}>
            <Route path="projects" element={<ProjectsPage />} />
          </Route>
          <Route element={<RequireAccess permission="users:view" />}>
            <Route path="team" element={<TeamPage />} />
          </Route>
          <Route element={<RequireAccess anyPermission={['roles:view', 'roles:manage', 'features:manage']} />}>
            <Route path="roles" element={<RolesPage />} />
          </Route>
          <Route path="profile" element={<ProfilePage />} />
          <Route path="settings" element={<SettingsPage />} />
        </Route>
      </Route>
    </Routes>
  );
}
