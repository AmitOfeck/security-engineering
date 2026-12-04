import { request } from "./client";
import type { MessageResponse, NewUser, User } from "./types";

export function getUsers(): Promise<User[]> {
  return request<User[]>("/users");
}

export function createUser(user: NewUser): Promise<User> {
  return request<User>("/users", { method: "POST", body: user });
}

export function deleteUser(id: string): Promise<MessageResponse> {
  return request<MessageResponse>(`/users/${encodeURIComponent(id)}`, { method: "DELETE" });
}
