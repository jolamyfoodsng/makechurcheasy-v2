/**
 * useDialogFocus — the keyboard behaviour every dialog shares: Escape only reaches the dialog on
 * top, Tab stays inside it, and closing it puts focus back where it was.
 * Used by ModalDialog (confirms, notices) and LargeDialog (editors, pickers, previews).
 */
import { useEffect, useId, useRef } from "react";
import type { KeyboardEvent as ReactKeyboardEvent } from "react";

/** Open dialogs, oldest first: Escape only reaches the one on top. */
const openDialogs: string[] = [];

const FOCUSABLE = 'button:not(:disabled), a[href], input:not(:disabled), select:not(:disabled), textarea:not(:disabled), [tabindex]:not([tabindex="-1"])';

export function useDialogFocus({ open, blocking, onEscape }: {
  open: boolean;
  /** False for a notice that doesn't take over the window. */
  blocking: boolean;
  onEscape?: () => void;
}) {
  const dialogId = useId();
  const hasEscape = Boolean(onEscape);
  const onEscapeRef = useRef(onEscape);
  onEscapeRef.current = onEscape;

  const backdropRef = useRef<HTMLDivElement>(null);
  const cardRef = useRef<HTMLElement | null>(null);

  // Remember what had focus before the dialog (and any autoFocus inside it) takes over.
  const wasOpenRef = useRef(false);
  const returnFocusRef = useRef<HTMLElement | null>(null);
  if (open && !wasOpenRef.current && typeof document !== "undefined") {
    returnFocusRef.current = document.activeElement as HTMLElement | null;
  }
  wasOpenRef.current = open;

  useEffect(() => {
    if (!open || !blocking) return;
    openDialogs.push(dialogId);
    if (!backdropRef.current?.contains(document.activeElement)) cardRef.current?.focus({ preventScroll: true });
    // The buttons stick to the bottom, so focusing one must not scroll a tall dialog past its start.
    if (cardRef.current && document.activeElement?.closest(".mce-modal__actions")) cardRef.current.scrollTop = 0;
    return () => {
      openDialogs.splice(openDialogs.lastIndexOf(dialogId), 1);
      const target = returnFocusRef.current;
      window.setTimeout(() => {
        const focusIsFree = !document.activeElement || document.activeElement === document.body;
        if (!backdropRef.current && focusIsFree && target?.isConnected) target.focus({ preventScroll: true });
      }, 0);
    };
  }, [open, blocking, dialogId]);

  useEffect(() => {
    if (!open || !hasEscape) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      if (blocking && openDialogs[openDialogs.length - 1] !== dialogId) return;
      onEscapeRef.current?.();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, hasEscape, blocking, dialogId]);

  // Focus can end up on nothing (a click on the backdrop): Tab brings it back to the top dialog.
  useEffect(() => {
    if (!open || !blocking) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== "Tab" || document.activeElement !== document.body) return;
      if (openDialogs[openDialogs.length - 1] !== dialogId) return;
      event.preventDefault();
      cardRef.current?.focus({ preventScroll: true });
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, blocking, dialogId]);

  // Tab stays inside the dialog.
  const keepFocusInside = (event: ReactKeyboardEvent) => {
    const card = cardRef.current;
    if (event.key !== "Tab" || !blocking || !card?.contains(event.target as Node)) return;
    const items = Array.from(card.querySelectorAll<HTMLElement>(FOCUSABLE)).filter((el) => el.getClientRects().length > 0);
    if (items.length === 0) {
      event.preventDefault();
      return;
    }
    const active = document.activeElement;
    const edge = event.shiftKey ? items[0] : items[items.length - 1];
    if (active !== edge && !(event.shiftKey && active === card)) return;
    event.preventDefault();
    (event.shiftKey ? items[items.length - 1] : items[0]).focus();
  };

  return { backdropRef, cardRef, keepFocusInside };
}
