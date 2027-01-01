/**
 * obsConnectPrompt.ts — asks the Dock to show the "OBS is not connected" dialog.
 *
 * Send buttons call promptIfObsDisconnected(); DockObsConnectModal listens and shows the
 * dialog. Automatic work (a timer, a scene list loading by itself) must not interrupt the
 * operator, so a request only counts shortly after a real click or key press, and never
 * twice for the same one: closing the dialog keeps it closed until the next click.
 */

import { englishOf } from "../i18n/englishOf";
import { dockObsClient } from "./dockObsClient";

/** Long enough for a reconnect that is already under way, short enough to feel like a reply to the click. */
export const OBS_PROMPT_GRACE_MS = 600;
const GESTURE_WINDOW_MS = 10_000;

const listeners = new Set<() => void>();
let lastGestureAt = 0;
let handledGestureAt = 0;
let timer: ReturnType<typeof setTimeout> | null = null;

export function noteObsPromptGesture(): void {
  lastGestureAt = Date.now();
}

export function onObsConnectPrompt(listener: () => void): () => void {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}

/** Show the dialog now (the Dock menu's "Connect to OBS"). */
export function openObsConnectPrompt(): void {
  listeners.forEach((listener) => listener());
}

/** The operator closed the dialog: wait for their next click before showing it again. */
export function markObsConnectPromptClosed(): void {
  handledGestureAt = Date.now();
}

/** Call from anything the operator clicks that needs OBS. Does nothing while OBS is connected. */
export function promptIfObsDisconnected(): void {
  if (dockObsClient.isConnected || timer) return;
  if (lastGestureAt <= handledGestureAt || Date.now() - lastGestureAt > GESTURE_WINDOW_MS) return;
  timer = setTimeout(() => {
    timer = null;
    if (!dockObsClient.isConnected) openObsConnectPrompt();
  }, OBS_PROMPT_GRACE_MS);
}

/** "OBS isn't connected" errors: the dialog explains these, so tabs don't repeat them in an error bar. */
export function isObsDisconnectedError(message: string | null | undefined): boolean {
  return /not connected to obs|obs is not connected|obs connection (failed|timed out)/i.test(englishOf(message ?? ""));
}
