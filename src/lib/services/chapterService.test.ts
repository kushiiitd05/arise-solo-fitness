import { describe, expect, it } from "vitest";
import { getChapterUrl, getUserChapters } from "./chapterService";

describe("chapterService", () => {
  it("never fabricates a chapter URL", async () => {
    expect(getChapterUrl(7)).toBeNull();
    const chapters = await getUserChapters("hunter", 4);
    expect(chapters[1].external_url).toBe("https://comix.to/title/emqg8-solo-leveling/6673471-chapter-1");
    expect(chapters.slice(2).every(chapter => chapter.external_url === null)).toBe(true);
  });
});
