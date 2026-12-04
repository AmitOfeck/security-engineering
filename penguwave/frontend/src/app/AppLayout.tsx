import { Outlet } from "react-router-dom";
import Navbar from "./Navbar";

/** The frame around every signed-in page. */
export default function AppLayout() {
  return (
    <>
      <Navbar />
      <main className="container">
        <Outlet />
      </main>
    </>
  );
}
