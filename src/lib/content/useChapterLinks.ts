"use client";

import { useEffect, useState } from "react";
import { parseChapterLinks } from "./chapterLinks";

export interface ChapterLinks {
  readonly status: "loading" | "ready" | "error";
  /** Null when this chapter has no linked source. */
  readonly urlFor: (chapterId: string) => string | null;
}

async function requestLinks(): Promise<ReadonlyMap<string, string>> {
  const response = await fetch("/api/chapter-links", { cache: "no-store" });
  if (!response.ok) throw new Error(`Reading links request failed (${response.status})`);
  const body: unknown = await response.json();
  const entries = parseChapterLinks((body as { chapters?: unknown } | null)?.chapters);
  return new Map(entries.map(({ number, url }) => [String(number), url]));
}

/** Requests nothing until `wanted`. A failed request is retried the next time it is wanted. */
export function useChapterLinks(wanted: boolean): ChapterLinks {
  const [result, setResult] = useState<ReadonlyMap<string, string> | "error" | null>(null);
  const links = result === "error" ? null : result;
  const loaded = links !== null;
  useEffect(() => {
    if (!wanted || loaded) return;
    let active = true;
    requestLinks().then(
      next => { if (active) setResult(next); },
      error => {
        console.warn("[chapterLinks] Reading links could not be loaded:", error);
        if (active) setResult("error");
      },
    );
    return () => { active = false; };
  }, [wanted, loaded]);
  return {
    status: loaded ? "ready" : result === "error" ? "error" : "loading",
    urlFor: chapterId => links?.get(chapterId) ?? null,
  };
}
