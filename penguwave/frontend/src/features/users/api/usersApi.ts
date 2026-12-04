import { request } from "../../../api/client";
import type { MessageResponse, NewUser, Role, User, UserStatus } from "../../../api/types";

export function getUsers(): Promise<User[]> {
  return request<User[]>("/users");
}

export function createUser(user: NewUser): Promise<User> {
  return request<User>("/users", { method: "POST", body: user });
}

export function deleteUser(id: string): Promise<MessageResponse> {
  return request<MessageResponse>(`/users/${encodeURIComponent(id)}`, { method: "DELETE" });
}

/** Role, status or both; the server needs at least one (D-101). */
export interface UserChanges {
  role?: Role;
  status?: UserStatus;
}

export function updateUser(id: string, changes: UserChanges): Promise<User> {
  return request<User>(`/users/${encodeURIComponent(id)}`, { method: "PATCH", body: changes });
}
