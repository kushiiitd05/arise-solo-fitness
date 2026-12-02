const DAY_MS = 86_400_000;

/** Daily quests are keyed by UTC date on the server, so the day ends at UTC midnight. */
export function secondsUntilUtcReset(now: Date): number {
  return Math.ceil((DAY_MS - (now.getTime() % DAY_MS)) / 1000);
}

export function formatCountdown(totalSeconds: number): string {
  return [Math.floor(totalSeconds / 3600), Math.floor((totalSeconds % 3600) / 60), totalSeconds % 60]
    .map(part => String(part).padStart(2, "0"))
    .join(":");
}
