/**
 * GET /api/admin/audit-logs — List audit logs with pagination and filtering.
 *
 * Query params: ?page=1&limit=25&action=all|plan_change|...&adminId=&targetUserId=&from=&to=&q=&format=csv
 */

import { NextRequest, NextResponse } from "next/server";
import { requireAdmin } from "@/lib/adminAuth";
import { getAuditLogs } from "@/lib/auditLog";

export async function GET(req: NextRequest) {
  try {
    const auth = await requireAdmin(req);
    if (!auth.ok) return auth.response;

    const url = new URL(req.url);
    const page = parseInt(url.searchParams.get("page") || "1", 10);
    const limit = parseInt(url.searchParams.get("limit") || "25", 10);
    const action = url.searchParams.get("action") || "all";
    const result = await getAuditLogs({
      page,
      limit,
      action,
      adminId: url.searchParams.get("adminId") || undefined,
      targetUserId: url.searchParams.get("targetUserId") || undefined,
      from: url.searchParams.get("from") || undefined,
      to: url.searchParams.get("to") || undefined,
      q: url.searchParams.get("q") || undefined,
    });
    if (url.searchParams.get("format") === "csv") {
      const esc = (v: unknown) => `"${String(v ?? "").replace(/"/g, '""')}"`;
      const rows = result.logs.map((l) => [l.timestamp, l.adminName, l.action, l.targetUserName || l.targetLabel, JSON.stringify(l.details)].map(esc).join(","));
      return new NextResponse(["time,admin,action,target,details", ...rows].join("\n"), {
        headers: { "content-type": "text/csv; charset=utf-8", "content-disposition": 'attachment; filename="audit-log.csv"' },
      });
    }

    return NextResponse.json({
      logs: result.logs,
      total: result.total,
      page,
      limit,
      totalPages: Math.ceil(result.total / limit),
    });
  } catch (error) {
    console.error("Audit logs error:", error);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}
