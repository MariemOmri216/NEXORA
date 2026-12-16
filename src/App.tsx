import { BrowserRouter, Link, Navigate, Outlet, Route, Routes, useLocation } from 'react-router-dom';
import type { ReactNode } from 'react';
import { LockKeyhole } from 'lucide-react';
import { AuthProvider, useAuth } from './lib/auth';
import { SiteLayout } from './components/layout/SiteLayout';
import { HomePage } from './pages/HomePage';
import { EventsPage } from './pages/EventsPage';
import { EventDetailPage } from './pages/EventDetailPage';
import { StadiumPage } from './pages/StadiumPage';
import { CheckoutPage } from './pages/CheckoutPage';
import { AccountPage } from './pages/AccountPage';
import { ForgotPasswordPage, LoginPage, RegisterPage, ResetPasswordPage } from './pages/AuthPages';
import { NotFoundPage } from './pages/NotFoundPage';
import { AdminPage } from './pages/admin/AdminPage';
import { PageLoader } from './components/ui/Feedback';

function ProtectedRoute({ children, admin = false }: { children: ReactNode; admin?: boolean }) {
  const { user, loading } = useAuth();
  const location = useLocation();
  if (loading) {
    return <div className="min-h-screen bg-void"><PageLoader label="Checking your session" /></div>;
  }
  if (!user) {
    const next = encodeURIComponent(location.pathname + location.search);
    return <Navigate to={`/login?next=${next}`} replace />;
  }
  if (admin && user.role !== 'admin') {
    return (
      <div className="flex min-h-screen items-center justify-center bg-void px-6">
        <div className="card max-w-md p-8 text-center">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl border border-white/10 bg-white/[0.03] text-lime"><LockKeyhole size={24} /></div>
          <span className="eyebrow mt-5 justify-center">Access restricted</span>
          <h1 className="mt-3 font-display text-3xl font-bold text-mist">This area is for administrators.</h1>
          <p className="mt-3 text-sm leading-relaxed text-ash">Your account does not have admin permissions. If you believe this is a mistake, contact a NEXORA administrator.</p>
          <div className="mt-6 flex flex-wrap justify-center gap-3">
            <Link to="/account" className="btn btn-primary btn-sm">Go to my account</Link>
            <Link to="/" className="btn btn-secondary btn-sm">Back home</Link>
          </div>
        </div>
      </div>
    );
  }
  return <>{children}</>;
}

function AuthOnlyRoutes() {
  return <Outlet />;
}

export default function App() {
  return (
    <BrowserRouter>
      <AuthProvider>
        <Routes>
          {/* Standalone auth screens */}
          <Route element={<AuthOnlyRoutes />}>
            <Route path="/login" element={<LoginPage />} />
            <Route path="/register" element={<RegisterPage />} />
            <Route path="/forgot-password" element={<ForgotPasswordPage />} />
            <Route path="/reset-password" element={<ResetPasswordPage />} />
          </Route>

          {/* Admin control room (own layout) */}
          <Route path="/admin" element={<ProtectedRoute admin><AdminPage /></ProtectedRoute>} />

          {/* Public + customer site layout */}
          <Route element={<SiteLayout />}>
            <Route path="/" element={<HomePage />} />
            <Route path="/events" element={<EventsPage />} />
            <Route path="/events/:slug" element={<EventDetailPage />} />
            <Route path="/stadium/:slug" element={<StadiumPage />} />
            <Route path="/account" element={<ProtectedRoute><AccountPage /></ProtectedRoute>} />
            <Route path="/checkout/:id" element={<ProtectedRoute><CheckoutPage /></ProtectedRoute>} />
            <Route path="/stadiums" element={<Navigate to="/#stadiums" replace />} />
            <Route path="*" element={<NotFoundPage />} />
          </Route>
        </Routes>
      </AuthProvider>
    </BrowserRouter>
  );
}
