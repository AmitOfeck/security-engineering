import { useNavigate } from "react-router-dom";
import { signOut } from "./session";

/**
 * Logs out: the token and the cache go at once, then the server is told
 * (D-52, ASVS 14.3.1). Both updates land in the same render, so the
 * signed-out app is never drawn on the old page. `replace` keeps Back from
 * returning to it (AC-19).
 */
export const useLogout = (): () => void => {
  const navigate = useNavigate();
  return () => {
    void signOut();
    navigate("/login", { replace: true });
  };
};
