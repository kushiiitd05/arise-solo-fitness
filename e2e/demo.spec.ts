import { expect, test } from "@playwright/test";

test("training sandbox opens without cloud credentials or runtime errors", async ({ page }) => {
  const failures: string[] = [];
  page.on("pageerror", error => failures.push(error.message));
  await page.goto("/demo");
  await expect(page.getByText("Training sandbox", { exact: true })).toBeVisible();
  await expect(page.getByRole("button", { name: "Reset demo" })).toBeVisible();
  await expect(page.getByRole("button", { name: /quests/i }).first()).toBeVisible();
  await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  expect(failures).toEqual([]);
});

test("landing page offers an account-free game preview", async ({ page }) => {
  await page.goto("/");
  const demo = page.getByRole("link", { name: /try the training demo/i });
  await expect(demo).toBeVisible();
  await demo.click();
  await expect(page).toHaveURL(/\/demo$/);
  await expect(page.getByText("Training sandbox", { exact: true })).toBeVisible();
});

test("a manual workout advances its quest, survives reload and can be reset", async ({ page }) => {
  const cloudRequests: string[] = [];
  const failures: string[] = [];
  page.on("pageerror", error => failures.push(error.message));
  page.on("request", request => {
    const url = new URL(request.url());
    if ((url.protocol === "http:" || url.protocol === "https:") &&
      (!['localhost', '127.0.0.1'].includes(url.hostname) || url.pathname.startsWith("/api/"))) cloudRequests.push(url.origin + url.pathname);
  });
  await page.goto("/demo");
  const progress = page.getByRole("progressbar", { name: /push-ups quest progress/i });
  await expect(progress).toHaveAttribute("aria-valuenow", "60");
  await page.getByRole("region", { name: "Hunter mission control" }).getByRole("button", { name: /^Train Push-ups$/i }).click();
  const workout = page.getByRole("dialog", { name: "Workout mission" });
  await expect(workout).toBeVisible();
  const target = workout.getByRole("slider", { name: "Target repetitions" });
  await target.focus();
  await target.press("Home");
  await workout.getByRole("button", { name: /initialize protocol/i }).click();
  await workout.getByRole("button", { name: "＋ REP", exact: true }).click();
  await expect(workout.getByRole("heading", { name: "MISSION CLEARED" })).toBeVisible();
  await workout.getByRole("button", { name: /return to hunter status/i }).click();
  await expect.poll(() => progress.getAttribute("aria-valuenow")).not.toBe("60");
  const saved = await progress.getAttribute("aria-valuenow");
  await page.reload();
  await expect(progress).toHaveAttribute("aria-valuenow", saved!);
  await page.getByRole("button", { name: "Reset demo" }).click();
  await expect(progress).toHaveAttribute("aria-valuenow", "60");
  expect(cloudRequests).toEqual([]);
  expect(failures).toEqual([]);
});


test("logged reps drive the fight and the finisher reaches the saved result", async ({ page }) => {
  const failures: string[] = [];
  page.on("pageerror", error => failures.push(error.message));
  await page.goto("/demo");
  await page.getByRole("region", { name: "Hunter mission control" }).getByRole("button", { name: /^Train Push-ups$/i }).click();
  const workout = page.getByRole("dialog", { name: "Workout mission" });
  const target = workout.getByRole("slider", { name: "Target repetitions" });
  await target.focus();
  await target.press("Home");
  await target.press("ArrowRight");
  await workout.getByRole("button", { name: /initialize protocol/i }).click();
  const health = workout.getByRole("progressbar", { name: "Gate Warden HP" });
  await expect(health).toHaveAttribute("aria-valuenow", "200");
  await workout.getByRole("button", { name: "＋ REP", exact: true }).click();
  await expect(health).toHaveAttribute("aria-valuenow", "100");
  await workout.getByRole("button", { name: "＋ REP", exact: true }).click();
  await expect(workout.getByRole("heading", { name: "MISSION CLEARED" })).toBeVisible();
  await expect(health).toHaveAttribute("aria-valuenow", "0");
  await expect(workout.getByText("Gate Warden defeated · saved")).toBeVisible();
  await expect(workout.getByRole("heading", { name: /mission (cleared|complete)/i })).toHaveCount(1);
  await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  expect(failures).toEqual([]);
});

test("workout dialog keeps keyboard focus and restores the launch button", async ({ page }) => {
  await page.goto("/demo");
  const launch = page.getByRole("region", { name: "Hunter mission control" }).getByRole("button", { name: /^Train Push-ups$/i });
  await launch.click();
  const workout = page.getByRole("dialog", { name: "Workout mission" });
  await expect(workout.getByRole("button", { name: "Close workout" })).toBeFocused();
  await page.keyboard.press("Shift+Tab");
  await expect(workout.getByRole("button", { name: /initialize protocol/i })).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(workout).toBeHidden();
  await expect(launch).toBeFocused();
});

test("official-art shadow preview switches characters and the gate opens training", async ({ page }) => {
  const failures: string[] = [];
  page.on("pageerror", error => failures.push(error.message));
  await page.goto("/demo");
  await page.getByRole("button", { name: "shadows tab", exact: true }).filter({ visible: true }).click();
  const army = page.getByRole("region", { name: "Shadow army preview" });
  await expect(army.getByRole("img", { name: "Igris official character artwork" })).toBeVisible();
  await army.getByRole("button", { name: /Beru The Ant King/i }).click();
  await expect(army.getByRole("img", { name: "Beru official character artwork" })).toBeVisible();
  await army.getByRole("button", { name: "Preview summon" }).click();
  await expect(army.getByRole("img", { name: "Beru official character artwork" })).toBeVisible();
  await page.getByRole("button", { name: "gates tab", exact: true }).filter({ visible: true }).click();
  await page.getByRole("button", { name: "Enter training gate" }).click();
  await expect(page.getByRole("dialog", { name: "Workout mission" })).toBeVisible();
  expect(failures).toEqual([]);
});
