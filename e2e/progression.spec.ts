import { expect, test } from "@playwright/test";

test("daily reward crosses a level once, can be skipped, and persists after reload", async ({ page }) => {
  await page.goto("/demo");
  await expect(page.getByText("Training sandbox", { exact: true })).toBeVisible();
  await expect(page.getByRole("region", { name: "Hunter mission control" })).toBeVisible();
  await page.evaluate(() => {
    const key = "arise_training_demo_v1";
    const state = JSON.parse(localStorage.getItem(key)!);
    state.user.currentXp = 990;
    state.user.stats.totalXpEarned = 990;
    state.stats = { ...state.user.stats };
    for (const quest of state.dailyQuests) {
      quest.current = quest.type === "PUSHUP" ? 9 : quest.target;
      quest.completed = quest.type !== "PUSHUP";
    }
    localStorage.setItem(key, JSON.stringify(state));
  });
  await page.reload();
  await page.getByRole("region", { name: "Hunter mission control" }).getByRole("button", { name: /^Train Push-ups$/i }).click();
  const workout = page.getByRole("dialog", { name: "Workout mission" });
  await workout.getByRole("button", { name: /initialize protocol/i }).click();
  await workout.getByRole("button", { name: "＋ REP", exact: true }).click();
  await expect(workout.getByRole("heading", { name: "MISSION CLEARED" })).toBeVisible();
  const skip = workout.getByRole("button", { name: "Skip animation" });
  if (await skip.isVisible()) await skip.click();
  await expect(workout.getByText("LEVEL UP", { exact: true })).toBeVisible();
  await expect(workout.getByRole("progressbar", { name: "Saved level XP" })).toHaveAttribute("aria-valuenow", "360");
  const sound = workout.getByRole("switch", { name: "System sounds" });
  await sound.click();
  await expect(sound).toHaveAttribute("aria-checked", "false");
  await workout.getByRole("button", { name: /Return to hunter status/ }).click();
  await page.reload();
  await expect(page.getByRole("region", { name: "Hunter mission control" })).toBeVisible();
  const stored = await page.evaluate(() => JSON.parse(localStorage.getItem("arise_training_demo_v1")!));
  expect(stored.user.level).toBe(2);
  expect(stored.user.currentXp).toBe(360);
  expect(stored.user.stats.totalXpEarned).toBe(1360);
  expect(stored.workoutHistory).toHaveLength(1);
  expect(stored.dailyQuests.every((quest: { completed: boolean }) => quest.completed)).toBe(true);
});

test("archive exposes all characters, the shadow roster and training arcs", async ({ page }) => {
  await page.goto("/demo");
  await page.getByRole("button", { name: "archive tab", exact: true }).filter({ visible: true }).click();
  await expect(page.getByRole("status")).toContainText("57 of 57 characters");
  await page.getByRole("textbox", { name: "Search characters" }).fill("no-such-hunter");
  await expect(page.getByRole("heading", { name: "No matching characters" })).toBeVisible();
  await page.getByRole("tab", { name: /Shadows/ }).click();
  await expect(page.getByRole("group", { name: "All shadow soldiers" }).getByRole("button")).toHaveCount(17);
  await page.getByRole("tab", { name: /Training story/ }).click();
  await expect(page.getByRole("region", { name: "Hunter codex" }).getByRole("progressbar")).toHaveCount(8);
  await expect(page.getByRole("heading", { name: "The Held Evening" })).toBeVisible();
  await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await page.getByRole("button", { name: "Start a workout" }).click();
  await expect(page.getByRole("dialog", { name: "Workout mission" })).toBeVisible();
});
