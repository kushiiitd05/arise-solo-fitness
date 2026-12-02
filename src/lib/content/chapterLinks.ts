import { STORY_CHAPTER_COUNT } from "./storyCatalogue";

/** Hosts a private reading link may point to. Add a host here, never an address. */
export const ALLOWED_CHAPTER_LINK_HOSTS: readonly string[] = ["comix.to"];
export const MAX_CHAPTER_LINK_LENGTH = 300;
const MAX_ENTRIES = 1000;

export interface ChapterLink { readonly number: number; readonly url: string }

export function isAllowedChapterUrl(value: unknown): value is string {
  if (typeof value !== "string" || !value || value.length > MAX_CHAPTER_LINK_LENGTH || /\s/.test(value)) return false;
  try {
    const url = new URL(value);
    return url.protocol === "https:" && ALLOWED_CHAPTER_LINK_HOSTS.includes(url.hostname)
      && !url.username && !url.password && !url.port;
  } catch {
    return false;
  }
}

function parseEntry(value: unknown): ChapterLink | null {
  if (!value || typeof value !== "object") return null;
  const { number, url } = value as Record<string, unknown>;
  if (typeof number !== "number" || !Number.isInteger(number) || number < 1 || number > STORY_CHAPTER_COUNT) return null;
  return isAllowedChapterUrl(url) ? { number, url } : null;
}

/** Invalid entries are dropped; a chapter listed twice is ambiguous and gets no link. */
export function parseChapterLinks(value: unknown): ChapterLink[] {
  if (!Array.isArray(value) || value.length > MAX_ENTRIES) return [];
  const entries = value.flatMap(item => parseEntry(item) ?? []);
  const seen = entries.reduce((counts, { number }) => counts.set(number, (counts.get(number) ?? 0) + 1), new Map<number, number>());
  return entries.filter(entry => seen.get(entry.number) === 1).sort((a, b) => a.number - b.number);
}
