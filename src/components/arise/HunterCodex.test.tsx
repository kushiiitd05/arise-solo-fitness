// @vitest-environment jsdom
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import "@testing-library/jest-dom/vitest";
import HunterCodex from "./HunterCodex";
import { createTrainingState } from "@/lib/demo/trainingState";

beforeAll(() => {
  window.matchMedia = vi.fn().mockImplementation(query => ({ matches: true, media: query, onchange: null, addListener: vi.fn(), removeListener: vi.fn(), addEventListener: vi.fn(), removeEventListener: vi.fn(), dispatchEvent: vi.fn() }));
});
afterEach(cleanup);

describe("hunter codex interactions", () => {
  it("filters the full catalogue and recovers from an empty search", () => {
    render(<HunterCodex state={createTrainingState()} />);
    expect(screen.getByRole("status")).toHaveTextContent("57 of 57 characters");
    const search = screen.getByRole("textbox", { name: "Search characters" });
    fireEvent.change(search, { target: { value: "no-such-hunter-123" } });
    expect(screen.getByRole("heading", { name: "No matching characters" })).toBeVisible();
    expect(screen.getByRole("status")).toHaveTextContent("0 of 57 characters");
    fireEvent.click(screen.getByRole("button", { name: "Show all characters" }));
    expect(search).toHaveValue("");
    expect(screen.getByRole("group", { name: "Character catalogue" }).querySelectorAll("button")).toHaveLength(57);
  });
  it("navigates archive views with keyboard tabs and exposes all17shadow records", () => {
    render(<HunterCodex state={createTrainingState()} />);
    const characters = screen.getByRole("tab", { name: /Characters/ });
    characters.focus();
    fireEvent.keyDown(characters, { key: "ArrowRight" });
    const shadows = screen.getByRole("tab", { name: /Shadows/ });
    expect(shadows).toHaveFocus();
    expect(shadows).toHaveAttribute("aria-selected", "true");
    expect(screen.getByRole("group", { name: "All shadow soldiers" }).querySelectorAll("button")).toHaveLength(17);
  });
  it("launches training without granting story rewards", () => {
    const state = createTrainingState();
    const train = vi.fn();
    render(<HunterCodex state={state} onTrain={train} />);
    fireEvent.click(screen.getByRole("tab", { name: /Training story/ }));
    expect(screen.getAllByRole("progressbar")).toHaveLength(8);
    fireEvent.click(screen.getByRole("button", { name: "Start a workout" }));
    expect(train).toHaveBeenCalledOnce();
    expect(state.user.currentXp).toBe(760);
    expect(state.user.rank).toBe("E");
  });
});
