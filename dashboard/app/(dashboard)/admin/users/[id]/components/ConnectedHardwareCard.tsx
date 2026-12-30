"use client";

import { type UserDetail } from "../types";

export default function ConnectedHardwareCard({ user }: { user: UserDetail }) {
  return (
    <>
      <div className="grid grid-cols-1 gap-4">
        {/* Connected Hardware & App Details */}
        <div className="rounded-2xl border border-(--mce-admin-border) bg-(--mce-admin-surface) p-5 flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold uppercase tracking-wider text-(--mce-admin-text-secondary)">
                Connected Hardware
              </span>
              <span className={`px-2 py-0.5 rounded text-xs font-bold ${
                user.activationMilestones?.obsConnected ? "bg-(--mce-admin-success)/15 text-(--mce-admin-success) border border-(--mce-admin-success)/50" : "bg-(--mce-admin-surface-raised) text-(--mce-admin-text-secondary) border border-(--mce-admin-border)"
              }`}>
                {user.activationMilestones?.obsConnected ? "OBS Live" : "OBS Offline"}
              </span>
            </div>
            <p className="mt-2 text-2xl font-bold text-(--mce-admin-text)">
              {user.devices?.length ?? 0} active device{user.devices?.length === 1 ? "" : "s"}
            </p>
            <p className="mt-1 text-xs text-(--mce-admin-text-secondary)">
              {user.appVersion ? `v${user.appVersion} (${user.appPlatform || "Desktop"})` : "No desktop client recorded"}
            </p>
          </div>
          <div className="mt-3 pt-2 border-t border-(--mce-admin-border) flex items-center justify-between text-xs text-(--mce-admin-text-secondary)">
            <span>Hardware paired:</span>
            <span className={user.activationMilestones?.devicePaired ? "text-(--mce-admin-success) font-semibold" : "text-(--mce-admin-text-muted)"}>
              {user.activationMilestones?.devicePaired ? "Yes" : "No"}
            </span>
          </div>
        </div>
      </div>
    </>
  );
}
