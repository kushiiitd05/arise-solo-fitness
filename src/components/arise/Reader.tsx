"use client";

import { Check, ExternalLink, Lock, X } from "lucide-react";
import { motion, useReducedMotion } from "framer-motion";
import { useGameDialog } from "./useGameDialog";
import type { Chapter } from "@/lib/gameReducer";
import { chapterSourceUrl, rewardChapter } from "@/lib/content/storyCatalogue";
import { chapterStatus } from "@/lib/content/readingLog";

interface ReaderProps {
  chapter: Chapter;
  onClose: () => void;
  onOpen: () => void;
  onMarkRead: () => void;
}

export default function Reader({ chapter, onClose, onOpen, onMarkRead }: ReaderProps) {
  const ref = useGameDialog(onClose);
  const reduced = useReducedMotion();
  const entry = rewardChapter(chapter.id);
  const url = chapterSourceUrl(chapter);

  return (
    <motion.div className="archive-overlay" ref={ref} role="dialog" aria-modal="true" aria-label="Hunter archive" initial={reduced ? false : { opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
      <button className="archive-close" aria-label="Close hunter archive" onClick={onClose}><X size={23} /></button>
      {entry && <div className="archive-art" role="img" aria-label={entry.title} style={{ backgroundImage: `url('${entry.art}')` }} />}
      <article>
        <span>Chapter reward {chapter.id} · {chapterStatus(chapter)}</span>
        <h2>{entry?.title ?? chapter.title}</h2>
        {!chapter.unlocked ? (
          <p><Lock size={20} /> Continue your training to unlock this archive.</p>
        ) : (
          <>
            {entry && <p>{entry.note}</p>}
            {url ? (
              <>
                <a href={url} target="_blank" rel="noopener noreferrer" onClick={onOpen} onAuxClick={event => { if (event.button === 1) onOpen(); }}>Open the publisher archive <ExternalLink size={17} /></a>
                <button className="archive-mark" disabled={!chapter.openedAt || Boolean(chapter.readAt)} onClick={onMarkRead}>
                  {chapter.readAt ? <><Check size={16} /> Marked as read</> : "Mark as read"}
                </button>
                <small>Fitness progression notes with official promotional artwork. The link opens the publisher&apos;s general story archive, not a specific chapter. ARISE cannot see what you read there, so mark it yourself. Reading marks stay on this device.</small>
              </>
            ) : (
              <small>No verified source is catalogued for this chapter yet.</small>
            )}
          </>
        )}
      </article>
    </motion.div>
  );
}
