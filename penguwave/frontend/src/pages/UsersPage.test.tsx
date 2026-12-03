import { describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import UsersPage from "./UsersPage";

describe("UsersPage", () => {
  it("AC-5: shows no password column and masks the new password", async () => {
    render(<UsersPage />);

    const headers = screen.getAllByRole("columnheader").map((h) => h.textContent);
    expect(headers).toEqual(["Email", "Role", "Status", "Actions"]);

    await userEvent.click(screen.getByRole("button", { name: "Add User" }));
    const password = screen.getByPlaceholderText("password");
    expect(password).toHaveAttribute("type", "password");
    expect(password).toHaveAttribute("autocomplete", "new-password");
  });
});
