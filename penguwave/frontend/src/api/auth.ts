import { setAccessToken } from "../auth/token";
import { request } from "./client";

/** Stores the token only after a successful login; a failure throws (K9, K11). */
export async function login(email: string, password: string) {
  const data = await request<{ token: string }>("/auth/login", {
    method: "POST",
    body: { email, password },
  });
  setAccessToken(data.token);
  return data;
}
