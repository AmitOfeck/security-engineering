import { Routes, Route, Navigate } from "react-router-dom";
import AppLayout from "@/app/layout/AppLayout";
import LoginPage from "@/pages/Login/LoginPage";
import { RequireAuth, RequirePermission } from "@/lib/auth";
import EventDetailPage from "@/pages/Events/EventDetailPage";
import EventsPage from "@/pages/Events/EventsPage";
import UsersPage from "@/pages/Users/UsersPage";
import NotFound from "@/app/layout/NotFound";
import { ErrorBoundary } from "@/shared/components/error-boundary";

/**
 * /login is the only public page; everything else waits for the session (K7).
 * A render error anywhere below shows a fixed message instead of a blank page (D-113).
 */
const App = () => {
  return (
    <ErrorBoundary>
      <Routes>
        <Route path="/login" element={<LoginPage />} />
        <Route element={<RequireAuth />}>
          <Route element={<AppLayout />}>
            <Route index element={<Navigate to="/events" replace />} />
            <Route path="/events" element={<EventsPage />} />
            <Route path="/events/:id" element={<EventDetailPage />} />
            <Route element={<RequirePermission permission="users:manage" />}>
              <Route path="/users" element={<UsersPage />} />
            </Route>
            <Route path="*" element={<NotFound />} />
          </Route>
        </Route>
      </Routes>
    </ErrorBoundary>
  );
};

export default App;
