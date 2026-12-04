import { setAccessToken } from "../auth/token";
import { request } from "./client";
import type { SessionResponse } from "./types";

/** Stores the token only after a successful login; a failure throws (K9, K11). */
export async function login(email: string, password: string): Promise<SessionResponse> {
  const data = await request<SessionResponse>("/auth/login", {
    method: "POST",
    body: { email, password },
  });
  setAccessToken(data.token);
  return data;
}
