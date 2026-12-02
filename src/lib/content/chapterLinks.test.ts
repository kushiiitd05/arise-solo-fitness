import { describe, expect, it } from "vitest";
import { MAX_CHAPTER_LINK_LENGTH, isAllowedChapterUrl, parseChapterLinks } from "./chapterLinks";

// Made-up addresses. Real reading links are private and never appear in the repository.
const fixture = (n: number) => `https://comix.to/title/made-up-fixture/chapter-${n}`;

describe("chapter link validation", () => {
  it("accepts an https address on an allowlisted host", () => {
    expect(isAllowedChapterUrl(fixture(7))).toBe(true);
  });

  it.each([
    "http://comix.to/title/made-up-fixture/chapter-1",
    "https://evil.example/title/made-up-fixture",
    "https://comix.to.evil.example/title/x",
    "https://sub.comix.to/title/x",
    "https://user:secret@comix.to/title/x",
    "https://comix.to:8443/title/x",
    "https://comix.to/title/with space",
    " https://comix.to/title/x",
    "javascript:alert(1)",
    `https://comix.to/${"a".repeat(MAX_CHAPTER_LINK_LENGTH)}`,
    "",
    "not a url",
  ])("rejects %s", url => {
    expect(isAllowedChapterUrl(url)).toBe(false);
  });

  it.each([null, undefined, 4, {}])("rejects the non-string %s", value => {
    expect(isAllowedChapterUrl(value)).toBe(false);
  });

  it("keeps only well-formed entries for chapters 1 to 200, in order", () => {
    const parsed = parseChapterLinks([
      { number: 200, url: fixture(200) },
      { number: 1, url: fixture(1), extra: "dropped" },
      { number: 0, url: fixture(0) },
      { number: 201, url: fixture(201) },
      { number: 2.5, url: fixture(2) },
      { number: "3", url: fixture(3) },
      { number: 4, url: "http://comix.to/insecure" },
      null, "chapter", [],
    ]);
    expect(parsed).toEqual([{ number: 1, url: fixture(1) }, { number: 200, url: fixture(200) }]);
  });

  it("drops a chapter listed twice rather than choosing between addresses", () => {
    expect(parseChapterLinks([{ number: 5, url: fixture(5) }, { number: 5, url: fixture(6) }, { number: 6, url: fixture(6) }]))
      .toEqual([{ number: 6, url: fixture(6) }]);
  });

  it.each([null, {}, "x", 3])("returns nothing when the list is %s", value => {
    expect(parseChapterLinks(value)).toEqual([]);
  });

  it("refuses an oversized list outright", () => {
    expect(parseChapterLinks(Array.from({ length: 1001 }, () => ({ number: 1, url: fixture(1) })))).toEqual([]);
  });
});
