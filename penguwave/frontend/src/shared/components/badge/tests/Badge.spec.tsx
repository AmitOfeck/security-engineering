import { describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";
import { Badge, type BadgeTone } from "../Badge";
import styles from "../Badge.module.css";

describe("Badge", () => {
  it("AC-11: applies the default and every tone, forwards attributes, merges className", () => {
    const { rerender } = render(<Badge>active</Badge>);
    const badge = screen.getByText("active");
    expect(badge).toHaveClass(styles.badge, styles.neutral);

    const tones: BadgeTone[] = ["high", "medium", "low", "success", "neutral"];
    for (const tone of tones) {
      rerender(
        <Badge tone={tone} className="extra" title="status">
          active
        </Badge>
      );
      expect(badge).toHaveClass(styles[tone], "extra");
      expect(badge).toHaveAttribute("title", "status");
    }
  });

  it("AC-12: carries its meaning in text, not only in color", () => {
    render(<Badge tone="high">HIGH</Badge>);
    expect(screen.getByText("HIGH")).toBeVisible();
  });

  it("AC-13: renders hostile text literally", () => {
    const { container } = render(<Badge>{"<img src=x onerror=alert(1)>"}</Badge>);
    expect(container.querySelector("img")).toBeNull();
    expect(container).toHaveTextContent("<img src=x onerror=alert(1)>");
  });
});
