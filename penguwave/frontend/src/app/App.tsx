import { useState } from "react";
import { Routes, Route, Navigate } from "react-router-dom";
import Navbar from "./Navbar";
import LoginModal from "../auth/LoginModal";
import EventsPage from "../features/events/EventsPage";
import UsersPage from "../features/users/UsersPage";
import NotFound from "./NotFound";

function App() {
  // Show login modal on first visit
  const [showLogin, setShowLogin] = useState(
    () => !sessionStorage.getItem("login-dismissed")
  );

  const handleCloseLogin = () => {
    sessionStorage.setItem("login-dismissed", "true");
    setShowLogin(false);
  };

  return (
    <>
      <Navbar onLoginClick={() => setShowLogin(true)} />
      <div className="container">
        <Routes>
          <Route path="/" element={<Navigate to="/events" replace />} />
          <Route path="/events" element={<EventsPage />} />
          <Route path="/users" element={<UsersPage />} />
          <Route path="*" element={<NotFound />} />
        </Routes>
      </div>
      {showLogin && <LoginModal onClose={handleCloseLogin} />}
    </>
  );
}

export default App;
