import { Outlet } from "react-router-dom";
import Navbar from "./Navbar";
import styles from "./AppLayout.module.css";

/** The frame around every signed-in page. */
const AppLayout = () => {
  return (
    <>
      <Navbar />
      <main className={styles.container}>
        <Outlet />
      </main>
    </>
  );
};

export default AppLayout;
