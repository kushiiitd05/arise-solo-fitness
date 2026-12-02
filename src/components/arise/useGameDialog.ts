"use client";

import { useEffect, useRef } from "react";

const FOCUSABLE = 'button:not(:disabled), a[href], input:not(:disabled), select:not(:disabled), textarea:not(:disabled), [tabindex="0"]';

/** Keep keyboard users inside an open game modal and restore their launch control. */
export function useGameDialog(onClose: () => void, canClose = true) {
  const dialogRef = useRef<HTMLDivElement>(null);
  const controls = useRef({ onClose, canClose });
  useEffect(() => { controls.current = { onClose, canClose }; }, [onClose, canClose]);
  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    const previous = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    if (!dialog.hasAttribute("tabindex")) dialog.setAttribute("tabindex", "-1");
    const focusables = () => Array.from(dialog.querySelectorAll<HTMLElement>(FOCUSABLE))
      .filter(element => element.getClientRects().length > 0);
    (focusables()[0] ?? dialog).focus({ preventScroll: true });
    // A content swap or a newly disabled control drops focus to <body>, outside
    // the key handler. Park it on the container so no control captures game keys.
    const observer = new MutationObserver(() => {
      const active = document.activeElement;
      const dropped = !active || active === document.body || (dialog.contains(active) && active.matches(":disabled"));
      if (dropped) dialog.focus({ preventScroll: true });
    });
    observer.observe(dialog, { childList: true, subtree: true, attributes: true, attributeFilter: ["disabled"] });
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape" && controls.current.canClose) {
        event.preventDefault();
        controls.current.onClose();
      }
      if (event.key !== "Tab") return;
      const items = focusables();
      if (!items.length) { event.preventDefault(); dialog.focus(); return; }
      const first = items[0], last = items[items.length - 1];
      const outside = document.activeElement === dialog || !dialog.contains(document.activeElement);
      if (event.shiftKey && (document.activeElement === first || outside)) {
        event.preventDefault(); last.focus();
      } else if (!event.shiftKey && (document.activeElement === last || !dialog.contains(document.activeElement))) {
        event.preventDefault(); first.focus();
      }
    };
    dialog.addEventListener("keydown", onKeyDown);
    return () => {
      observer.disconnect();
      dialog.removeEventListener("keydown", onKeyDown);
      if (previous?.isConnected) previous.focus();
    };
  }, []);
  return dialogRef;
}
