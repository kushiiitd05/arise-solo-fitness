// @vitest-environment jsdom
import React from "react";
import { afterEach, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import Profile from "./Profile";
import { initialState } from "@/lib/gameReducer";

vi.mock("framer-motion", async () => (await import("@/components/system/motionMock")).motionMock());
afterEach(cleanup);

it("is a modal dialog with a reachable close control, Escape and one scroll region", () => {
  const onClose = vi.fn();
  render(<Profile state={initialState} onClose={onClose} onTrialStart={() => {}} />);
  const dialog = screen.getByRole("dialog", { name: "Player profile" });
  expect(dialog.getAttribute("aria-modal")).toBe("true");
  const close = within(dialog).getByRole("button", { name: "Close profile" });
  const scroller = dialog.querySelector("[data-profile-scroll]")!;
  expect(scroller.contains(close)).toBe(false);
  fireEvent.click(close);
  fireEvent.keyDown(dialog, { key: "Escape" });
  expect(onClose).toHaveBeenCalledTimes(2);
});

it("does not raise combat power when mana is spent", () => {
  const power = (manaSpent: number) => {
    const stats = { ...initialState.stats, manaSpent };
    const view = render(<Profile state={{ ...initialState, stats, user: { ...initialState.user, stats } }} onClose={() => {}} onTrialStart={() => {}} />);
    const value = view.getByTestId("combat-power").textContent;
    view.unmount();
    return value;
  };
  expect(power(10)).toBe(power(0));
});
