/**
 * staleDataCleanup.ts — keeps collections that only ever grow from filling the
 * database: purges old error_logs and audit_events rows, and strips the stored
 * HTML body from old email_logs rows (the row itself, subject, recipient and
 * preview text are kept). User data and billing records are never touched.
 */

import type { Db } from "mongodb";

const DEFAULT_ERROR_LOG_RETENTION_DAYS = 180;
const DEFAULT_AUDIT_EVENT_RETENTION_DAYS = 365;
// Email bodies are no longer saved (the log keeps a type tag instead). This strips the
// HTML that older rows still carry — it was ~10 kB per email and most of the database.
const DEFAULT_EMAIL_HTML_RETENTION_DAYS = 0;

export interface StaleDataCleanupResult {
  apply: boolean;
  errorLogs: { retentionDays: number; matched: number; deleted: number };
  auditEvents: { retentionDays: number; matched: number; deleted: number };
  emailLogHtml: { retentionDays: number; matched: number; stripped: number };
}

export async function cleanupStaleData(
  db: Db,
  opts: {
    apply: boolean;
    errorLogRetentionDays?: number;
    auditEventRetentionDays?: number;
    emailHtmlRetentionDays?: number;
  }
): Promise<StaleDataCleanupResult> {
  const errorLogRetentionDays = opts.errorLogRetentionDays ?? DEFAULT_ERROR_LOG_RETENTION_DAYS;
  const auditEventRetentionDays = opts.auditEventRetentionDays ?? DEFAULT_AUDIT_EVENT_RETENTION_DAYS;

  const emailHtmlRetentionDays = opts.emailHtmlRetentionDays ?? DEFAULT_EMAIL_HTML_RETENTION_DAYS;
  const emailHtmlCutoff = new Date(Date.now() - emailHtmlRetentionDays * 86400000);

  const errorLogCutoff = new Date(Date.now() - errorLogRetentionDays * 86400000);
  const auditEventCutoff = new Date(Date.now() - auditEventRetentionDays * 86400000);

  const errorLogFilter = { createdAt: { $lt: errorLogCutoff } };
  const auditEventFilter = { timestamp: { $lt: auditEventCutoff } };

  // Only rows that still carry a non-empty html body.
  const emailHtmlFilter = { createdAt: { $lt: emailHtmlCutoff }, html: { $type: "string", $ne: "" } };

  const [errorLogsMatched, auditEventsMatched, emailHtmlMatched] = await Promise.all([
    db.collection("error_logs").countDocuments(errorLogFilter),
    db.collection("audit_events").countDocuments(auditEventFilter),
    db.collection("email_logs").countDocuments(emailHtmlFilter),
  ]);

  let errorLogsDeleted = 0;
  let auditEventsDeleted = 0;
  let emailHtmlStripped = 0;

  if (opts.apply) {
    const [errorLogsResult, auditEventsResult] = await Promise.all([
      db.collection("error_logs").deleteMany(errorLogFilter),
      db.collection("audit_events").deleteMany(auditEventFilter),
    ]);
    errorLogsDeleted = errorLogsResult.deletedCount || 0;
    auditEventsDeleted = auditEventsResult.deletedCount || 0;
    const emailHtmlResult = await db
      .collection("email_logs")
      .updateMany(emailHtmlFilter, { $unset: { html: "" }, $set: { htmlPurgedAt: new Date() } });
    emailHtmlStripped = emailHtmlResult.modifiedCount || 0;
  }

  return {
    apply: opts.apply,
    errorLogs: { retentionDays: errorLogRetentionDays, matched: errorLogsMatched, deleted: errorLogsDeleted },
    auditEvents: { retentionDays: auditEventRetentionDays, matched: auditEventsMatched, deleted: auditEventsDeleted },
    emailLogHtml: { retentionDays: emailHtmlRetentionDays, matched: emailHtmlMatched, stripped: emailHtmlStripped },
  };
}
