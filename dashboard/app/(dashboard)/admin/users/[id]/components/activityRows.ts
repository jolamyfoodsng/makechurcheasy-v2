import { formatEventName, type UserDetail } from "../types";

export type ActivityEvent = NonNullable<UserDetail["activity"]>[number];

export interface ActivityRow {
  key: string;
  title: string;
  detail: string;
  tone: NonNullable<ActivityEvent["tone"]>;
  /** Newest time of the group. */
  timestamp: string | null;
  /** How many of the same thing happened in a row. */
  count: number;
  screenshotUrl: string | null;
  trialDaysLeft: number | null;
}

/** "Showed a Bible verse" twenty times in a row is one row with ×20, so the steps around it stay readable. */
export function toActivityRows(events: ActivityEvent[]): ActivityRow[] {
  const rows: ActivityRow[] = [];
  events.forEach((event, index) => {
    const props = event.properties || {};
    const row: ActivityRow = {
      key: `${event.event}-${event.timestamp || ""}-${index}`,
      title: event.title || formatEventName(event.event),
      detail: event.detail || "",
      tone: event.tone || "info",
      timestamp: event.timestamp,
      count: 1,
      screenshotUrl: typeof props.screenshotUrl === "string" ? props.screenshotUrl : null,
      trialDaysLeft: typeof props.trialDaysLeft === "number" ? props.trialDaysLeft : null,
    };
    const previous = rows[rows.length - 1];
    const sameThing = previous && previous.title === row.title && previous.tone === row.tone && !row.screenshotUrl && !previous.screenshotUrl
      // Two different problems, or two different setup facts, must both be seen.
      && (row.tone === "use" || previous.detail === row.detail);
    if (sameThing) {
      previous.count += 1;
      if (previous.detail !== row.detail) previous.detail = "";
    } else {
      rows.push(row);
    }
  });
  return rows;
}
