"use client";

import { useState } from "react";
import { type UserActionProps } from "../derived";
import WeeklyActivity from "./WeeklyActivity";
import OverallActivity from "./OverallActivity";
import ConnectedHardwareCard from "./ConnectedHardwareCard";
import ActivityMilestone from "./ActivityMilestone";
import ActivityUsage from "./ActivityUsage";
import RecentActivity from "./RecentActivity";
import ScreenshotDialog from "./ScreenshotDialog";
import { Smartphone } from "lucide-react";
import { formatDateTime } from "../types";

export default function ActivityTab({
  user,
  onPatch,
  onNavigate,
}: Pick<UserActionProps, "user" | "onPatch"> & { onNavigate: (tab: "emails" | "logs") => void }) {
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);

  return (
    <>
      <section aria-label="User activity" className="space-y-4">
      <OverallActivity user={user} />
      <WeeklyActivity user={user} />
      <ConnectedHardwareCard user={user} />
      <ActivityMilestone user={user} onPreview={setPreviewUrl} />
      <ActivityUsage user={user} onNavigate={onNavigate} />

      <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
        <RecentActivity user={user} onPatch={onPatch} onPreview={setPreviewUrl} />

        <div className="bg-(--mce-admin-surface) border border-(--mce-admin-border) rounded-2xl p-6">
          <div className="flex items-center gap-3 mb-5">
            <div className="w-9 h-9 rounded-xl bg-(--mce-admin-accent)/15 flex items-center justify-center"><Smartphone className="w-4 h-4 text-(--mce-admin-accent-bright)" /></div>
            <div>
              <h2 className="text-sm font-semibold text-(--mce-admin-text)">Connected devices</h2>
              <p className="text-xs text-(--mce-admin-text-muted)">{user.devices?.length ?? 0} active device{user.devices?.length === 1 ? "" : "s"}</p>
            </div>
          </div>
          {user.devices?.length ? (
            <ul className="divide-y divide-(--mce-admin-border)">
              {user.devices.map((device) => (
                <li key={device.deviceId} className="flex items-center justify-between gap-4 py-3 first:pt-0 last:pb-0">
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-(--mce-admin-text)">{device.deviceName || device.appPlatform || "Unknown device"}{device.appVersion ? ` · ${device.appVersion}` : ""}</p>
                    <p className="mt-1 truncate font-mono text-xs text-(--mce-admin-text-muted)">{device.deviceId || "Device ID unavailable"}</p>
                  </div>
                  <div className="shrink-0 text-right">
                    <span className="inline-flex rounded-full bg-(--mce-admin-success)/15 px-2 py-0.5 text-xs text-(--mce-admin-success)">Connected</span>
                    <p className="mt-1 text-xs text-(--mce-admin-text-muted)">Last seen {formatDateTime(device.lastSeen)}</p>
                  </div>
                </li>
              ))}
            </ul>
          ) : (
            <p className="rounded-xl border border-dashed border-(--mce-admin-border) px-4 py-8 text-center text-sm text-(--mce-admin-text-muted)">No connected devices.</p>
          )}
        </div>
      </div>
      </section>
      {previewUrl && <ScreenshotDialog url={previewUrl} onClose={() => setPreviewUrl(null)} />}
    </>
  );
}
