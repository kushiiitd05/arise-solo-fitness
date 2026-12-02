"use client";

import React, { useEffect, useRef } from "react";
import { motion, AnimatePresence } from "framer-motion";
import type { Notification } from "@/lib/gameReducer";
import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";
import { Bell, Zap, Ghost, AlertTriangle, X } from "lucide-react";

function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

const DISMISS_DURATIONS: Record<string, number> = {
  QUEST:       4000,
  WORKOUT:     4500,
  REWARD:      5000,
  SHADOW:      5000,
  CHAPTER:     6500,
  GUILD:       5000,
  PVP:         5000,
  ACHIEVEMENT: 5000,
  INFO:        5000,
  SYSTEM:      5000,
  LEVELUP:     7000,
};

function NotifItem({ n, onDismiss }: { n: Notification; onDismiss: (id: string) => void }) {
  const isUrgent = n.title.includes("URGENT") || n.title.includes("PENALTY");
  const duration = isUrgent ? null : (DISMISS_DURATIONS[n.type] ?? 5000);

  const dismissRef = useRef(onDismiss);
  useEffect(() => { dismissRef.current = onDismiss; }, [onDismiss]);

  useEffect(() => {
    if (!duration) return; // URGENT: no auto-dismiss
    const t = setTimeout(() => dismissRef.current(n.id), duration);
    return () => clearTimeout(t);
  }, [n.id, duration]);

  const isLevelUp = n.type === "LEVELUP" || n.title.includes("LEVEL");
  const isShadow = n.type === "SHADOW" || n.type === "CHAPTER";

  const accentColor = isLevelUp ? "#06B6D4" : isShadow ? "#7C3AED" : isUrgent ? "#EF4444" : "#E2E8F0";
  const Icon = isLevelUp ? Zap : isShadow ? Ghost : isUrgent ? AlertTriangle : Bell;

  return (
    <motion.div
      initial={{ opacity: 0, y: -20, scale: 0.95 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      exit={{ opacity: 0, scale: 0.98, transition: { duration: 0.2 } }}
      role={isUrgent ? "alert" : undefined}
      className="pointer-events-auto relative cursor-pointer w-[calc(100vw-2rem)] max-w-[400px]"
      // The toast sits outside any open dialog; clicking it must not move focus.
      onMouseDown={event => event.preventDefault()}
      onClick={() => onDismiss(n.id)}
    >
      <div className={cn(
        "system-panel p-4 border-l-4",
        isUrgent ? "border-[#EF4444]" : isLevelUp ? "border-[#06B6D4]" : "border-[#7C3AED]"
      )}>
        <div className="flex items-start gap-3">
          <div className="w-9 h-9 shrink-0 flex items-center justify-center border border-white/10" style={{ color: accentColor }}>
            <Icon size={18} aria-hidden />
          </div>

          <div className="flex-1 min-w-0">
            <h4 className="font-title font-black text-[#E2E8F0] text-sm tracking-wide uppercase mb-1">{n.title}</h4>
            <p className="text-xs text-slate-300 leading-relaxed">{n.body}</p>
          </div>

          <button
            type="button"
            aria-label={`Dismiss notification: ${n.title}`}
            onClick={event => { event.stopPropagation(); onDismiss(n.id); }}
            className="shrink-0 -mt-2 -mr-2 w-11 h-11 flex items-center justify-center text-slate-300 hover:text-white"
          >
            <X size={16} />
          </button>
        </div>

        {/* Progress bar for auto-dismiss */}
        {!isUrgent && (
          <motion.div
            initial={{ scaleX: 1 }}
            animate={{ scaleX: 0 }}
            transition={{ duration: (duration ?? 5000) / 1000, ease: "linear" }}
            style={{ transformOrigin: "left", backgroundColor: accentColor }}
            className="absolute bottom-0 left-0 right-0 h-[2px] opacity-60"
          />
        )}
      </div>
    </motion.div>
  );
}

export default function SystemNotification({
  notifications,
  onDismiss,
}: {
  notifications: Notification[];
  onDismiss: (id: string) => void;
}) {
  return (
    // Always mounted so screen readers observe it before a toast arrives. It stacks
    // above every game dialog and takeover.
    <div
      role="region"
      aria-label="System notifications"
      aria-live="polite"
      aria-atomic="false"
      className="fixed top-4 left-1/2 -translate-x-1/2 z-[1100] space-y-3 pointer-events-none flex flex-col items-center"
    >
      <AnimatePresence>
        {notifications.slice(0, 3).map((n) => (
          <NotifItem key={n.id} n={n} onDismiss={onDismiss} />
        ))}
      </AnimatePresence>
    </div>
  );
}
