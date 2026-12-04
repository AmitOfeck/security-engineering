import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { Route, Routes } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { CurrentLocation, renderWithProviders } from "../test/renderApp";
import { installFetchMock, json, type FetchMock } from "../test/fetchMock";
import LoginPage from "./LoginPage";
import { resetSessionForTests, startSession } from "./session";
import { getAccessToken } from "./token";

const ME = { id: "usr-002", email: "analyst@penguwave.io", role: "analyst", status: "active", permissions: ["events:read:own"] };
const INVALID = json(401, { error: "Invalid email or password" });

let api: FetchMock;

beforeEach(async () => {
  api = installFetchMock().on("POST", "/api/auth/refresh", json(401, { error: "Authentication required" }));
  await startSession();
});

afterEach(() => {
  resetSessionForTests();
});

function renderLogin(state?: unknown) {
  return renderWithProviders(
    <Routes>
      <Route path="/login" element={<LoginPage />} />
      <Route path="*" element={<CurrentLocation />} />
    </Routes>,
    { pathname: "/login", state },
  );
}

async function signIn(email: string, password: string) {
  const user = userEvent.setup();
  await user.type(screen.getByLabelText("Email"), email);
  await user.type(screen.getByLabelText("Password"), password);
  await user.click(screen.getByRole("button", { name: "Sign in" }));
}

describe("LoginPage", () => {
  it("AC-8: the form uses linked labels, a password input and the right autocomplete, and is not a dialog", () => {
    renderLogin();

    expect(screen.getByLabelText("Email")).toHaveAttribute("type", "email");
    const password = screen.getByLabelText("Password");
    expect(password).toHaveAttribute("type", "password");
    expect(password).toHaveAttribute("autocomplete", "current-password");
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(screen.getByRole("heading", { level: 1, name: "Sign in" })).toBeInTheDocument();
  });

  it("AC-8: a wrong password, an unknown email and the disabled user get the same page, with the password emptied", async () => {
    api.on("POST", "/api/auth/login", INVALID);
    const pages: string[] = [];
    for (const email of ["analyst@penguwave.io", "nobody@penguwave.io", "disabled@penguwave.io"]) {
      const { container, unmount } = renderLogin();
      await signIn(email, "wrong-password-123");

      expect(await screen.findByRole("alert")).toHaveTextContent("Invalid email or password");
      expect(screen.getByLabelText("Password")).toHaveValue("");
      expect(screen.getByLabelText("Email")).toHaveValue(email);
      // Generated ids differ per render; the rest must match.
      pages.push(container.innerHTML.replaceAll(email, "EMAIL").replace(/(id|for)="[^"]*"/g, '$1=""'));
      unmount();
    }
    expect(new Set(pages).size).toBe(1);
  });

  it("AC-9: a 429 shows the wait from Retry-After", async () => {
    api.on("POST", "/api/auth/login", json(429, { error: "Too many requests" }, { "Retry-After": "42" }));
    renderLogin();

    await signIn("analyst@penguwave.io", "a-long-test-password");

    expect(await screen.findByRole("alert")).toHaveTextContent("Too many requests. Try again in 42 seconds.");
    expect(screen.getByLabelText("Password")).toHaveValue("");
  });

  it("AC-7: after login the user goes to the internal page they asked for", async () => {
    api
      .on("POST", "/api/auth/login", json(200, { token: "t", user: { id: ME.id, email: ME.email, role: ME.role } }))
      .on("GET", "/api/auth/me", json(200, ME));
    renderLogin({ from: "/events?severity=HIGH" });

    await signIn("analyst@penguwave.io", "a-long-test-password");

    expect(await screen.findByTestId("location")).toHaveTextContent("/events?severity=HIGH");
    expect(getAccessToken()).toBe("t");
  });

  it("AC-7: a hostile return target leads to /events", async () => {
    api
      .on("POST", "/api/auth/login", json(200, { token: "t", user: { id: ME.id, email: ME.email, role: ME.role } }))
      .on("GET", "/api/auth/me", json(200, ME));
    renderLogin({ from: "//evil.com" });

    await signIn("analyst@penguwave.io", "a-long-test-password");

    expect(await screen.findByTestId("location")).toHaveTextContent(/^\/events$/);
  });

  it("AC-8: the password is sent only in the POST body", async () => {
    api.on("POST", "/api/auth/login", INVALID);
    renderLogin();

    await signIn("analyst@penguwave.io", "a-long-test-password");
    await screen.findByRole("alert");

    const [login] = api.calls("POST", "/api/auth/login");
    expect(login.body).toEqual({ email: "analyst@penguwave.io", password: "a-long-test-password" });
    expect(api.requests.some((r) => r.url.includes("a-long-test-password"))).toBe(false);
  });
});
