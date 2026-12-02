// @vitest-environment jsdom
// Uses the real framer-motion: overlays must actually unmount after their exit.
import React, { useReducer } from "react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import Dashboard from "./Dashboard";
import { gameReducer } from "@/lib/gameReducer";
import { createTrainingState } from "@/lib/demo/trainingState";

beforeEach(() => { vi.spyOn(HTMLElement.prototype, "getClientRects").mockReturnValue([{}] as unknown as DOMRectList); });
afterEach(() => { cleanup(); vi.restoreAllMocks(); });

function Demo() {
  const [state, dispatch] = useReducer(gameReducer, undefined, createTrainingState);
  return <Dashboard state={state} dispatch={dispatch} demoMode />;
}

it.each([
  [/open hunter profile/i, "Player profile", "Close profile"],
  [/open settings/i, "Settings need a saved hunter", "Stay in demo"],
  [/the awakening/i, "Hunter archive", "Close hunter archive"],
  [/achievements/i, "Achievement Hall", "Close achievement hall"],
])("opens %s, closes with its button, unmounts and restores focus", async (launcher, title, close) => {
  render(<Demo />);
  const launch = screen.getByRole("button", { name: launcher });
  launch.focus();
  fireEvent.click(launch);
  const dialog = await screen.findByRole("dialog", { name: title });
  expect(dialog.contains(document.activeElement)).toBe(true);
  fireEvent.click(within(dialog).getByRole("button", { name: close }));
  await waitFor(() => expect(screen.queryByRole("dialog", { name: title })).toBeNull(), { timeout: 3000 });
  // Focus returns in a passive effect cleanup, which can run just after the node leaves.
  await waitFor(() => expect(document.activeElement).toBe(launch));
});
