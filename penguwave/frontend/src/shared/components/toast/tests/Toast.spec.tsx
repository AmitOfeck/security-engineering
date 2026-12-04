import { act, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { ToastProvider, TOAST_MS } from "../Toast";
import styles from "../Toast.module.css";
import { useToast, type ToastMessage } from "../toastContext";

interface TriggerProps {
  toast: ToastMessage;
}

const Trigger = ({ toast }: TriggerProps) => {
  const showToast = useToast();
  return <button onClick={() => showToast(toast)}>Show</button>;
};

const renderToast = (toast: ToastMessage) => {
  render(
    <ToastProvider>
      <Trigger toast={toast} />
    </ToastProvider>,
  );
};

afterEach(() => {
  vi.useRealTimers();
});

describe("Toast", () => {
  it("AC-49: a success toast has role status and its tone", async () => {
    renderToast({ tone: "success", text: "User created" });
    await userEvent.click(screen.getByRole("button", { name: "Show" }));

    const toast = screen.getByRole("status");
    expect(toast).toHaveTextContent("User created");
    expect(toast).toHaveClass(styles.success);
  });

  it("AC-49: an error toast has role alert and its tone", async () => {
    renderToast({ tone: "error", text: "User not found" });
    await userEvent.click(screen.getByRole("button", { name: "Show" }));

    const toast = screen.getByRole("alert");
    expect(toast).toHaveTextContent("User not found");
    expect(toast).toHaveClass(styles.error);
  });

  it("AC-49: closes after five seconds", () => {
    vi.useFakeTimers();
    renderToast({ tone: "success", text: "User deleted" });
    act(() => screen.getByRole("button", { name: "Show" }).click());

    act(() => vi.advanceTimersByTime(TOAST_MS - 1));
    expect(screen.getByRole("status")).toBeInTheDocument();
    act(() => vi.advanceTimersByTime(1));
    expect(screen.queryByRole("status")).not.toBeInTheDocument();
  });

  it("AC-49: closes with its close button, by keyboard too", async () => {
    const user = userEvent.setup();
    renderToast({ tone: "error", text: "Failed" });
    await user.click(screen.getByRole("button", { name: "Show" }));

    screen.getByRole("button", { name: "Dismiss" }).focus();
    await user.keyboard("{Enter}");
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });

  it("AC-49: shows several toasts at once", async () => {
    renderToast({ tone: "success", text: "Role changed" });
    await userEvent.click(screen.getByRole("button", { name: "Show" }));
    await userEvent.click(screen.getByRole("button", { name: "Show" }));
    expect(screen.getAllByRole("status")).toHaveLength(2);
  });

  it("AC-49: renders hostile text literally", async () => {
    renderToast({ tone: "error", text: "<img src=x onerror=alert(1)>" });
    await userEvent.click(screen.getByRole("button", { name: "Show" }));

    expect(screen.getByRole("alert")).toHaveTextContent("<img src=x onerror=alert(1)>");
    expect(document.querySelector("img")).toBeNull();
  });
});
