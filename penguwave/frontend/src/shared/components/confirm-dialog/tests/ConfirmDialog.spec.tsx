import { useState } from "react";
import { act, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { ConfirmDialog } from "../ConfirmDialog";

interface HarnessProps {
  pending?: boolean;
  onConfirm?: () => void;
}

const Harness = ({ pending = false, onConfirm = () => {} }: HarnessProps) => {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button onClick={() => setOpen(true)}>Delete user</button>
      <ConfirmDialog
        open={open}
        title="Delete user?"
        message="Delete a@b.io? This cannot be undone."
        confirmLabel="Delete"
        pending={pending}
        onConfirm={onConfirm}
        onCancel={() => setOpen(false)}
      />
    </>
  );
};

const openDialog = async (props: Parameters<typeof Harness>[0] = {}) => {
  const user = userEvent.setup();
  render(<Harness {...props} />);
  const opener = screen.getByRole("button", { name: "Delete user" });
  await user.click(opener);
  return { user, opener };
};

describe("ConfirmDialog", () => {
  it("AC-48: is a modal alertdialog named by its title and described by its message", async () => {
    const showModal = vi.spyOn(HTMLDialogElement.prototype, "showModal");
    await openDialog();

    const dialog = screen.getByRole("alertdialog", { name: "Delete user?" });
    expect(dialog).toHaveAccessibleDescription("Delete a@b.io? This cannot be undone.");
    expect(dialog).toHaveAttribute("open");
    expect(showModal).toHaveBeenCalledOnce();
    showModal.mockRestore();
  });

  it("AC-48: focus starts on Cancel", async () => {
    await openDialog();
    expect(screen.getByRole("button", { name: "Cancel" })).toHaveFocus();
  });

  it("AC-48: Cancel closes it and focus returns to the button that opened it", async () => {
    const { user, opener } = await openDialog();
    await user.keyboard("{Enter}");

    expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument();
    expect(opener).toHaveFocus();
  });

  it("AC-48: Escape cancels", async () => {
    const { opener } = await openDialog();
    // The browser turns Escape on a modal dialog into a cancel event; jsdom does not.
    act(() => {
      screen.getByRole("alertdialog").dispatchEvent(new Event("cancel", { cancelable: true }));
    });

    expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument();
    expect(opener).toHaveFocus();
  });

  it("AC-48: the confirm button calls onConfirm", async () => {
    const onConfirm = vi.fn();
    const { user } = await openDialog({ onConfirm });
    await user.click(screen.getByRole("button", { name: "Delete" }));
    expect(onConfirm).toHaveBeenCalledOnce();
  });

  it("AC-52: the confirm button is disabled while pending", async () => {
    await openDialog({ pending: true });
    expect(screen.getByRole("button", { name: "Delete" })).toBeDisabled();
  });

  it("AC-52: renders hostile text literally", async () => {
    render(
      <ConfirmDialog
        open
        title="<b>t</b>"
        message="<img src=x onerror=alert(1)>"
        confirmLabel="OK"
        onConfirm={() => {}}
        onCancel={() => {}}
      />,
    );
    expect(screen.getByRole("alertdialog")).toHaveTextContent("<img src=x onerror=alert(1)>");
    expect(document.querySelector("img, b")).toBeNull();
  });
});
