/**
 * verseAiLog.ts - keeps the Verse AI diagnostic lines on disk.
 *
 * lmDockService already records why a listening session stopped, restarted or was
 * flagged by a watchdog, but only in memory (the last 200 lines), so a restart lost
 * the reason. This writes the same lines to one file per day in
 * Documents/MakeChurchEasy/verse-ai-logs so support can read them after the fact.
 * The newest 7 files are kept. Writing never throws and never blocks listening.
 */

import { hasTauriInvoke } from "./tauriSafe";

const KEEP_FILES = 7;
const FILE_PREFIX = "verse-ai-";

let dirPromise: Promise<string | null> | null = null;
let chain: Promise<void> = Promise.resolve();
let pruned = false;

const hasTauri = hasTauriInvoke;

async function getDir(): Promise<string | null> {
  if (!hasTauri()) return null;
  dirPromise ??= (async () => {
    try {
      const [{ homeDir, join }, { mkdir }] = await Promise.all([
        import("@tauri-apps/api/path"),
        import("@tauri-apps/plugin-fs"),
      ]);
      const dir = await join(await homeDir(), "Documents", "MakeChurchEasy", "verse-ai-logs");
      await mkdir(dir, { recursive: true });
      return dir;
    } catch {
      return null;
    }
  })();
  return dirPromise;
}

async function prune(dir: string): Promise<void> {
  try {
    const { readDir, remove } = await import("@tauri-apps/plugin-fs");
    const { join } = await import("@tauri-apps/api/path");
    const names = (await readDir(dir))
      .map((entry) => entry.name)
      .filter((name): name is string => Boolean(name) && name.startsWith(FILE_PREFIX) && name.endsWith(".log"))
      .sort();
    for (const name of names.slice(0, Math.max(0, names.length - KEEP_FILES))) {
      await remove(await join(dir, name)).catch(() => undefined);
    }
  } catch {
    /* old logs just stay */
  }
}

/** Appends one already-formatted line to today's Verse AI log. */
export function writeVerseAiLogLine(line: string): void {
  if (!hasTauri()) return;
  chain = chain.then(async () => {
    try {
      const dir = await getDir();
      if (!dir) return;
      const [{ writeTextFile }, { join }] = await Promise.all([
        import("@tauri-apps/plugin-fs"),
        import("@tauri-apps/api/path"),
      ]);
      const day = new Date().toISOString().slice(0, 10);
      await writeTextFile(await join(dir, `${FILE_PREFIX}${day}.log`), `${line}\n`, { append: true });
      if (!pruned) {
        pruned = true;
        await prune(dir);
      }
    } catch {
      /* logging must never get in the way of listening */
    }
  });
}

/** The folder the logs are in, for the "Open logs folder" action. Null outside the desktop app. */
export async function getVerseAiLogDir(): Promise<string | null> {
  return getDir();
}
