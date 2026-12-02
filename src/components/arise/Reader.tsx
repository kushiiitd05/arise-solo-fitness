"use client";

import { Check, ExternalLink, Lock, X } from "lucide-react";
import { motion, useReducedMotion } from "framer-motion";
import { useGameDialog } from "./useGameDialog";
import type { Chapter } from "@/lib/gameReducer";
import { isAllowedChapterUrl } from "@/lib/content/chapterLinks";
import { rewardChapter } from "@/lib/content/storyCatalogue";
import { chapterStatus } from "@/lib/content/readingLog";
import type { ChapterLinks } from "@/lib/content/useChapterLinks";

interface ReaderProps {
  chapter: Chapter;
  sourceUrl: string | null;
  linkStatus: ChapterLinks["status"];
  onClose: () => void;
  onOpen: () => void;
  onMarkRead: () => void;
}

const pending: Record<ChapterLinks["status"], (id: string) => string> = {
  loading: () => "Checking for a linked source…",
  error: () => "Reading links could not be loaded. Close and reopen to retry.",
  ready: id => `No source linked for chapter ${id}.`,
};

export default function Reader({ chapter, sourceUrl, linkStatus, onClose, onOpen, onMarkRead }: ReaderProps) {
  const ref = useGameDialog(onClose);
  const reduced = useReducedMotion();
  const entry = rewardChapter(chapter.id);
  const url = chapter.unlocked && isAllowedChapterUrl(sourceUrl) ? sourceUrl : null;

  return (
    <motion.div className={`archive-overlay${entry?.art ? "" : " archive-overlay-plain"}`} ref={ref} role="dialog" aria-modal="true" aria-label="Hunter archive" initial={reduced ? false : { opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
      <button className="archive-close" aria-label="Close hunter archive" onClick={onClose}><X size={23} /></button>
      {entry?.art && <div className="archive-art" role="img" aria-label={entry.title} style={{ backgroundImage: `url('${entry.art}')` }} />}
      <article>
        <span>Chapter {chapter.id} · {chapterStatus(chapter)}</span>
        <h2>{entry?.title ?? chapter.title}</h2>
        {!chapter.unlocked ? (
          <p><Lock size={20} /> Clear a daily plan or claim a boss raid to unlock this chapter.</p>
        ) : (
          <>
            {entry?.note && <p>{entry.note}</p>}
            {url ? (
              <a href={url} target="_blank" rel="noopener noreferrer" onClick={onOpen} onAuxClick={event => { if (event.button === 1) onOpen(); }}>Open chapter {chapter.id} source <ExternalLink size={17} /></a>
            ) : <p role="status">{pending[linkStatus](chapter.id)}</p>}
            {(url || chapter.openedAt) && (
              <button className="archive-mark" disabled={!chapter.openedAt || Boolean(chapter.readAt)} onClick={onMarkRead}>
                {chapter.readAt ? <><Check size={16} /> Marked as read</> : "Mark as read"}
              </button>
            )}
            <small>{url
              ? "The link opens the source saved for this chapter. ARISE cannot see what you read there, so mark it yourself. Reading marks stay on this device."
              : "This chapter stays earned. ARISE never guesses a reading address."}</small>
          </>
        )}
      </article>
    </motion.div>
  );
}
