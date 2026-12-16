import { NextRequest, NextResponse } from "next/server";
import { ObjectId } from "mongodb";
import { requireAdmin } from "@/lib/adminAuth";
import { logAuditEvent, type AuditAction } from "@/lib/auditLog";
import { calculateUserCredits } from "@/lib/credits";
import { insertCreditTransaction } from "@/lib/db";
import { adminAccountActionEmail, sendEmail } from "@/lib/emailTemplates";
import clientPromise from "@/lib/mongodb";
import { createNotification } from "@/lib/notifications";
import { CreditTransactionType } from "@/types/schemas";

/**
 * POST /api/admin/users/[id]/actions  (admin only)
 *
 * Body: { action, reason? } where action is one of the account actions on Admin > Users.
 * Each action is applied, recorded in the audit log, and the user is told by an in-app
 * notification and an email.
 *
 * Guard rails: an admin cannot suspend, delete or remove admin access from their own account,
 * and another admin cannot be suspended or deleted until their admin access is removed.
 */

const AUDIT_ACTIONS = {
  suspend: "account_suspend",
  unsuspend: "account_unsuspend",
  delete: "account_delete",
  reset_credits: "credits_reset",
  reset_devices: "device_remove",
  force_logout: "force_logout",
  make_admin: "role_change",
  remove_admin: "role_change",
} as const satisfies Record<string, AuditAction>;

type UserAction = keyof typeof AUDIT_ACTIONS;

const NOT_ON_YOURSELF: ReadonlySet<UserAction> = new Set(["suspend", "delete", "remove_admin"]);
const NOT_ON_ADMINS: ReadonlySet<UserAction> = new Set(["suspend", "delete"]);

interface UserNotice {
  title: string;
  message: string;
  subject: string;
  intro: string;
  details?: string[];
  summaryRows?: [string, string][];
  ctaPath?: string;
  ctaLabel?: string;
  /** Deleted accounts get the email only. */
  inApp?: boolean;
}

function isUserAction(value: unknown): value is UserAction {
  return typeof value === "string" && Object.prototype.hasOwnProperty.call(AUDIT_ACTIONS, value);
}

async function notifyUser(userId: string, email: unknown, notice: UserNotice): Promise<void> {
  const tasks: Promise<unknown>[] = [];
  if (notice.inApp !== false) {
    tasks.push(createNotification({
      userId,
      type: "admin_account_action",
      title: notice.title,
      message: notice.message,
    }));
  }
  if (typeof email === "string" && email.includes("@")) {
    tasks.push(sendEmail(adminAccountActionEmail({
      toEmail: email,
      subject: notice.subject,
      intro: notice.intro,
      details: notice.details,
      summaryRows: notice.summaryRows,
      ctaPath: notice.ctaPath,
      ctaLabel: notice.ctaLabel,
    })));
  }
  await Promise.allSettled(tasks);
}

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const authResult = await requireAdmin(req);
    if (!authResult.ok) return authResult.response;
    const adminId = authResult.adminUserId;

    const { id } = await params;
    const body = (await req.json().catch(() => null)) as { action?: unknown; reason?: unknown } | null;
    const action = body?.action;
    if (!isUserAction(action)) {
      return NextResponse.json({ error: "Invalid action" }, { status: 400 });
    }
    const reason = typeof body?.reason === "string" ? body.reason.trim().slice(0, 500) : "";

    let objectId: ObjectId;
    try {
      objectId = new ObjectId(id);
    } catch {
      return NextResponse.json({ error: "Invalid user ID" }, { status: 400 });
    }

    if (id === adminId && NOT_ON_YOURSELF.has(action)) {
      return NextResponse.json({ error: "You can't do this to your own account." }, { status: 400 });
    }

    const db = (await clientPromise).db();
    const users = db.collection("users");
    const devices = db.collection("devices");
    const user = await users.findOne({ _id: objectId });
    if (!user || user.status === "deleted") {
      return NextResponse.json({ error: "User not found" }, { status: 404 });
    }
    if (user.role === "admin" && NOT_ON_ADMINS.has(action)) {
      return NextResponse.json(
        { error: "Remove this user's admin access before suspending or deleting the account." },
        { status: 400 },
      );
    }

    const now = new Date();
    const nowIso = now.toISOString();
    const result: Record<string, unknown> = { success: true, action };
    let details: Record<string, unknown> = { reason };
    let notice: UserNotice;

    switch (action) {
      case "suspend": {
        await users.updateOne(
          { _id: objectId },
          {
            $set: {
              isActive: false,
              suspendedAt: nowIso,
              suspendedBy: adminId,
              suspensionReason: reason || "Suspended by admin",
              updatedAt: now,
            },
            $inc: { tokenVersion: 1 },
          },
        );
        result.status = "suspended";
        notice = {
          title: "Account suspended",
          message: "Your account has been suspended.",
          subject: "Account Suspended",
          intro: "An administrator suspended your Make Church Eazy account.",
          summaryRows: [["Reason", reason || "Suspended by administrator"]],
          details: ["Contact support if you believe this was a mistake."],
          ctaPath: "/support",
          ctaLabel: "Contact Support",
        };
        break;
      }
      case "unsuspend": {
        await users.updateOne(
          { _id: objectId },
          {
            $set: { isActive: true, unsuspendedAt: nowIso, unsuspendedBy: adminId, updatedAt: now },
            $unset: { suspendedAt: "", suspendedBy: "", suspensionReason: "" },
          },
        );
        result.status = "active";
        notice = {
          title: "Account restored",
          message: "Your account has been reactivated.",
          subject: "Account Restored",
          intro: "An administrator restored access to your Make Church Eazy account.",
          details: ["You can sign in and keep using the app as normal."],
          ctaPath: "/dashboard",
          ctaLabel: "Open Dashboard",
        };
        break;
      }
      case "delete": {
        await users.updateOne(
          { _id: objectId },
          {
            $set: {
              isActive: false,
              status: "deleted",
              deletedAt: nowIso,
              deletedBy: adminId,
              deletionReason: reason || "Deleted by admin",
              updatedAt: now,
            },
            $inc: { tokenVersion: 1 },
          },
        );
        await devices.updateMany(
          { userId: id, status: { $ne: "deleted" } },
          { $set: { status: "deleted", deletedAt: now, deletedBy: adminId } },
        );
        result.status = "deleted";
        notice = {
          title: "Account deleted",
          message: "Your account has been deleted.",
          subject: "Account Deleted",
          intro: "An administrator deleted your Make Church Eazy account.",
          details: ["If this was unexpected, contact support straight away."],
          ctaPath: "/support",
          ctaLabel: "Contact Support",
          inApp: false,
        };
        break;
      }
      case "reset_devices": {
        const removed = await devices.updateMany(
          { userId: id, status: { $ne: "deleted" } },
          { $set: { status: "deleted", deletedAt: now, deletedBy: adminId } },
        );
        await users.updateOne({ _id: objectId }, { $set: { devices: [], updatedAt: now } });
        details = { ...details, removedDevices: removed.modifiedCount };
        result.removedDevices = removed.modifiedCount;
        notice = {
          title: "Devices reset",
          message: "All connected devices have been removed from your account.",
          subject: "Connected Devices Reset",
          intro: "An administrator removed all connected devices from your account.",
          summaryRows: [["Devices removed", String(removed.modifiedCount)]],
          details: ["Sign in again on the devices you still want to use."],
          ctaPath: "/devices",
          ctaLabel: "Manage Devices",
        };
        break;
      }
      case "force_logout": {
        await users.updateOne({ _id: objectId }, { $inc: { tokenVersion: 1 }, $set: { updatedAt: now } });
        await devices.updateMany(
          { userId: id, status: { $ne: "deleted" } },
          { $set: { forceDisconnectAt: now, forceDisconnectBy: adminId } },
        );
        await db.collection("loginCodes").deleteMany({ userId: id });
        result.status = "logged_out";
        notice = {
          title: "Signed out of all devices",
          message: "An administrator signed you out of all devices.",
          subject: "You Have Been Signed Out",
          intro: "An administrator signed your account out of every device.",
          details: ["Sign in again on any device you still trust."],
          ctaPath: "/security",
          ctaLabel: "Review Security",
        };
        break;
      }
      case "make_admin":
      case "remove_admin": {
        const previousRole = typeof user.role === "string" ? user.role : "user";
        const newRole = action === "make_admin" ? "admin" : "user";
        await users.updateOne(
          { _id: objectId },
          { $set: { role: newRole, roleUpdatedAt: nowIso, roleUpdatedBy: adminId, updatedAt: now } },
        );
        details = { ...details, previousRole, newRole };
        result.role = newRole;
        notice = action === "make_admin"
          ? {
              title: "Administrator access granted",
              message: "Your account now has administrator access.",
              subject: "Administrator Access Granted",
              intro: "An administrator gave your account administrator access.",
              details: ["The admin tools are available the next time you open the dashboard."],
              ctaPath: "/admin",
              ctaLabel: "Open Admin",
            }
          : {
              title: "Administrator access removed",
              message: "Your administrator access has been removed.",
              subject: "Administrator Access Removed",
              intro: "An administrator removed administrator access from your account.",
              details: ["Contact support if you weren't expecting this change."],
              ctaPath: "/support",
              ctaLabel: "Contact Support",
            };
        break;
      }
      case "reset_credits": {
        const before = await calculateUserCredits(id, user);
        if (!before.unlimited && before.adminGranted !== 0) {
          await insertCreditTransaction({
            userId: id,
            type: CreditTransactionType.ADMIN_GRANT,
            source: "admin_adjustment",
            amount: -before.adminGranted,
            description: reason || "Admin reset bonus credits",
            metadata: {
              adminId,
              previousCredits: before.credits,
              reason: `Reset admin-granted credits from ${before.adminGranted} to 0`,
            },
            createdAt: nowIso,
          });
        }
        const after = await calculateUserCredits(id, user);
        details = {
          ...details,
          previousCredits: before.credits,
          newCredits: after.credits,
          resetAdminGranted: before.adminGranted,
        };
        result.credits = after.credits;
        notice = {
          title: "Credits reset",
          message: "The bonus credits an administrator added to your account have been reset.",
          subject: "Bonus Credits Reset",
          intro: "An administrator reset the bonus credits on your account.",
          summaryRows: [
            ["Previous credits", after.unlimited ? "Unlimited" : String(before.credits)],
            ["Credits now", after.unlimited ? "Unlimited" : String(after.credits)],
          ],
          ctaPath: "/credits",
          ctaLabel: "View Credits",
        };
        break;
      }
    }

    await logAuditEvent({
      adminId,
      action: AUDIT_ACTIONS[action],
      targetUserId: id,
      details: { ...details, source: "admin_users_list", userAction: action },
      timestamp: now,
    });
    await notifyUser(id, user.email, notice);

    return NextResponse.json(result);
  } catch (error) {
    console.error("Admin user action error:", error);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}
