import { Routes, Route, Navigate } from "react-router-dom";
import AppLayout from "./AppLayout";
import LoginPage from "../auth/LoginPage";
import RequireAuth from "../auth/components/RequireAuth";
import RequirePermission from "../auth/components/RequirePermission";
import EventDetailPage from "../features/events/EventDetailPage";
import EventsPage from "../features/events/EventsPage";
import UsersPage from "../features/users/UsersPage";
import NotFound from "./NotFound";
import { ErrorBoundary } from "../components/ui/ErrorBoundary";

/**
 * /login is the only public page; everything else waits for the session (K7).
 * A render error anywhere below shows a fixed message instead of a blank page (D-113).
 */
function App() {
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
}

export default App;
