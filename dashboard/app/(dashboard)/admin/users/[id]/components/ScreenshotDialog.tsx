"use client";

import { ExternalLink } from "lucide-react";
import { AdminModal } from "@/components/admin/AdminUi";

/** Full-size view of an OBS screenshot the app captured. */
export default function ScreenshotDialog({ url, onClose }: { url: string; onClose: () => void }) {
  return (
    <AdminModal
      open
      size="xl"
      title="First presentation OBS screenshot"
      onClose={onClose}
      footer={
        <>
          <a href={url} target="_blank" rel="noopener noreferrer" className="adm-btn">
            <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" /> Open full image
          </a>
          <button type="button" className="adm-btn" onClick={onClose}>
            Close
          </button>
        </>
      }
    >
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={url} alt="Full OBS presentation screenshot" className="max-h-[70vh] w-auto mx-auto object-contain rounded-lg" />
    </AdminModal>
  );
}
