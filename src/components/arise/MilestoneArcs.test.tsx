// @vitest-environment jsdom
import { readFileSync } from "node:fs";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import "@testing-library/jest-dom/vitest";
import MilestoneArcs from "./MilestoneArcs";
import { MILESTONE_ARCS, type MilestoneArc } from "@/lib/content/milestoneArcs";

afterEach(cleanup);

const textOf = (arc: MilestoneArc) => [
  arc.title, arc.story, arc.boss.name, arc.boss.title, arc.boss.description, arc.shadowLore, arc.epilogue,
];
const expectSealed = (markup: string, arcs: readonly MilestoneArc[]) => {
  const decoded = new DOMParser().parseFromString(markup, "text/html").body;
  const attributes = Array.from(decoded.querySelectorAll("*"))
    .flatMap(element => Array.from(element.attributes, attribute => attribute.value));
  const exposed = [decoded.textContent, ...attributes].join("\n");
  for (const arc of arcs) for (const line of textOf(arc)) expect(exposed).not.toContain(line);
};
const disclosures = (container: HTMLElement) => Array.from(container.querySelectorAll("details"));

describe("milestone arcs panel", () => {
  it("shows only a sealed teaser before the first milestone", () => {
    const { container } = render(<MilestoneArcs earnedCount={3} />);
    expect(disclosures(container)).toHaveLength(0);
    expect(screen.queryByRole("list", { name: "Unlocked story arcs" })).not.toBeInTheDocument();
    const teaser = screen.getByRole("group", { name: "Next arc" });
    expect(teaser).toHaveTextContent("Arc 1 opens at 10 chapter rewards. 7 to go.");
    expectSealed(container.innerHTML, MILESTONE_ARCS);
  });

  it("shows unlocked arcs in order and seals everything later", () => {
    const { container } = render(<MilestoneArcs earnedCount={25} />);
    const list = screen.getByRole("list", { name: "Unlocked story arcs" });
    expect(within(list).getAllByRole("heading", { level: 3 }).map(node => node.textContent))
      .toEqual(MILESTONE_ARCS.slice(0, 2).map(arc => arc.title));
    for (const arc of MILESTONE_ARCS.slice(0, 2)) for (const line of textOf(arc)) expect(list).toHaveTextContent(line);
    expect(screen.getByRole("group", { name: "Next arc" })).toHaveTextContent("Arc 3 opens at 30 chapter rewards. 5 to go.");
    expectSealed(container.innerHTML, MILESTONE_ARCS.slice(2));
  });

  it("opens the newest arc and lets earlier ones be reopened", () => {
    const { container } = render(<MilestoneArcs earnedCount={30} />);
    expect(disclosures(container).map(node => node.open)).toEqual([false, false, true]);
    fireEvent.click(screen.getByRole("heading", { name: MILESTONE_ARCS[0].title }).closest("summary")!);
    expect(disclosures(container)[0].open).toBe(true);
  });

  it("moves the open arc forward when more rewards arrive", () => {
    const { container, rerender } = render(<MilestoneArcs earnedCount={10} />);
    rerender(<MilestoneArcs earnedCount={20} />);
    expect(disclosures(container).map(node => node.open)).toEqual([false, true]);
  });

  it("reports progress to assistive technology", () => {
    render(<MilestoneArcs earnedCount={45} />);
    expect(screen.getByRole("region", { name: "The Held Evening" })).toBeVisible();
    const bar = screen.getByRole("progressbar", { name: "Story progress" });
    expect(bar).toHaveAttribute("aria-valuenow", "45");
    expect(bar).toHaveAttribute("aria-valuemax", "200");
    expect(bar).toHaveAttribute("aria-valuetext", "45 chapter rewards earned, 4 of 20 arcs open");
  });

  it("ends the story at 200 with no further teaser", () => {
    const { container } = render(<MilestoneArcs earnedCount={230} />);
    expect(disclosures(container)).toHaveLength(20);
    expect(screen.queryByRole("group", { name: "Next arc" })).not.toBeInTheDocument();
    expect(screen.getByText("The story is complete.")).toBeVisible();
    expect(screen.getByRole("progressbar")).toHaveAttribute("aria-valuenow", "200");
  });

  it("survives an unusable count", () => {
    render(<MilestoneArcs earnedCount={Number.NaN} />);
    expect(screen.getByRole("progressbar")).toHaveAttribute("aria-valuenow", "0");
    expect(screen.getByRole("group", { name: "Next arc" })).toHaveTextContent("10 to go.");
  });

  it("asks for no workout and ships no artwork or motion", () => {
    const { container } = render(<MilestoneArcs earnedCount={200} />);
    expect(screen.queryByRole("button")).not.toBeInTheDocument();
    expect(container.querySelector("img, video, canvas")).toBeNull();
    const css = readFileSync(path.resolve(import.meta.dirname, "MilestoneArcs.module.css"), "utf8");
    expect(css).not.toMatch(/animation|@keyframes|url\(/);
  });
});
