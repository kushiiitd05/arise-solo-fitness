// @vitest-environment jsdom
import React, { useState } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { useGameDialog } from "./useGameDialog";

beforeEach(() => {
  // jsdom performs no layout; treat connected elements as visible.
  vi.spyOn(HTMLElement.prototype, "getClientRects").mockReturnValue([{}] as unknown as DOMRectList);
});
afterEach(() => { cleanup(); vi.restoreAllMocks(); });

function Dialog({ onClose }: { onClose: () => void }) {
  const ref = useGameDialog(onClose);
  const [step, setStep] = useState(0);
  const [busy, setBusy] = useState(false);
  return (
    <div ref={ref} role="dialog" aria-label="Test">
      {step === 0 && <button onClick={() => setStep(1)}>Start</button>}
      {step === 1 && <><p>Running</p><button disabled={busy} onClick={() => setBusy(true)}>Save</button></>}
    </div>
  );
}
const flush = () => act(async () => { await Promise.resolve(); });

describe("useGameDialog", () => {
  it("keeps focus and Escape working when the focused control is swapped out", async () => {
    const onClose = vi.fn();
    render(<Dialog onClose={onClose} />);
    const dialog = screen.getByRole("dialog");
    const start = screen.getByRole("button", { name: "Start" });
    expect(document.activeElement).toBe(start);
    fireEvent.click(start);
    await flush();
    // The container, not a button, so game keys such as Space are not captured by a control.
    expect(document.activeElement).toBe(dialog);
    fireEvent.keyDown(document.activeElement!, { key: "Escape" });
    expect(onClose).toHaveBeenCalledOnce();
  });

  it("recovers focus when the focused control becomes disabled", async () => {
    render(<Dialog onClose={() => {}} />);
    fireEvent.click(screen.getByRole("button", { name: "Start" }));
    await flush();
    const save = screen.getByRole("button", { name: "Save" });
    save.focus();
    fireEvent.click(save);
    await flush();
    expect(document.activeElement).toBe(screen.getByRole("dialog"));
  });

  it("does not steal focus from another element outside the dialog", async () => {
    const outside = document.body.appendChild(document.createElement("input"));
    render(<Dialog onClose={() => {}} />);
    const start = screen.getByRole("button", { name: "Start" });
    outside.focus();
    fireEvent.click(start);
    await flush();
    expect(document.activeElement).toBe(outside);
    outside.remove();
  });

  it("returns focus to the launch control on close", () => {
    const launch = document.body.appendChild(document.createElement("button"));
    launch.focus();
    const view = render(<Dialog onClose={() => {}} />);
    view.unmount();
    expect(document.activeElement).toBe(launch);
    launch.remove();
  });
});
