/**
 * Reward N unlocks story chapter N. The repository holds no reading address:
 * links are operator-private and arrive at runtime (see chapterLinks.ts).
 */
export const STORY_CHAPTER_COUNT = 200;

export interface RewardChapter {
  readonly id: string;
  readonly number: number;
  readonly title: string;
  readonly rarity?: "COMMON" | "RARE" | "EPIC" | "LEGENDARY";
  /** Reward art and fitness note exist only for the first four rewards. */
  readonly art: string | null;
  readonly note: string | null;
}

const FEATURED: readonly Omit<RewardChapter, "id" | "number">[] = [
  { title: "The Awakening", rarity: "COMMON", art: "/art/jinwoo-portrait.webp",
    note: "Every hunter begins somewhere. A daily training quest is the first step in your own progression." },
  { title: "The Double Dungeon", rarity: "RARE", art: "/art/dungeon-gate.webp",
    note: "A gate is a challenge waiting to be entered. Complete your quests, earn XP, and prepare for the next encounter." },
  { title: "Rebirth", rarity: "EPIC", art: "/art/jinwoo-full.webp",
    note: "Progress is built after the first attempt. Each logged session counts toward your next level." },
  { title: "Shadow Extraction", rarity: "LEGENDARY", art: "/art/beru.webp",
    note: "Boss encounters reward extraction tokens. Use them in cloud play to attempt a shadow extraction and grow your army." },
];

export const REWARD_CHAPTERS: readonly RewardChapter[] = Array.from({ length: STORY_CHAPTER_COUNT }, (_, index) => {
  const number = index + 1;
  return { id: String(number), number, ...(FEATURED[index] ?? { title: `Story chapter ${number}`, art: null, note: null }) };
});

const BY_ID: ReadonlyMap<string, RewardChapter> = new Map(REWARD_CHAPTERS.map(chapter => [chapter.id, chapter]));

export function rewardChapter(id: string): RewardChapter | null {
  return BY_ID.get(id) ?? null;
}
