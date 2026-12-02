"use client";
import React, { useEffect } from "react";
import { motion } from "framer-motion";
import { STORY_CHAPTER_COUNT } from "@/lib/content/storyCatalogue";
import { useGameDialog } from "./useGameDialog";

interface ChapterUnlockCeremonyProps {
  chapterTitle: string;
  chapterNumber: number; // 1-based display number
  onDismiss: () => void;
  /** Hands over to the reader, which loads the chapter's source if one is linked. */
  onRead: () => void;
  dispatch: React.Dispatch<any>;
}

export default function ChapterUnlockCeremony({
  chapterTitle,
  chapterNumber,
  onDismiss,
  onRead,
  dispatch,
}: ChapterUnlockCeremonyProps) {
  const dialogRef = useGameDialog(onDismiss);
  // Fire CHAPTER notification once on mount
  useEffect(() => {
    dispatch({
      type: "ADD_NOTIFICATION",
      payload: {
        type: "CHAPTER",
        title: `CHAPTER UNLOCKED: ${chapterTitle}`,
        body: `Chapter ${chapterNumber} earned. Find it in your reward log.`,
        icon: "📖",
      },
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []); // fires once on mount

  return (
    <motion.div
      ref={dialogRef}
      tabIndex={-1}
      role="dialog"
      aria-modal="true"
      aria-label="Chapter unlocked"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      transition={{ duration: 0.4 }}
      className="fixed inset-0 z-[200] bg-[#030308] flex flex-col items-center justify-center p-8"
      style={{
        background: `radial-gradient(ellipse at center, rgba(6,182,212,0.08), #030308 70%)`,
      }}
    >
      {/* Header */}
      <motion.div
        initial={{ opacity: 0, y: -20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.4, delay: 0.2 }}
        className="mb-12 text-center"
      >
        <div className="font-orbitron text-[28px] font-black tracking-[0.25em] uppercase text-[#06B6D4]">
          CHAPTER UNLOCKED
        </div>
      </motion.div>

      {/* Chapter reveal card */}
      <motion.div
        initial={{ scale: 0.3, opacity: 0 }}
        animate={{ scale: 1, opacity: 1 }}
        transition={{ type: "spring", stiffness: 200, damping: 15, delay: 0.5 }}
        className="system-panel mb-10 p-8 w-full max-w-sm text-center"
        style={{ borderColor: "rgba(6,182,212,0.4)" }}
      >
        <div className="font-mono text-[10px] text-[#94A3B8] tracking-widest uppercase mb-2">
          {`CHAPTER ${chapterNumber} / ${STORY_CHAPTER_COUNT}`}
        </div>
        <div className="font-orbitron text-[20px] font-black text-[#E2E8F0] uppercase mt-2">
          {chapterTitle}
        </div>
      </motion.div>

      <motion.button
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        transition={{ duration: 0.4, delay: 0.9 }}
        onClick={onRead}
        className="min-h-[44px] mb-6 font-mono text-[11px] text-[#06B6D4] tracking-widest uppercase underline underline-offset-4"
      >
        View in reader
      </motion.button>

      {/* Dismiss button */}
      <motion.button
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        transition={{ duration: 0.3, delay: 1.2 }}
        onClick={onDismiss}
        className="min-h-[44px] px-8 border font-orbitron text-[12px] font-black tracking-[0.25em] uppercase transition-all hover:bg-[#06B6D4]/10"
        style={{ borderColor: "#06B6D4", color: "#06B6D4" }}
      >
        ACKNOWLEDGE CHAPTER
      </motion.button>
    </motion.div>
  );
}
