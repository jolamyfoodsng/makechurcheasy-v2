"use client";

import { Image as ImageIcon, Monitor, Star, ExternalLink } from "lucide-react";
import { formatDateTime, type UserDetail } from "../types";

export default function ActivityMilestone({ user, onPreview }: { user: UserDetail; onPreview: (url: string) => void }) {
  return (
    <>
      {/* First Presentation Milestone & OBS Screenshot Banner */}
      <div className="bg-(--mce-admin-surface) border border-(--mce-admin-border) rounded-2xl p-6">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 pb-4 border-b border-(--mce-admin-border)">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-(--mce-admin-warning)/15 flex items-center justify-center text-(--mce-admin-warning) shrink-0">
              <Star className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <h2 className="text-base font-semibold text-(--mce-admin-text)">First Presentation Milestone</h2>
                <span className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold ${
                  user.activationMilestones?.firstPresentation
                    ? "bg-(--mce-admin-success)/15 text-(--mce-admin-success) border border-(--mce-admin-success)/50"
                    : "bg-(--mce-admin-warning)/15 text-(--mce-admin-warning) border border-(--mce-admin-warning)/50"
                }`}>
                  {user.activationMilestones?.firstPresentation ? "Achieved" : "Pending"}
                </span>
                {user.activationMilestones?.firstPresentationType && (
                  <span className="inline-flex items-center px-2 py-0.5 rounded text-xs font-medium bg-(--mce-admin-accent)/15 text-(--mce-admin-accent-bright) border border-(--mce-admin-accent)/50 uppercase">
                    {user.activationMilestones.firstPresentationType}
                  </span>
                )}
              </div>
              <p className="text-xs text-(--mce-admin-text-secondary) mt-1">
                {user.activationMilestones?.firstPresentation
                  ? `Presented on ${formatDateTime(user.activationMilestones.firstPresentationAt)}`
                  : "User has not presented any Bible verses, worship songs, or media to OBS yet."}
              </p>
            </div>
          </div>
          {user.activationMilestones?.firstPresentationScreenshotUrl && (
            <button
              type="button"
              onClick={() => onPreview(user.activationMilestones!.firstPresentationScreenshotUrl!)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-(--mce-admin-accent-bright) bg-(--mce-admin-accent)/10 border border-(--mce-admin-accent)/30 rounded-lg hover:bg-(--mce-admin-accent)/20 transition self-start lg:self-auto cursor-pointer"
            >
              <ExternalLink className="w-3.5 h-3.5" /> View Full Screenshot
            </button>
          )}
        </div>

        {user.activationMilestones?.firstPresentationScreenshotUrl ? (
          <div className="mt-4">
            <p className="text-xs font-medium text-(--mce-admin-text-secondary) mb-2 flex items-center gap-1.5">
              <ImageIcon className="w-3.5 h-3.5 text-(--mce-admin-text-secondary)" /> OBS Live Presentation Output:
            </p>
            <button
              type="button"
              onClick={() => onPreview(user.activationMilestones!.firstPresentationScreenshotUrl!)}
              className="group relative block cursor-pointer overflow-hidden rounded-xl border border-(--mce-admin-border) bg-(--mce-admin-bg)/70 max-w-xl transition-all hover:border-(--mce-admin-accent)/50"
            >
              <img
                src={user.activationMilestones.firstPresentationScreenshotUrl}
                alt="First Presentation OBS Output"
                className="w-full h-auto aspect-video object-contain bg-(--mce-admin-bg)/60 transition-transform duration-300 group-hover:scale-[1.01]"
              />
              <div className="absolute inset-0 bg-(--mce-admin-bg)/50 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center">
                <span className="px-3 py-1.5 rounded-lg bg-(--mce-admin-surface)/90 text-(--mce-admin-text) text-xs font-medium shadow-lg border border-(--mce-admin-border-strong) flex items-center gap-1.5">
                  <ExternalLink className="w-3.5 h-3.5" /> Click to enlarge
                </span>
              </div>
            </button>
          </div>
        ) : user.activationMilestones?.firstPresentation ? (
          <div className="mt-4 rounded-xl border border-dashed border-(--mce-admin-border) bg-(--mce-admin-surface)/50 p-4 text-xs text-(--mce-admin-text-secondary) flex items-center gap-2">
            <Monitor className="w-4 h-4 text-(--mce-admin-text-muted) shrink-0" />
            <span>First presentation was completed, but no OBS screenshot was recorded (OBS may have been offline or headless).</span>
          </div>
        ) : null}
      </div>
    </>
  );
}
