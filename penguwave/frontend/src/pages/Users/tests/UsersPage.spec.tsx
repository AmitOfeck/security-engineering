import { describe, expect, it, vi } from "vitest";
import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { installFetchMock, json } from "@/test/fetchMock";
import { renderWithProviders } from "@/test/renderApp";
import { queryClient } from "@/app/queryClient";
import { USERS } from "@/test/users";
import UsersPage from "../UsersPage";
import { AuthContext } from "@/lib/auth";


const renderUsers = () => {
  return renderWithProviders(<UsersPage />, { pathname: "/users" });
};

describe("UsersPage", () => {
  it("AC-38: shows the users from the API, with no password column", async () => {
    const api = installFetchMock().on("GET", "/api/users", json(200, USERS));
    renderUsers();

    expect(await screen.findByText("viewer@penguwave.io")).toBeInTheDocument();
    expect(api.requests.map((r) => r.url)).toEqual(["/api/users"]);
    expect(screen.getAllByRole("columnheader").map((h) => h.textContent)).toEqual(["Email", "Role", "Status", "Actions"]);
    expect(screen.getAllByRole("row")).toHaveLength(1 + USERS.length);
  });

  it("AC-38: no source file holds a hard-coded user or password (K1)", () => {
    const sources = import.meta.glob("/src/**/*.{ts,tsx}", { query: "?raw", import: "default", eager: true });
    const offenders = Object.entries(sources)
      .filter(([path]) => !/\.spec\.tsx?$/.test(path) && !path.startsWith("/src/test/") && path !== "/src/test-setup.ts")
      .filter(([, text]) => /admin123|pass456|view789|password:\s*["']/.test(String(text)))
      .map(([path]) => path);
    expect(offenders).toEqual([]);
  });

  it("AC-47: shows LoadingState while loading", async () => {
    installFetchMock().on("GET", "/api/users", () => new Promise<Response>(() => {}));
    renderUsers();
    expect(await screen.findByRole("status")).toHaveTextContent("Loading…");
  });

  it("AC-47: shows ErrorState with Retry when loading fails", async () => {
    const api = installFetchMock().on("GET", "/api/users", json(500, { error: "Internal server error" }));
    renderUsers();

    expect(await screen.findByRole("alert")).toHaveTextContent("Something went wrong. Try again later.");
    api.on("GET", "/api/users", json(200, USERS));
    await userEvent.click(screen.getByRole("button", { name: "Retry" }));
    expect(await screen.findByText("admin@penguwave.io")).toBeInTheDocument();
  });

  it("AC-47: shows the empty state", async () => {
    installFetchMock().on("GET", "/api/users", json(200, []));
    renderUsers();
    expect(await screen.findByText("No users.")).toHaveAttribute("role", "status");
  });

  it("AC-46: Delete sends DELETE to the encoded id and refetches the list", async () => {
    const api = installFetchMock()
      .on("GET", "/api/users", json(200, [{ id: "a/b?c", email: "odd@penguwave.io", role: "viewer", status: "active" }]))
      .on("DELETE", "/api/users/a%2Fb%3Fc", json(200, { message: "User deleted" }));
    renderUsers();

    await userEvent.click(await screen.findByRole("button", { name: "Delete odd@penguwave.io" }));
    await userEvent.click(screen.getByRole("button", { name: "Delete" }));
    await vi.waitFor(() => expect(api.calls("GET", "/api/users")).toHaveLength(2));
    expect(api.calls("DELETE", "/api/users/a%2Fb%3Fc")).toHaveLength(1);
  });
});

const NEW_PASSWORD = "a-long-test-password";

const fillForm = async (email = "new@penguwave.io") => {
  const user = userEvent.setup();
  await user.click(await screen.findByRole("button", { name: "Add User" }));
  await user.type(screen.getByLabelText("Email"), email);
  await user.type(screen.getByLabelText("Password"), NEW_PASSWORD);
  return user;
};

describe("UsersPage create (K15)", () => {
  it("AC-39: the password field is masked, says 15-128 characters, and the role defaults to analyst", async () => {
    installFetchMock().on("GET", "/api/users", json(200, USERS));
    renderUsers();
    await userEvent.click(await screen.findByRole("button", { name: "Add User" }));

    const password = screen.getByLabelText("Password");
    expect(password).toHaveAttribute("type", "password");
    expect(password).toHaveAttribute("autocomplete", "new-password");
    expect(password).toHaveAccessibleDescription("15-128 characters");
    expect(screen.getByRole("combobox", { name: "Role" })).toHaveValue("analyst");
  });

  it("AC-39: sends email, password and role, then shows User created, refetches with the server's user and closes the form", async () => {
    const created = { id: "6f1c0d9e-0000-4000-8000-000000000001", email: "new@penguwave.io", role: "viewer", status: "active" };
    const api = installFetchMock()
      .on("GET", "/api/users", json(200, USERS))
      .on("POST", "/api/users", () => {
        api.on("GET", "/api/users", json(200, [...USERS, created]));
        return json(201, created);
      });
    renderUsers();
    const user = await fillForm();
    await user.selectOptions(screen.getByRole("combobox", { name: "Role" }), "viewer");
    await user.click(screen.getByRole("button", { name: "Create User" }));

    expect(await screen.findByRole("status")).toHaveTextContent("User created");
    expect(api.calls("POST", "/api/users")[0].body).toEqual({ email: "new@penguwave.io", password: NEW_PASSWORD, role: "viewer" });
    expect(await screen.findByText("new@penguwave.io")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Create User" })).not.toBeInTheDocument();
    expect(api.calls("GET", "/api/users")).toHaveLength(2);
  });

  it.each([
    [400, { error: "password must be longer than or equal to 15 characters" }, {}, "password must be longer than or equal to 15 characters"],
    [409, { error: "Email already exists" }, {}, "Email already exists"],
    [429, { error: "Too many requests" }, { "Retry-After": "12" }, "Too many requests. Try again in 12 seconds."],
  ])("AC-40: a %i shows its message next to the form, which stays open", async (status, body, headers, message) => {
    const api = installFetchMock()
      .on("GET", "/api/users", json(200, USERS))
      .on("POST", "/api/users", json(status, body, headers));
    renderUsers();
    const user = await fillForm();
    await user.click(screen.getByRole("button", { name: "Create User" }));

    expect(await screen.findByRole("alert")).toHaveTextContent(message);
    expect(screen.getByRole("button", { name: "Create User" })).toBeInTheDocument();
    expect(api.calls("POST", "/api/users")).toHaveLength(1);
  });
});

describe("UsersPage create: the password is not kept (D-112)", () => {
  const mutationCache = () => JSON.stringify(queryClient.getMutationCache().getAll().map((m) => m.state));

  it("AC-39: after a success, the password is gone from the field and the mutation cache", async () => {
    const created = { id: "uuid-1", email: "new@penguwave.io", role: "analyst", status: "active" };
    installFetchMock().on("GET", "/api/users", json(200, USERS)).on("POST", "/api/users", json(201, created));
    renderUsers();
    const user = await fillForm();
    await user.click(screen.getByRole("button", { name: "Create User" }));
    await screen.findByText("User created");

    expect(mutationCache()).not.toContain(NEW_PASSWORD);
    await user.click(screen.getByRole("button", { name: "Add User" }));
    expect(screen.getByLabelText("Password")).toHaveValue("");
  });

  it("AC-39: after a failure, the password field is empty, the error stays, and the mutation cache holds no password", async () => {
    installFetchMock()
      .on("GET", "/api/users", json(200, USERS))
      .on("POST", "/api/users", json(409, { error: "Email already exists" }));
    renderUsers();
    const user = await fillForm();
    await user.click(screen.getByRole("button", { name: "Create User" }));

    expect(await screen.findByRole("alert")).toHaveTextContent("Email already exists");
    expect(screen.getByLabelText("Password")).toHaveValue("");
    expect(screen.getByLabelText("Email")).toHaveValue("new@penguwave.io");
    expect(mutationCache()).not.toContain(NEW_PASSWORD);
  });
});

describe("UsersPage role and status (K17)", () => {
  it("AC-41: changing a role sends PATCH with only the role, shows Role changed and refetches", async () => {
    const api = installFetchMock()
      .on("GET", "/api/users", json(200, USERS))
      .on("PATCH", "/api/users/usr-002", json(200, { ...USERS[1], role: "viewer" }));
    renderUsers();

    await userEvent.selectOptions(await screen.findByRole("combobox", { name: "Role for analyst@penguwave.io" }), "viewer");

    expect(await screen.findByRole("status")).toHaveTextContent("Role changed");
    expect(api.calls("PATCH", "/api/users/usr-002")[0].body).toEqual({ role: "viewer" });
    await vi.waitFor(() => expect(api.calls("GET", "/api/users")).toHaveLength(2));
  });

  it("AC-42: Enable sends status active at once and shows User enabled", async () => {
    const api = installFetchMock()
      .on("GET", "/api/users", json(200, USERS))
      .on("PATCH", "/api/users/usr-003", json(200, { ...USERS[2], status: "active" }));
    renderUsers();

    await userEvent.click(await screen.findByRole("button", { name: "Enable viewer@penguwave.io" }));

    expect(await screen.findByRole("status")).toHaveTextContent("User enabled");
    expect(api.calls("PATCH", "/api/users/usr-003")[0].body).toEqual({ status: "active" });
  });

  it("AC-46: PATCH encodes the id", async () => {
    const odd = { id: "a/b?c", email: "odd@penguwave.io", role: "viewer", status: "disabled" };
    const api = installFetchMock()
      .on("GET", "/api/users", json(200, [odd]))
      .on("PATCH", "/api/users/a%2Fb%3Fc", json(200, { ...odd, status: "active" }));
    renderUsers();

    await userEvent.click(await screen.findByRole("button", { name: "Enable odd@penguwave.io" }));
    await screen.findByText("User enabled");
    expect(api.calls("PATCH", "/api/users/a%2Fb%3Fc")).toHaveLength(1);
  });

  it.each([
    [404, "User not found"],
    [409, "At least one active admin must remain"],
    [400, "You cannot change your own role or status"],
  ])("AC-44: a %i shows an alert toast with the server's message and refetches", async (status, message) => {
    const api = installFetchMock()
      .on("GET", "/api/users", json(200, USERS))
      .on("PATCH", "/api/users/usr-002", json(status, { error: message }));
    renderUsers();

    await userEvent.selectOptions(await screen.findByRole("combobox", { name: "Role for analyst@penguwave.io" }), "admin");

    expect(await screen.findByRole("alert")).toHaveTextContent(message);
    expect(api.calls("PATCH", "/api/users/usr-002")).toHaveLength(1);
    await vi.waitFor(() => expect(api.calls("GET", "/api/users")).toHaveLength(2));
  });
});

describe("UsersPage confirmations (K14)", () => {
  it("AC-42: Disable asks first, naming the user; Cancel sends nothing", async () => {
    const api = installFetchMock().on("GET", "/api/users", json(200, USERS));
    renderUsers();
    const user = userEvent.setup();
    const disable = await screen.findByRole("button", { name: "Disable analyst@penguwave.io" });
    await user.click(disable);

    const dialog = screen.getByRole("alertdialog", { name: "Disable user" });
    expect(dialog).toHaveAccessibleDescription("Disable analyst@penguwave.io? They are signed out everywhere at once.");
    await user.click(screen.getByRole("button", { name: "Cancel" }));

    expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument();
    expect(disable).toHaveFocus();
    expect(api.requests.filter((r) => r.method !== "GET")).toEqual([]);
  });

  it("AC-42: confirming Disable sends status disabled, shows User disabled and refetches", async () => {
    const api = installFetchMock()
      .on("GET", "/api/users", json(200, USERS))
      .on("PATCH", "/api/users/usr-002", json(200, { ...USERS[1], status: "disabled" }));
    renderUsers();
    const user = userEvent.setup();
    await user.click(await screen.findByRole("button", { name: "Disable analyst@penguwave.io" }));
    await user.click(screen.getByRole("button", { name: "Disable" }));

    expect(await screen.findByRole("status")).toHaveTextContent("User disabled");
    expect(api.calls("PATCH", "/api/users/usr-002")[0].body).toEqual({ status: "disabled" });
    await vi.waitFor(() => expect(api.calls("GET", "/api/users")).toHaveLength(2));
  });

  it("AC-43: Delete asks first, saying it cannot be undone and the events are kept; Cancel sends nothing", async () => {
    const api = installFetchMock().on("GET", "/api/users", json(200, USERS));
    renderUsers();
    const user = userEvent.setup();
    await user.click(await screen.findByRole("button", { name: "Delete viewer@penguwave.io" }));

    expect(screen.getByRole("alertdialog", { name: "Delete user" })).toHaveAccessibleDescription(
      "Delete viewer@penguwave.io? This cannot be undone. Their events are kept.",
    );
    await user.click(screen.getByRole("button", { name: "Cancel" }));
    expect(api.requests.filter((r) => r.method !== "GET")).toEqual([]);
  });

  it("AC-43: confirming Delete sends DELETE, shows User deleted and refetches", async () => {
    const api = installFetchMock()
      .on("GET", "/api/users", json(200, USERS))
      .on("DELETE", "/api/users/usr-003", json(200, { message: "User deleted" }));
    renderUsers();
    const user = userEvent.setup();
    await user.click(await screen.findByRole("button", { name: "Delete viewer@penguwave.io" }));
    await user.click(screen.getByRole("button", { name: "Delete" }));

    expect(await screen.findByRole("status")).toHaveTextContent("User deleted");
    expect(api.calls("DELETE", "/api/users/usr-003")).toHaveLength(1);
    await vi.waitFor(() => expect(api.calls("GET", "/api/users")).toHaveLength(2));
  });
});

describe("UsersPage own row (D-15)", () => {
  it("AC-45: on the admin's own row the controls are disabled and the row says (you)", async () => {
    installFetchMock().on("GET", "/api/users", json(200, USERS));
    renderWithProviders(
      <AuthContext value={{ status: "authenticated", user: { ...USERS[0], permissions: ["events:read:all", "users:manage"] } }}>
        <UsersPage />
      </AuthContext>,
      { pathname: "/users" },
    );

    expect(await screen.findByText("(you)")).toBeInTheDocument();
    expect(screen.getByText("(you)").closest("td")).toHaveTextContent("admin@penguwave.io (you)");
    expect(screen.getByRole("combobox", { name: "Role for admin@penguwave.io" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "Disable admin@penguwave.io" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "Delete admin@penguwave.io" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "Delete analyst@penguwave.io" })).toBeEnabled();
    expect(screen.getAllByText("(you)")).toHaveLength(1);
  });
});
