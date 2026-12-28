/**
 * Audit logging for admin actions.
 *
 * Every admin mutation (plan changes, credit grants, ambassador grants, etc.)
 * must go through this utility to ensure a complete,不可 tamperable audit trail.
 */

import clientPromise from "./mongodb";

export type AuditAction =
  | "plan_change"
  | "profile_update"
  | "admin_subscription_start"
  | "admin_subscription_renew"
  | "temporary_plan_grant"
  | "temporary_plan_revoke"
  | "temporary_plan_expired"
  | "credit_grant"
  | "credit_deduct"
  | "credit_adjustment"
  | "ambassador_grant"
  | "ambassador_revoke"
  | "ambassador_expired"
  | "account_suspend"
  | "account_unsuspend"
  | "account_delete"
  | "role_change"
  | "credits_reset"
  | "device_remove"
  | "force_logout"
  | "trial_action"
  | "referral_payout"
  | "settings_update"
  | "pricing_update"
  | "broadcast_send"
  | "broadcast_cancel"
  | "announcement_publish"
  | "announcement_update"
  | "discount_create"
  | "discount_update"
  | "discount_revoke"
  | "offer_update";

export interface AuditEvent {
  adminId: string;
  action: AuditAction;
  /** The affected account, when the action is about one person. */
  targetUserId?: string;
  /** What was changed when it is not a person: a setting, a campaign, a discount code. */
  target?: { type: string; label: string; id?: string };
  details?: Record<string, unknown>;
  timestamp: Date;
}

/**
 * Insert an audit event into the `audit_events` collection.
 * Failures are logged but never thrown — audit logging must never block the caller.
 */
export async function logAuditEvent(event: AuditEvent): Promise<void> {
  try {
    const client = await clientPromise;
    const db = client.db();
    await db.collection("audit_events").insertOne({
      adminId: event.adminId,
      action: event.action,
      targetUserId: event.targetUserId ?? null,
      target: event.target ?? null,
      details: event.details ?? {},
      timestamp: event.timestamp,
    });
  } catch (err) {
    console.error("[AuditLog] Failed to write audit event:", err);
  }
}

/**
 * Fetch paginated audit logs with admin name resolution.
 */
export async function getAuditLogs(opts: {
  page?: number;
  limit?: number;
  action?: string;
  /** Admin who did it (id). */
  adminId?: string;
  /** Affected user (id). */
  targetUserId?: string;
  /** ISO dates, inclusive. */
  from?: string;
  to?: string;
  /** Free text matched against the target label and admin or user name. */
  q?: string;
}): Promise<{ logs: Array<Record<string, unknown>>; total: number }> {
  const page = Math.max(1, opts.page ?? 1);
  const limit = Math.min(100, Math.max(1, opts.limit ?? 25));
  const skip = (page - 1) * limit;

  const client = await clientPromise;
  const db = client.db();
  const col = db.collection("audit_events");

  const filter: Record<string, unknown> = {};
  if (opts.action && opts.action !== "all") {
    filter.action = opts.action;
  }
  if (opts.adminId) filter.adminId = opts.adminId;
  if (opts.targetUserId) filter.targetUserId = opts.targetUserId;
  const range: Record<string, Date> = {};
  if (opts.from && !Number.isNaN(new Date(opts.from).getTime())) range.$gte = new Date(opts.from);
  if (opts.to && !Number.isNaN(new Date(opts.to).getTime())) {
    const end = new Date(opts.to);
    if (opts.to.length <= 10) end.setUTCHours(23, 59, 59, 999);
    range.$lte = end;
  }
  if (Object.keys(range).length) filter.timestamp = range;
  const q = opts.q?.trim().slice(0, 100);
  if (q) {
    const rx = new RegExp(q.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "i");
    const matchedUsers = await db
      .collection("users")
      .find({ $or: [{ email: rx }, { name: rx }] }, { projection: { _id: 1 } })
      .limit(50)
      .toArray();
    const ids = matchedUsers.map((u) => u._id.toString());
    filter.$or = [{ "target.label": rx }, { adminId: { $in: ids } }, { targetUserId: { $in: ids } }];
  }

  const [total, rawLogs] = await Promise.all([
    col.countDocuments(filter),
    col
      .find(filter)
      .sort({ timestamp: -1 })
      .skip(skip)
      .limit(limit)
      .toArray(),
  ]);

  // Resolve admin names
  const { ObjectId } = await import("mongodb");
  const adminIds = [
    ...new Set(rawLogs.map((l) => String(l.adminId)).filter(Boolean)),
  ];
  const targetIds = [
    ...new Set(rawLogs.map((l) => (l.targetUserId ? String(l.targetUserId) : "")).filter(Boolean)),
  ];
  const allIds = [...new Set([...adminIds, ...targetIds])];

  const objectIds = allIds
    .filter((id) => {
      try { new ObjectId(id); return true; } catch { return false; }
    })
    .map((id) => new ObjectId(id));

  let nameMap: Record<string, string> = {};
  if (objectIds.length > 0) {
    const users = await db
      .collection("users")
      .find({ _id: { $in: objectIds } }, { projection: { name: 1, email: 1 } })
      .toArray();
    for (const u of users) {
      const id = u._id.toString();
      nameMap[id] = u.name || u.email || "Unknown";
    }
  }

  const logs = rawLogs.map((l) => ({
    id: l._id?.toString() || "",
    adminId: String(l.adminId || ""),
    adminName: nameMap[String(l.adminId)] || "System",
    action: String(l.action || ""),
    targetUserId: String(l.targetUserId || ""),
    targetUserName: l.targetUserId ? nameMap[String(l.targetUserId)] || "Unknown" : "",
    targetLabel: l.target?.label ? String(l.target.label) : "",
    targetType: l.target?.type ? String(l.target.type) : "",
    details: l.details || {},
    timestamp: l.timestamp instanceof Date ? l.timestamp.toISOString() : String(l.timestamp || ""),
  }));

  return { logs, total };
}
