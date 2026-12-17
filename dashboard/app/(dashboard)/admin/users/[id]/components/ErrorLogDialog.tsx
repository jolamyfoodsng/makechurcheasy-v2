"use client";

import { useState } from "react";
import { AlertTriangle, Check, Copy, Footprints, Layers, MousePointerClick } from "lucide-react";
import { AdminModal } from "@/components/admin/AdminUi";
import { formatAdminDate } from "@/components/admin/AdminUi";

export interface UserErrorLog {
  id?: string;
  name?: string;
  message?: string;
  action?: string;
  pathname?: string;
  url?: string;
  stack?: string;
  createdAt?: string | null;
  breadcrumbs?: Array<{ type?: string; target?: string; url?: string; text?: string }>;
}

/** One recorded client error: message, last action, page, breadcrumbs and stack. */
export default function ErrorLogDialog({ log, onClose }: { log: UserErrorLog; onClose: () => void }) {
  const [copied, setCopied] = useState(false);
  return (
    <AdminModal
      open
      size="wide"
      title={log.name || "Runtime error"}
      description={<span className="adm-hint">Recorded {formatAdminDate(log.createdAt)}</span>}
      onClose={onClose}
      footer={
        <button type="button" className="adm-btn" onClick={onClose}>
          Close
        </button>
      }
    >
      <div style={{ display: "grid", gap: 16 }}>
        <div className="adm-banner adm-banner--danger">
          <AlertTriangle className="h-4 w-4" aria-hidden="true" style={{ flex: "none", marginTop: 2 }} />
          <div style={{ flex: 1, minWidth: 0 }}>
            <p className="adm-label">Error message</p>
            <p style={{ wordBreak: "break-word", fontWeight: 600 }}>{log.message}</p>
          </div>
        </div>

        {log.action && (
          <div className="adm-banner adm-banner--warning">
            <MousePointerClick className="h-4 w-4" aria-hidden="true" style={{ flex: "none", marginTop: 2 }} />
            <div style={{ flex: 1 }}>
              <p className="adm-label">Last user action</p>
              <code className="adm-code">{log.action}</code>
            </div>
          </div>
        )}

        <div>
          <p className="adm-label">Page / route</p>
          <code className="adm-code">{log.pathname || log.url || "—"}</code>
        </div>

        {log.breadcrumbs && log.breadcrumbs.length > 0 && (
          <div>
            <p className="adm-label">
              <Footprints className="inline h-3.5 w-3.5" aria-hidden="true" /> Recent action breadcrumbs
            </p>
            <ol style={{ maxHeight: 160, overflowY: "auto", display: "grid", gap: 6, margin: 0, paddingLeft: 0, listStyle: "none" }}>
              {log.breadcrumbs.map((b, idx) => (
                <li key={idx} className="text-xs" style={{ display: "flex", gap: 8, alignItems: "baseline" }}>
                  <span className="text-(--mce-admin-text-muted) font-mono">#{idx + 1}</span>
                  <span className="adm-badge">{b.type}</span>
                  <span className="font-mono" style={{ wordBreak: "break-all" }}>
                    {b.target || b.url || "Action"}
                    {b.text ? ` — "${b.text}"` : ""}
                  </span>
                </li>
              ))}
            </ol>
          </div>
        )}

        {log.stack && (
          <div>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 6 }}>
              <p className="adm-label" style={{ margin: 0 }}>
                <Layers className="inline h-3.5 w-3.5" aria-hidden="true" /> Stack trace
              </p>
              <button
                type="button"
                className="adm-btn adm-btn--sm"
                onClick={() => {
                  void navigator.clipboard.writeText(log.stack || "");
                  setCopied(true);
                  setTimeout(() => setCopied(false), 2000);
                }}
              >
                {copied ? <Check className="h-3.5 w-3.5" aria-hidden="true" /> : <Copy className="h-3.5 w-3.5" aria-hidden="true" />}
                {copied ? "Copied" : "Copy stack"}
              </button>
            </div>
            <pre className="adm-code text-xs font-mono" style={{ overflow: "auto", maxHeight: 224, padding: 12, margin: 0, whiteSpace: "pre" }}>
              {log.stack}
            </pre>
          </div>
        )}
      </div>
    </AdminModal>
  );
}
