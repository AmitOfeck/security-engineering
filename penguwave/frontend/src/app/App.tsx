import { Routes, Route, Navigate } from "react-router-dom";
import Navbar from "./Navbar";
import LoginPage from "../auth/LoginPage";
import EventsPage from "../features/events/EventsPage";
import UsersPage from "../features/users/UsersPage";
import NotFound from "./NotFound";

function App() {
  return (
    <>
      <Navbar />
      <div className="container">
        <Routes>
          <Route path="/" element={<Navigate to="/events" replace />} />
          <Route path="/login" element={<LoginPage />} />
          <Route path="/events" element={<EventsPage />} />
          <Route path="/users" element={<UsersPage />} />
          <Route path="*" element={<NotFound />} />
        </Routes>
      </div>
    </>
  );
}

export default App;
