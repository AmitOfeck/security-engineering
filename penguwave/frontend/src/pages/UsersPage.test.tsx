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
    const password = screen.getByLabelText("Password");
    expect(password).toHaveAttribute("type", "password");
    expect(password).toHaveAttribute("autocomplete", "new-password");
  });

  it("AC-8: deletes a user with a keyboard-reachable button", async () => {
    const user = userEvent.setup();
    render(<UsersPage />);
    expect(screen.getByText("viewer@penguwave.io")).toBeInTheDocument();

    const deleteButtons = screen.getAllByRole("button", { name: "Delete" });
    for (let i = 0; i < 10 && document.activeElement !== deleteButtons[2]; i++) {
      await user.tab();
    }
    expect(deleteButtons[2]).toHaveFocus();
    await user.keyboard("{Enter}");

    expect(screen.queryByText("viewer@penguwave.io")).toBeNull();
  });

  it("AC-16: shows an empty state when no users are left", async () => {
    const user = userEvent.setup();
    render(<UsersPage />);
    for (const button of screen.getAllByRole("button", { name: "Delete" })) {
      await user.click(button);
    }
    expect(screen.getByRole("status")).toHaveTextContent("No users.");
  });
});
