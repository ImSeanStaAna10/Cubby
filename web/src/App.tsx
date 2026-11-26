import { Navigate, Route, Routes } from "react-router-dom";

import { AuthCallback, AuthPage } from "./auth/AuthPage";
import {
  ForgotPasswordPage,
  ResetPasswordPage,
} from "./auth/PasswordRecoveryPages";
import { RequireAccount } from "./auth/RequireAccount";
import {
  authCallbackPath,
  forgotPasswordPath,
  resetPasswordPath,
} from "./auth/supabase";
import { AppShell } from "./components/AppShell";
import { DashboardPage } from "./pages/DashboardPage";
import { SettingsPage } from "./pages/SettingsPage";

export function App() {
  return (
    <Routes>
      <Route index element={<AuthPage mode="login" />} />
      <Route path="login" element={<AuthPage mode="login" />} />
      <Route path="signup" element={<AuthPage mode="signup" />} />
      <Route path={authCallbackPath} element={<AuthCallback />} />
      <Route path={forgotPasswordPath} element={<ForgotPasswordPage />} />
      <Route path={resetPasswordPath} element={<ResetPasswordPage />} />
      <Route element={<RequireAccount />}>
        <Route element={<AppShell />}>
          <Route path="dashboard" element={<DashboardPage />} />
          <Route path="settings" element={<SettingsPage />} />
        </Route>
      </Route>
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}
