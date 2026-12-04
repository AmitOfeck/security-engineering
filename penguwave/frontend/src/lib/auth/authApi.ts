import { setAccessToken } from "./token";
import { request } from "@/lib/api/client";
import type { Me, MessageResponse, SessionResponse } from "@shared/types";

/** Stores the token only after a successful login; a failure throws (K9, K11). */
export const login = async (email: string, password: string): Promise<SessionResponse> => {
  const data = await request<SessionResponse>("/auth/login", {
    method: "POST",
    body: { email, password },
  });
  setAccessToken(data.token);
  return data;
};

/** New access token from the refresh cookie (D-3). Callers go through auth/session.ts (D-106). */
export const refresh = (): Promise<SessionResponse> => {
  return request<SessionResponse>("/auth/refresh", { method: "POST" });
};

/** Ends the session identified by the refresh cookie; always 200 (D-3). */
export const logout = (): Promise<MessageResponse> => {
  return request<MessageResponse>("/auth/logout", { method: "POST" });
};

/** The current user and their permissions (D-104). */
export const getMe = (): Promise<Me> => {
  return request<Me>("/auth/me");
};
