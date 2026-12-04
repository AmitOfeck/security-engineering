import { Routes, Route, Navigate } from "react-router-dom";
import AppLayout from "./AppLayout";
import LoginPage from "../auth/LoginPage";
import RequireAuth from "../auth/RequireAuth";
import RequirePermission from "../auth/RequirePermission";
import EventDetailPage from "../features/events/EventDetailPage";
import EventsPage from "../features/events/EventsPage";
import UsersPage from "../features/users/UsersPage";
import NotFound from "./NotFound";

/** /login is the only public page; everything else waits for the session (K7). */
function App() {
  return (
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
  );
}

export default App;
