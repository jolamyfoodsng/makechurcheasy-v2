"use client";

import { AdminModal } from "@/components/admin/AdminUi";
import type { Announcement } from "../types";
import { announcementButtons, detectLegacyLayout } from "../types";
import { LiveAnnouncementPreview } from "./LiveAnnouncementPreview";

export function AnnouncementPreviewModal({
  announcement,
  onClose,
}: {
  announcement: Announcement | null;
  onClose: () => void;
}) {
  return (
    <AdminModal
      open={Boolean(announcement)}
      title="Announcement preview"
      description={announcement ? <span className="text-[var(--mce-admin-text-muted)]">{announcement.title}</span> : undefined}
      onClose={onClose}
    >
      {announcement ? (
        <LiveAnnouncementPreview
          data={{
            title: announcement.title,
            message: announcement.message,
            layout: detectLegacyLayout(announcement),
            tone: announcement.tone,
            buttons: announcementButtons(announcement),
            imageUrl: announcement.imageUrl,
            bodyHtml: announcement.bodyHtml,
            offerCode: announcement.offerCode,
            offerDiscountPercent: announcement.offerDiscountPercent,
            offerDurationMonths: announcement.offerDurationMonths,
            expiresAt: announcement.expiresAt,
          }}
        />
      ) : null}
    </AdminModal>
  );
}
