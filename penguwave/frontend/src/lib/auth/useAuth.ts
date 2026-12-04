import { useContext } from "react";
import { AuthContext, type AuthState } from "./authContext";

export const useAuth = (): AuthState => {
  return useContext(AuthContext);
};
