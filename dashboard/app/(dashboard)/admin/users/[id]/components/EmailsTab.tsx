"use client";

import { useCallback, useEffect, useState } from "react";
import { AdminConfirm, AdminLoadError } from "@/components/admin/AdminUi";
import EmailPreviewDialog, { type UserEmailRecord } from "./EmailPreviewDialog";
import { Clock, Mail, Eye, RefreshCw, RotateCw } from "lucide-react";
import { formatRelativeTime } from "../types";

export default function EmailsTab({ userId, userEmail, onTotal }: { userId: string; userEmail: string; onTotal?: (total: number) => void }) {
  const [userEmails, setUserEmails] = useState<UserEmailRecord[]>([]);
  const [userEmailsLoading, setUserEmailsLoading] = useState(true);
  const [userEmailsTotal, setUserEmailsTotal] = useState<number | null>(null);
  const [loadError, setLoadError] = useState("");
  const [preview, setPreview] = useState<UserEmailRecord | null>(null);
  const [resendTarget, setResendTarget] = useState<UserEmailRecord | null>(null);
  const [resendingEmailId, setResendingEmailId] = useState<string | null>(null);
  const [resendResults, setResendResults] = useState<Record<string, { ok: boolean; message: string }>>({});

  const fetchUserEmails = useCallback(async () => {
    setUserEmailsLoading(true);
    setLoadError("");
    try {
      const res = await fetch(`/api/admin/users/${userId}/emails?limit=50`, { credentials: "include" });
      if (!res.ok) throw new Error(`The server answered ${res.status}.`);
      const data = await res.json();
      setUserEmails(data.emails || []);
      setUserEmailsTotal(data.total || 0);
      onTotal?.(data.total || 0);
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : "The request failed.");
    } finally {
      setUserEmailsLoading(false);
    }
  }, [userId, onTotal]);

  useEffect(() => {
    void fetchUserEmails();
  }, [fetchUserEmails]);

  const resendUserEmail = async (emailId: string) => {
    if (resendingEmailId) return;
    setResendingEmailId(emailId);
    try {
      const res = await fetch(`/api/admin/users/${userId}/emails/${emailId}/resend`, { method: "POST", credentials: "include" });
      const data = await res.json().catch(() => ({}));
      setResendResults((prev) => ({
        ...prev,
        [emailId]:
          res.ok && data.ok
            ? { ok: true, message: `Resent to ${data.to || "the user"}` }
            : { ok: false, message: data.error || `Resend failed (${res.status})` },
      }));
      await fetchUserEmails();
    } catch (err) {
      setResendResults((prev) => ({ ...prev, [emailId]: { ok: false, message: err instanceof Error ? err.message : "Resend failed" } }));
    } finally {
      setResendingEmailId(null);
      setResendTarget(null);
    }
  };

  return (
    <>
      <section aria-label="User emails" className="space-y-4">
        <div className="bg-(--mce-admin-surface) border border-(--mce-admin-border) rounded-2xl p-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-(--mce-admin-border)">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-(--mce-admin-accent)/15 border border-(--mce-admin-accent)/30 flex items-center justify-center text-(--mce-admin-accent-bright)">
                <Mail className="w-5 h-5" />
              </div>
              <div>
                <h2 className="text-base font-semibold text-(--mce-admin-text) flex items-center gap-2">
                  Emails Sent to User
                  <span className="text-xs px-2.5 py-0.5 rounded-full font-semibold bg-(--mce-admin-accent)/15 text-(--mce-admin-accent-bright) border border-(--mce-admin-accent)/50">
                    {userEmailsTotal ?? 0} sent
                  </span>
                </h2>
                <p className="text-xs text-(--mce-admin-text-secondary)">
                  All transactional, authentication, billing, and notification emails delivered to this account
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={() => fetchUserEmails()}
              disabled={userEmailsLoading}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-(--mce-admin-text) bg-(--mce-admin-surface-raised) hover:bg-(--mce-admin-surface-hover) border border-(--mce-admin-border) rounded-lg transition"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${userEmailsLoading ? "animate-spin" : ""}`} aria-hidden="true" />
              Refresh Emails
            </button>
          </div>

          <div className="mt-4">
            {loadError ? (
              <AdminLoadError what="sent emails" message={loadError} onRetry={() => void fetchUserEmails()} />
            ) : userEmailsLoading && userEmails.length === 0 ? (
              <div className="py-12 text-center text-(--mce-admin-text-secondary)">
                <RefreshCw className="w-6 h-6 animate-spin mx-auto text-(--mce-admin-accent-bright) mb-2" />
                <p className="text-xs">Loading email records...</p>
              </div>
            ) : userEmails.length === 0 ? (
              <div className="py-12 text-center text-(--mce-admin-text-secondary)">
                <Mail className="w-8 h-8 mx-auto text-(--mce-admin-text-muted) mb-2" />
                <p className="text-sm font-semibold text-(--mce-admin-text)">No emails sent yet</p>
                <p className="text-xs text-(--mce-admin-text-secondary) mt-1">No transactional or system emails have been sent to this user yet.</p>
              </div>
            ) : (
              <div className="divide-y divide-(--mce-admin-border) border border-(--mce-admin-border) rounded-xl overflow-hidden">
                {userEmails.map((email) => (
                  <div
                    key={email.id}
                    className="p-4 hover:bg-(--mce-admin-surface-hover)/40 transition flex flex-col md:flex-row md:items-center justify-between gap-4"
                  >
                    <div className="space-y-1.5 flex-1 min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-xs font-mono text-(--mce-admin-text-secondary) flex items-center gap-1">
                          <Clock className="w-3 h-3 text-(--mce-admin-text-muted)" />
                          {formatRelativeTime(email.createdAt)}
                        </span>
                        <span
                          className={`inline-flex items-center gap-1 text-xs px-2 py-0.5 rounded-full font-semibold border ${
                            email.status === "sent"
                              ? "bg-(--mce-admin-success)/15 text-(--mce-admin-success) border-(--mce-admin-success)/50"
                              : "bg-(--mce-admin-danger)/15 text-(--mce-admin-danger) border-(--mce-admin-danger)/50"
                          }`}
                        >
                          {email.status === "sent" ? "Sent" : "Failed"}
                        </span>
                        {email.provider && (
                          <span className="inline-flex items-center text-xs uppercase font-bold text-(--mce-admin-text-secondary) bg-(--mce-admin-surface-raised) border border-(--mce-admin-border) px-1.5 py-0.5 rounded">
                            {email.provider}
                          </span>
                        )}
                        <span className="text-xs text-(--mce-admin-text-secondary) truncate">
                          To: {email.to}
                        </span>
                      </div>

                      <div className="text-sm font-semibold text-(--mce-admin-text)">
                        {email.subject}
                      </div>

                      {email.previewText && (
                        <p className="text-xs text-(--mce-admin-text-secondary) truncate max-w-2xl">
                          {email.previewText}
                        </p>
                      )}

                      {email.status !== "sent" && email.error && (
                        <p className="text-xs text-(--mce-admin-danger) break-words max-w-2xl">
                          Why it failed: {String(email.error)}
                        </p>
                      )}

                      {resendResults[email.id] && (
                        <p
                          role="status"
                          className={`text-xs ${resendResults[email.id].ok ? "text-(--mce-admin-success)" : "text-(--mce-admin-danger)"}`}
                        >
                          {resendResults[email.id].message}
                        </p>
                      )}
                    </div>

                    <div className="shrink-0 flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => setResendTarget(email)}
                        disabled={Boolean(resendingEmailId) || !email.html}
                        title={email.html ? "Send this email to the user again" : "This email has no saved content"}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium text-(--mce-admin-text) bg-(--mce-admin-surface-raised) hover:bg-(--mce-admin-surface-hover) border border-(--mce-admin-border) transition disabled:opacity-50 disabled:cursor-not-allowed"
                      >
                        <RotateCw className={`w-3.5 h-3.5 text-(--mce-admin-accent-bright) ${resendingEmailId === email.id ? "animate-spin" : ""}`} />
                        {resendingEmailId === email.id ? "Resending…" : "Resend"}
                      </button>
                      <button
                        type="button"
                        onClick={() => setPreview(email)}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium text-(--mce-admin-text) bg-(--mce-admin-surface-raised) hover:bg-(--mce-admin-surface-hover) border border-(--mce-admin-border) transition"
                      >
                        <Eye className="w-3.5 h-3.5 text-(--mce-admin-accent-bright)" />
                        Preview Email
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </section>
      {preview && <EmailPreviewDialog email={preview} onClose={() => setPreview(null)} />}
      <AdminConfirm
        open={!!resendTarget}
        title="Send this email again?"
        consequences={["The user receives this email a second time at their address.", "The send is recorded in this list."]}
        target={`${resendTarget?.subject || "Email"} -> ${resendTarget?.to || userEmail}`}
        confirmLabel="Resend email"
        busy={!!resendingEmailId}
        onConfirm={() => resendTarget && void resendUserEmail(resendTarget.id)}
        onCancel={() => setResendTarget(null)}
      />
    </>
  );
}
