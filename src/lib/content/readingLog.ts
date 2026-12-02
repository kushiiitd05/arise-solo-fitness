import type { Chapter } from "@/lib/gameReducer";

/**
 * Opened/read marks live on this device only: there is no server column for them.
 * Earned (unlocked) is never stored here; it comes from the server or sandbox.
 */
export interface ReadingMark { openedAt?: string; readAt?: string }
export type ReadingLog = Readonly<Record<string, ReadingMark>>;

export function chapterStatus(chapter: Chapter): "Locked" | "Earned, not opened" | "Opened, not marked read" | "Read" {
  if (!chapter.unlocked) return "Locked";
  if (chapter.readAt) return "Read";
  return chapter.openedAt ? "Opened, not marked read" : "Earned, not opened";
}

const keyFor = (userId: string) => `arise_reading_log_v1:${userId}`;

function parseMark(value: unknown): ReadingMark | null {
  if (!value || typeof value !== "object") return null;
  const { openedAt, readAt } = value as Record<string, unknown>;
  if (typeof openedAt !== "string") return null;
  return typeof readAt === "string" ? { openedAt, readAt } : { openedAt };
}

export function loadReadingLog(storage: Pick<Storage, "getItem">, userId: string): ReadingLog {
  try {
    const raw: unknown = JSON.parse(storage.getItem(keyFor(userId)) ?? "{}");
    if (!raw || typeof raw !== "object") return {};
    return Object.fromEntries(Object.entries(raw).flatMap(([id, value]) => {
      const mark = parseMark(value);
      return mark ? [[id, mark]] : [];
    }));
  } catch {
    // Blocked or corrupt storage only loses reading marks, never earned chapters.
    return {};
  }
}

export function applyReadingLog(chapters: readonly Chapter[], log: ReadingLog): Chapter[] {
  return chapters.map(chapter => log[chapter.id] ? { ...chapter, ...log[chapter.id] } : chapter);
}

export function saveReadingLog(storage: Pick<Storage, "getItem" | "setItem">, userId: string, chapters: readonly Chapter[]): void {
  const marks = chapters.flatMap(({ id, openedAt, readAt }) =>
    openedAt ? [[id, readAt ? { openedAt, readAt } : { openedAt }] as const] : []);
  if (!marks.length) return;
  try {
    storage.setItem(keyFor(userId), JSON.stringify({ ...loadReadingLog(storage, userId), ...Object.fromEntries(marks) }));
  } catch (error) {
    console.warn("[readingLog] Reading marks could not be saved on this device:", error);
  }
}
