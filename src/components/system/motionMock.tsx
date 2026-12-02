import React from "react";

const MOTION_ONLY = ["initial", "animate", "exit", "transition", "whileHover", "whileTap", "layout", "layoutId", "variants"];

/** Test double for framer-motion: renders plain elements with no animation timing. */
export function motionMock() {
  const cache = new Map<string, React.ElementType>();
  const motion = new Proxy({}, {
    get: (_, tag: string) => {
      if (!cache.has(tag)) cache.set(tag, React.forwardRef<HTMLElement, Record<string, unknown>>(function Motion(props, ref) {
        const rest = Object.fromEntries(Object.entries(props).filter(([key]) => !MOTION_ONLY.includes(key)));
        return React.createElement(tag, { ...rest, ref });
      }));
      return cache.get(tag);
    },
  });
  const passthrough = ({ children }: { children?: React.ReactNode }) => <>{children}</>;
  return { motion, AnimatePresence: passthrough, MotionConfig: passthrough, useReducedMotion: () => true };
}
