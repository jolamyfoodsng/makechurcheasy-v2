/**
 * multistreamHistory.ts — one row per service, from the time records the app sends while live.
 *
 * A dropped connection splits a service into several records, so records from the same computer
 * less than ten minutes apart are shown as one stream. Durations are the counted time, so the
 * rows add up to the hours used.
 */

export interface StreamRecord {
  deviceId?: string;
  startedAt: Date | string;
  endedAt?: Date | string | null;
  lastHeartbeat?: Date | string | null;
  usedSeconds?: number;
  status?: string;
  channels?: { name?: string; platform?: string }[];
}

export interface StreamHistoryRow {
  startedAt: string;
  endedAt: string;
  usedSeconds: number;
  platforms: string[];
  live: boolean;
}

const SAME_STREAM_GAP_MS = 10 * 60_000;
/** Matches the usage route: with no report for this long, a stream is over. */
const STALE_MS = 90_000;

export function buildStreamHistory(records: StreamRecord[], now = new Date()): StreamHistoryRow[] {
  const open = new Map<string, { start: number; end: number; used: number; platforms: string[]; live: boolean }>();
  const rows: { start: number; end: number; used: number; platforms: string[]; live: boolean }[] = [];
  const sorted = [...records].sort((a, b) => +new Date(a.startedAt) - +new Date(b.startedAt));

  for (const record of sorted) {
    const start = +new Date(record.startedAt);
    const end = Math.max(start, +new Date(record.endedAt || record.lastHeartbeat || record.startedAt));
    const used = Math.max(0, Math.round(Number(record.usedSeconds) || 0));
    const live = record.status === "active" && now.getTime() - end <= STALE_MS;
    const platforms = (record.channels || []).map((channel) => String(channel?.platform || "other"));
    const device = record.deviceId || "";
    let row = open.get(device);
    if (!row || start - row.end > SAME_STREAM_GAP_MS) {
      row = { start, end, used: 0, platforms: [], live: false };
      open.set(device, row);
      rows.push(row);
    }
    row.end = Math.max(row.end, end);
    row.used += used;
    row.live = live;
    for (const platform of platforms) if (!row.platforms.includes(platform)) row.platforms.push(platform);
  }

  return rows
    .filter((row) => row.live || row.used > 0)
    .sort((a, b) => b.start - a.start)
    .map((row) => ({
      startedAt: new Date(row.start).toISOString(),
      endedAt: new Date(row.end).toISOString(),
      usedSeconds: row.used,
      platforms: row.platforms,
      live: row.live,
    }));
}
