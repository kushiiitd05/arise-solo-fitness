"use client";

import Link from "next/link";
import { useGameDialog } from "./useGameDialog";

const COPY = {
  settings: { title: "Settings need a saved hunter", body: "Account and device settings apply to a signed-in hunter. The sandbox has no account to change." },
  rankings: { title: "Rankings need a saved hunter", body: "World rankings compare signed-in hunters. This fictional demo hunter is never ranked." },
  trial: { title: "Rank trials need a saved hunter", body: "Only a saved hunter can earn a rank. Your demo progress stays in this browser." },
} as const;

export type DemoNoticeKind = keyof typeof COPY;

/** Says why a cloud-only control is unavailable without navigating out of the sandbox. */
export default function DemoNotice({ kind, onClose }: { kind: DemoNoticeKind; onClose: () => void }) {
  const ref = useGameDialog(onClose);
  const { title, body } = COPY[kind];
  return (
    <div ref={ref} role="dialog" aria-modal="true" aria-label={title} className="fixed inset-0 z-[210] flex items-center justify-center p-4 bg-black/90">
      <div className="system-panel w-full max-w-md p-6">
        <h2 className="text-xl text-white font-bold mb-3">{title}</h2>
        <p className="text-sm text-slate-300 leading-relaxed mb-6">{body}</p>
        <div className="flex flex-wrap gap-3">
          <button onClick={onClose} className="min-h-[44px] px-5 rounded border border-white/20 text-sm text-white">Stay in demo</button>
          <Link href="/" className="min-h-[44px] px-5 rounded inline-flex items-center bg-[#8cd7ee] text-[#070b12] text-sm font-bold">Leave and sign in</Link>
        </div>
      </div>
    </div>
  );
}
