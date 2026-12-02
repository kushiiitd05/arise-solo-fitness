/**
 * The only place the app learns where story content lives. A URL is listed only
 * when it was recorded from the source itself; nothing is derived from a chapter
 * number, so anything unlisted resolves to null.
 *
 * Reward chapters, story (manhwa) chapters and fitness arcs are separate
 * sequences. A mapping between them stays null until it has been verified.
 */

/** The publisher's general story archive. It is not a chapter-specific page. */
export const PUBLISHER_ARCHIVE_URL = "https://sololeveling.netmarble.com/en/secretfiles/0/1";

const STORY_CHAPTER_URLS: Readonly<Record<number, string>> = {
  0: "https://comix.to/title/emqg8-solo-leveling/6673409-chapter-0",
  1: "https://comix.to/title/emqg8-solo-leveling/6673471-chapter-1",
};

export interface RewardChapter {
  readonly id: string;
  readonly title: string;
  readonly rarity: "COMMON" | "RARE" | "EPIC" | "LEGENDARY";
  readonly storyChapterNumber: number | null;
  readonly fitnessArcId: string | null;
  readonly sourceUrl: string | null;
  readonly art: string;
  readonly note: string;
}

const unmapped = { storyChapterNumber: null, fitnessArcId: null, sourceUrl: PUBLISHER_ARCHIVE_URL } as const;

export const REWARD_CHAPTERS: readonly RewardChapter[] = [
  { ...unmapped, id: "1", title: "The Awakening", rarity: "COMMON", art: "/art/jinwoo-portrait.webp",
    note: "Every hunter begins somewhere. A daily training quest is the first step in your own progression." },
  { ...unmapped, id: "2", title: "The Double Dungeon", rarity: "RARE", art: "/art/dungeon-gate.webp",
    note: "A gate is a challenge waiting to be entered. Complete your quests, earn XP, and prepare for the next encounter." },
  { ...unmapped, id: "3", title: "Rebirth", rarity: "EPIC", art: "/art/jinwoo-full.webp",
    note: "Progress is built after the first attempt. Each logged session counts toward your next level." },
  { ...unmapped, id: "4", title: "Shadow Extraction", rarity: "LEGENDARY", art: "/art/beru.webp",
    note: "Boss encounters reward extraction tokens. Use them in cloud play to attempt a shadow extraction and grow your army." },
];

const VERIFIED_URLS: ReadonlySet<string> = new Set([PUBLISHER_ARCHIVE_URL, ...Object.values(STORY_CHAPTER_URLS)]);

export function isVerifiedSourceUrl(url: unknown): url is string {
  return typeof url === "string" && VERIFIED_URLS.has(url);
}

export function storyChapterUrl(chapterNumber: number): string | null {
  return STORY_CHAPTER_URLS[chapterNumber] ?? null;
}

export function rewardChapter(id: string): RewardChapter | null {
  return REWARD_CHAPTERS.find(entry => entry.id === id) ?? null;
}

/** Catalogued chapters use the catalogue; any other chapter must carry an allowlisted URL. */
export function chapterSourceUrl(chapter: { id: string; externalUrl?: string | null }): string | null {
  const entry = rewardChapter(chapter.id);
  if (entry) return entry.sourceUrl;
  return isVerifiedSourceUrl(chapter.externalUrl) ? chapter.externalUrl : null;
}
