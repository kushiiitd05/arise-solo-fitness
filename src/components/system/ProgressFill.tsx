"use client";

import React from "react";
import { motion } from "framer-motion";

/** A progress bar fill that animates with transform only, so it never triggers layout. */
export function ProgressFill({ percent, className = "", style, duration = 0.8 }: {
  percent: number; className?: string; style?: React.CSSProperties; duration?: number;
}) {
  const ratio = Number.isFinite(percent) ? Math.max(0, Math.min(100, percent)) / 100 : 0;
  return (
    <motion.div
      data-progress-fill={ratio}
      initial={{ scaleX: 0 }}
      animate={{ scaleX: ratio }}
      transition={{ duration, ease: "easeOut" }}
      className={`h-full w-full ${className}`}
      style={{ ...style, transformOrigin: "left" }}
    />
  );
}
