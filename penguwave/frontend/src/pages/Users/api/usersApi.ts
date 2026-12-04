import { request } from "@/lib/api/client";
import type { MessageResponse, NewUser, Role, User, UserStatus } from "@shared/types";

export const getUsers = (): Promise<User[]> => {
  return request<User[]>("/users");
};

export const createUser = (user: NewUser): Promise<User> => {
  return request<User>("/users", { method: "POST", body: user });
};

export const deleteUser = (id: string): Promise<MessageResponse> => {
  return request<MessageResponse>(`/users/${encodeURIComponent(id)}`, { method: "DELETE" });
};

/** Role, status or both; the server needs at least one (D-101). */
export interface UserChanges {
  role?: Role;
  status?: UserStatus;
}

export const updateUser = (id: string, changes: UserChanges): Promise<User> => {
  return request<User>(`/users/${encodeURIComponent(id)}`, { method: "PATCH", body: changes });
};
