import { describe, expect, it, vi } from "vitest";
import { downloadJson } from "../downloadJson";

describe("downloadJson", () => {
  it("AC-9 (5a): revokes the object URL only after the download starts", () => {
    vi.useFakeTimers();
    const original = { createObjectURL: URL.createObjectURL, revokeObjectURL: URL.revokeObjectURL };
    const revokeObjectURL = vi.fn();
    Object.assign(URL, { createObjectURL: vi.fn(() => "blob:test"), revokeObjectURL });
    const click = vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(() => {});

    downloadJson([{ id: 1 }], "file.json");

    expect(click).toHaveBeenCalledOnce();
    expect(revokeObjectURL).not.toHaveBeenCalled();
    vi.runAllTimers();
    expect(revokeObjectURL).toHaveBeenCalledWith("blob:test");

    click.mockRestore();
    Object.assign(URL, original);
    vi.useRealTimers();
  });
});
