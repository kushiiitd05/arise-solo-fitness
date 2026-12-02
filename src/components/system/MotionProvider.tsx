"use client";

import React from "react";
import { MotionConfig } from "framer-motion";

/** Framer animations follow the operating system's reduced-motion preference. */
export default function MotionProvider({ children }: { children: React.ReactNode }) {
  return <MotionConfig reducedMotion="user">{children}</MotionConfig>;
}
