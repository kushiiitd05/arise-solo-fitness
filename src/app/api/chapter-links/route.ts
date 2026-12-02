import { readFile } from "node:fs/promises";
import path from "node:path";
import { NextResponse } from "next/server";
import { parseChapterLinks, type ChapterLink } from "@/lib/content/chapterLinks";

/** Read at request time so the opt-in flag and the file are never baked into a build. */
export const dynamic = "force-dynamic";

const MAX_FILE_LENGTH = 256_000;
const SCHEMA = 1;

async function readPrivateLinks(): Promise<ChapterLink[]> {
  try {
    const raw = await readFile(path.join(process.cwd(), "private", "chapter-links.json"), "utf8");
    if (raw.length > MAX_FILE_LENGTH) throw new Error("oversized");
    const parsed = JSON.parse(raw) as { schema?: unknown; chapters?: unknown } | null;
    if (parsed?.schema !== SCHEMA) throw new Error("schema");
    return parseChapterLinks(parsed.chapters);
  } catch (error) {
    // A missing file is normal. Error messages can quote paths or contents, so only a code is logged.
    const code = (error as NodeJS.ErrnoException).code;
    if (code !== "ENOENT") console.warn(`[chapter-links] Private links are unreadable or invalid (${code ?? "INVALID"}).`);
    return [];
  }
}

/** Operator opt-in for a local install. Without it the file is never touched. */
export async function GET() {
  const chapters = process.env.ARISE_PRIVATE_LINKS === "1" ? await readPrivateLinks() : [];
  return NextResponse.json({ chapters }, { headers: { "Cache-Control": "private, no-store" } });
}
