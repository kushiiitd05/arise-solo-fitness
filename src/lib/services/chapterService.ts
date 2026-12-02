import { storyChapterUrl } from "@/lib/content/storyCatalogue";

export interface ManhwaChapter {
  id: string;
  chapter_number: number;
  title: string;
  external_url: string | null;
  unlocked: boolean;
}

export async function getUserChapters(userId: string, userLevel: number): Promise<ManhwaChapter[]> {
  if (!userId || userId === "local-user") return [];
  const maxVisibleChapter = Math.min(199, userLevel + 4);
  return Array.from({ length: maxVisibleChapter + 1 }, (_, i) => ({
    id: i.toString(),
    chapter_number: i,
    title: `Chapter ${i}`,
    external_url: storyChapterUrl(i),
    unlocked: i < userLevel,
  }));
}

export async function unlockNextChapter(userId: string, currentLevel: number) {
  if (!userId || userId === "local-user") return { success: false };
  return { success: true, chapterNumber: currentLevel };
}

/** Null when no verified URL is catalogued. */
export function getChapterUrl(chapterNumber: number): string | null {
  return storyChapterUrl(chapterNumber);
}

export async function getNextLockedChapter(userId: string, userLevel: number): Promise<ManhwaChapter | null> {
  if (!userId || userId === "local-user") return null;
  const chapters = await getUserChapters(userId, userLevel);
  return chapters.find(c => !c.unlocked) || null;
}
