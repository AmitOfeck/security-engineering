import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { PageHeader } from "../PageHeader";
import styles from "../PageHeader.module.css";
import shared from "@/shared/components/shared.module.css";

describe("PageHeader (D-127)", () => {
  it("renders the title as the page's h1, large by default", () => {
    render(<PageHeader title="Security Events" />);
    const heading = screen.getByRole("heading", { level: 1, name: "Security Events" });
    expect(heading).toHaveClass(styles.title, styles.lg);
  });

  it("applies the size and merges className", () => {
    const { container } = render(<PageHeader title="404" size="display" className="extra" />);
    expect(screen.getByRole("heading", { level: 1 })).toHaveClass(styles.display);
    expect(container.firstChild).toHaveClass(styles.header, "extra");
  });

  it("shows the description and the actions when given", () => {
    render(<PageHeader title="Users" description="Manage access" actions={<button type="button">Add User</button>} />);
    expect(screen.getByText("Manage access")).toHaveClass(styles.description);
    expect(screen.getByRole("button", { name: "Add User" })).toBeInTheDocument();
  });

  it("renders no description or actions when none are given", () => {
    const { container } = render(<PageHeader title="Users" />);
    expect(container.querySelector("p")).toBeNull();
    expect(container.querySelector(`.${shared.buttonRow}`)).toBeNull();
  });

  it("shows a hostile title as text", () => {
    const { container } = render(<PageHeader title="<img src=x onerror=alert(1)>" />);
    expect(screen.getByRole("heading")).toHaveTextContent("<img src=x onerror=alert(1)>");
    expect(container.querySelector("img")).toBeNull();
  });
});
