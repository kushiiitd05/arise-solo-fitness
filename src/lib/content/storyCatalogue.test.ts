import { describe, expect, it } from "vitest";
import { initialState } from "@/lib/gameReducer";
import {
  PUBLISHER_ARCHIVE_URL, REWARD_CHAPTERS, chapterSourceUrl, isVerifiedSourceUrl,
  rewardChapter, storyChapterUrl,
} from "./storyCatalogue";

describe("story catalogue", () => {
  it("resolves a working source for every reward chapter in the initial state", () => {
    expect(initialState.chapters.map(c => c.id)).toEqual(REWARD_CHAPTERS.map(c => c.id));
    for (const chapter of initialState.chapters) expect(chapterSourceUrl(chapter)).toBe(PUBLISHER_ARCHIVE_URL);
  });

  it("keeps story chapter, fitness arc and source URL as separate fields", () => {
    for (const entry of REWARD_CHAPTERS) {
      // No manhwa chapter or fitness arc mapping has been verified for these rewards.
      expect(entry.storyChapterNumber).toBeNull();
      expect(entry.fitnessArcId).toBeNull();
      expect(entry.sourceUrl).toBe(PUBLISHER_ARCHIVE_URL);
    }
    expect(rewardChapter("99")).toBeNull();
  });

  it("returns null instead of guessing a story chapter URL", () => {
    expect(storyChapterUrl(1)).toBe("https://comix.to/title/emqg8-solo-leveling/6673471-chapter-1");
    expect(storyChapterUrl(2)).toBeNull();
    expect(storyChapterUrl(150)).toBeNull();
    expect(storyChapterUrl(Number.NaN)).toBeNull();
  });

  it.each([
    "https://comix.to/title/emqg8-solo-leveling/chapter-2",
    "https://sololeveling.netmarble.com/en/secretfiles/0/2",
    "https://sololeveling.netmarble.com.evil.example/en/secretfiles/0/1",
    "https://evil.example/?u=comix.to",
    "javascript:alert(1)",
    "",
  ])("rejects unverified URL %s", url => {
    expect(isVerifiedSourceUrl(url)).toBe(false);
    expect(chapterSourceUrl({ id: "99", externalUrl: url })).toBeNull();
  });

  it("accepts a verified URL carried by an uncatalogued chapter", () => {
    expect(chapterSourceUrl({ id: "99", externalUrl: PUBLISHER_ARCHIVE_URL })).toBe(PUBLISHER_ARCHIVE_URL);
    expect(chapterSourceUrl({ id: "99" })).toBeNull();
  });
});
