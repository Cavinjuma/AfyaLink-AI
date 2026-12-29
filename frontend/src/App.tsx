import { Link, Route, Routes } from "react-router-dom";
import { AppLayout } from "./components/layout/AppLayout";
import { ProtectedRoute } from "./components/layout/ProtectedRoute";
import AdminDashboard from "./pages/admin/AdminDashboard";
import ForgotPassword from "./pages/auth/ForgotPassword";
import Login from "./pages/auth/Login";
import Register from "./pages/auth/Register";
import ResetPassword from "./pages/auth/ResetPassword";
import Landing from "./pages/Landing";
import Appointments from "./pages/patient/Appointments";
import Assessment from "./pages/patient/Assessment";
import AssessmentDetail from "./pages/patient/AssessmentDetail";
import AssessmentHistory from "./pages/patient/AssessmentHistory";
import Dashboard from "./pages/patient/Dashboard";
import Profile from "./pages/patient/Profile";
import ProviderDashboard from "./pages/providers/ProviderDashboard";
import ProviderDirectory from "./pages/providers/ProviderDirectory";
import ProviderProfile from "./pages/providers/ProviderProfile";

export default function App() {
  return (
    <Routes>
      <Route path="/" element={<Landing />} />
      <Route path="/login" element={<Login />} />
      <Route path="/register" element={<Register />} />
      <Route path="/forgot-password" element={<ForgotPassword />} />
      <Route path="/reset-password" element={<ResetPassword />} />
      <Route element={<ProtectedRoute />}>
        <Route element={<AppLayout />}>
          <Route path="/dashboard" element={<Dashboard />} />
          <Route path="/profile" element={<Profile />} />
          <Route path="/assessment" element={<Assessment />} />
          <Route path="/assessments" element={<AssessmentHistory />} />
          <Route path="/assessments/:id" element={<AssessmentDetail />} />
          <Route path="/providers" element={<ProviderDirectory />} />
          <Route path="/providers/:id" element={<ProviderProfile />} />
          <Route path="/appointments" element={<Appointments />} />
          <Route path="/provider" element={<ProviderDashboard />} />
          <Route path="/admin" element={<AdminDashboard />} />
        </Route>
      </Route>
      <Route
        path="*"
        element={
          <main className="p-8">
            Page not found. <Link className="underline" to="/">Go home</Link>
          </main>
        }
      />
    </Routes>
  );
}
