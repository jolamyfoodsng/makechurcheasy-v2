"use client";

import { AdminModal, formatAdminDate } from "@/components/admin/AdminUi";
import { formatRelativeTime } from "../types";

export interface UserEmailRecord {
  id: string;
  subject?: string;
  to?: string;
  status?: string;
  provider?: string;
  error?: string | null;
  previewText?: string;
  html?: string;
  createdAt?: string | null;
}

/** The saved HTML of one email the user was sent, rendered in a sandboxed frame. */
export default function EmailPreviewDialog({ email, onClose }: { email: UserEmailRecord; onClose: () => void }) {
  const sent = email.status === "sent";
  return (
    <AdminModal
      open
      size="xl"
      title={email.subject || "Email preview"}
      description={
        <span className="adm-hint">
          To: {email.to} · {formatAdminDate(email.createdAt)} ({formatRelativeTime(email.createdAt)})
        </span>
      }
      onClose={onClose}
      footer={
        <button type="button" className="adm-btn" onClick={onClose}>
          Close preview
        </button>
      }
    >
      <p style={{ display: "flex", flexWrap: "wrap", gap: 8, alignItems: "center", marginBottom: 12 }}>
        <span>Status:</span>
        <span className={`adm-badge ${sent ? "adm-badge--success" : "adm-badge--danger"}`}>{sent ? "Sent successfully" : "Delivery failed"}</span>
        {email.provider ? <span className="adm-badge">{email.provider}</span> : null}
      </p>
      {/* Email HTML is authored for a white page, so the frame stays white in every theme. */}
      <div className="rounded-xl overflow-hidden bg-white">
        <iframe title="Rendered email preview" srcDoc={email.html} sandbox="allow-same-origin" className="w-full h-[500px] border-0" />
      </div>
    </AdminModal>
  );
}
