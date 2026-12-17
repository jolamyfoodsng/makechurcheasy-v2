"use client";

import { useCallback, useEffect, useState } from "react";
import { AdminLoadError, formatAdminDate } from "@/components/admin/AdminUi";
import ErrorLogDialog, { type UserErrorLog } from "./ErrorLogDialog";
import { Clock, AlertTriangle, RefreshCw, FileCode, MousePointerClick } from "lucide-react";
import { formatRelativeTime } from "../types";

export default function ErrorLogsTab({ userId, onTotal }: { userId: string; onTotal?: (total: number) => void }) {
  const [userErrorLogs, setUserErrorLogs] = useState<UserErrorLog[]>([]);
  const [userErrorLogsLoading, setUserErrorLogsLoading] = useState(true);
  const [userErrorLogsTotal, setUserErrorLogsTotal] = useState<number | null>(null);
  const [loadError, setLoadError] = useState("");
  const [selected, setSelected] = useState<UserErrorLog | null>(null);

  const fetchUserErrorLogs = useCallback(async () => {
    setUserErrorLogsLoading(true);
    setLoadError("");
    try {
      const res = await fetch(`/api/admin/users/${userId}/error-logs?limit=50`, { credentials: "include" });
      if (!res.ok) throw new Error(`The server answered ${res.status}.`);
      const data = await res.json();
      setUserErrorLogs(data.logs || []);
      setUserErrorLogsTotal(data.total || 0);
      onTotal?.(data.total || 0);
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : "The request failed.");
    } finally {
      setUserErrorLogsLoading(false);
    }
  }, [userId, onTotal]);

  useEffect(() => {
    void fetchUserErrorLogs();
  }, [fetchUserErrorLogs]);

  return (
    <>
      <section aria-label="User error logs" className="space-y-4">
        <div className="bg-(--mce-admin-surface) border border-(--mce-admin-border) rounded-2xl p-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-(--mce-admin-border)">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-(--mce-admin-danger)/15 border border-(--mce-admin-danger)/30 flex items-center justify-center text-(--mce-admin-danger)">
                <AlertTriangle className="w-5 h-5" />
              </div>
              <div>
                <h2 className="text-base font-semibold text-(--mce-admin-text) flex items-center gap-2">
                  User Error Logs
                  <span className="text-xs px-2.5 py-0.5 rounded-full font-semibold bg-(--mce-admin-danger)/15 text-(--mce-admin-danger) border border-(--mce-admin-danger)/50">
                    {userErrorLogsTotal ?? 0} errors
                  </span>
                </h2>
                <p className="text-xs text-(--mce-admin-text-secondary)">
                  Client crashes, unhandled errors, and interaction click breadcrumbs for this user
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={() => fetchUserErrorLogs()}
              disabled={userErrorLogsLoading}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-(--mce-admin-text) bg-(--mce-admin-surface-raised) hover:bg-(--mce-admin-surface-hover) border border-(--mce-admin-border) rounded-lg transition"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${userErrorLogsLoading ? "animate-spin" : ""}`} aria-hidden="true" />
              Refresh Logs
            </button>
          </div>

          <div className="mt-4">
            {loadError ? (
              <AdminLoadError what="error logs" message={loadError} onRetry={() => void fetchUserErrorLogs()} />
            ) : userErrorLogsLoading && userErrorLogs.length === 0 ? (
              <div className="py-12 text-center text-(--mce-admin-text-secondary)">
                <RefreshCw className="w-6 h-6 animate-spin mx-auto text-(--mce-admin-accent-bright) mb-2" />
                <p className="text-xs">Loading error logs...</p>
              </div>
            ) : userErrorLogs.length === 0 ? (
              <div className="py-12 text-center text-(--mce-admin-text-secondary)">
                <AlertTriangle className="w-8 h-8 mx-auto text-(--mce-admin-text-muted) mb-2" />
                <p className="text-sm font-semibold text-(--mce-admin-text)">No error logs recorded</p>
                <p className="text-xs text-(--mce-admin-text-secondary) mt-1">This user has not experienced any recorded client or application errors.</p>
              </div>
            ) : (
              <div className="divide-y divide-(--mce-admin-border) border border-(--mce-admin-border) rounded-xl overflow-hidden">
                {userErrorLogs.map((log) => (
                  <div
                    key={log.id}
                    className="p-4 hover:bg-(--mce-admin-surface-hover)/40 transition flex flex-col md:flex-row md:items-center justify-between gap-4"
                  >
                    <div className="space-y-1.5 flex-1 min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-xs font-mono text-(--mce-admin-text-secondary) flex items-center gap-1">
                          <Clock className="w-3 h-3 text-(--mce-admin-text-muted)" />
                          {formatRelativeTime(log.createdAt)}
                        </span>
                        {log.pathname && (
                          <span className="inline-flex items-center gap-1 text-xs font-mono text-(--mce-admin-text-secondary) bg-(--mce-admin-surface-raised)/80 border border-(--mce-admin-border) px-2 py-0.5 rounded-md truncate max-w-[200px]">
                            {log.pathname}
                          </span>
                        )}
                        {log.action && (
                          <span className="inline-flex items-center gap-1 text-xs text-(--mce-admin-warning) bg-(--mce-admin-warning)/15 border border-(--mce-admin-warning)/50 px-2 py-0.5 rounded-md max-w-[280px] truncate">
                            <MousePointerClick className="w-3 h-3 text-(--mce-admin-warning) shrink-0" />
                            {log.action}
                          </span>
                        )}
                      </div>

                      <div className="text-sm font-semibold text-(--mce-admin-danger) break-words flex items-start gap-2">
                        <span className="shrink-0 mt-0.5 w-2 h-2 rounded-full bg-(--mce-admin-danger)" />
                        <span>{log.message}</span>
                      </div>

                      {log.stack && (
                        <div className="text-xs font-mono text-(--mce-admin-text-muted) truncate max-w-2xl">
                          {log.stack.split("\n")[0]}
                        </div>
                      )}
                    </div>

                    <div className="shrink-0">
                      <button
                        type="button"
                        onClick={() => setSelected(log)}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium text-(--mce-admin-text) bg-(--mce-admin-surface-raised) hover:bg-(--mce-admin-surface-hover) border border-(--mce-admin-border) transition"
                      >
                        <FileCode className="w-3.5 h-3.5 text-(--mce-admin-accent-bright)" />
                        Inspect Error
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </section>
      {selected && <ErrorLogDialog log={selected} onClose={() => setSelected(null)} />}
    </>
  );
}
