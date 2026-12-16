"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { LogOut, Pencil, Search, Trash2 } from "lucide-react";
import Link from "next/link";
import {
  AdminConfirm,
  AdminLoadError,
  AdminModal,
  AdminPage,
  AdminTableSkeleton,
  describeAdminError,
  formatAdminDate,
  useAdminToast,
} from "@/components/admin/AdminUi";

interface AdminDevice {
  id: string;
  deviceId: string;
  deviceName: string;
  appVersion: string;
  appPlatform: string;
  status: string;
  lastSeen: string | null;
  createdAt: string | null;
  forceDisconnectAt: string | null;
  trialUsed: boolean;
  trialUsedAt: string | null;
  userId: string;
  userName: string;
  email: string;
  churchName: string;
  country: string;
  plan: string;
}

type DeviceAction = "rename" | "force_disconnect" | "delete";

export default function AdminDevicesPage() {
  const { toasts, notify } = useAdminToast();
  const [devices, setDevices] = useState<AdminDevice[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const [running, setRunning] = useState<string | null>(null);
  const [pending, setPending] = useState<{ device: AdminDevice; action: "force_disconnect" | "delete" } | null>(null);
  const [renaming, setRenaming] = useState<AdminDevice | null>(null);
  const [renameValue, setRenameValue] = useState("");
  const [dialogError, setDialogError] = useState<string | null>(null);

  const load = useCallback(() => {
    setLoading(true);
    setLoadError(null);
    fetch("/api/admin/devices", { credentials: "include" })
      .then(async (r) => {
        if (!r.ok) throw new Error(describeAdminError((await r.json().catch(() => ({})))?.error, r.status));
        return r.json();
      })
      .then((data) => setDevices(data.devices || []))
      .catch((err) => setLoadError(describeAdminError(err)))
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => load(), [load]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return devices;
    return devices.filter((device) =>
      [device.deviceName, device.deviceId, device.userName, device.email, device.churchName, device.country, device.plan, device.appVersion, device.appPlatform].some((value) =>
        String(value || "").toLowerCase().includes(q),
      ),
    );
  }, [devices, search]);

  async function runDeviceAction(device: AdminDevice, action: DeviceAction, deviceName = "") {
    setRunning(`${device.deviceId || device.id}:${action}`);
    setDialogError(null);
    try {
      const deviceKey = device.deviceId || device.id;
      const url = `/api/admin/users/${device.userId}/devices/${encodeURIComponent(deviceKey)}`;
      const res = await fetch(url, {
        method: action === "delete" ? "DELETE" : "PATCH",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: action === "delete" ? undefined : JSON.stringify({ action, deviceName }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(describeAdminError(data.error, res.status, "The device action failed"));

      setDevices((prev) => {
        if (action === "delete") return prev.filter((d) => (d.deviceId || d.id) !== deviceKey);
        return prev.map((d) => {
          if ((d.deviceId || d.id) !== deviceKey) return d;
          if (action === "rename") return { ...d, deviceName };
          return { ...d, forceDisconnectAt: data.forceDisconnectAt || new Date().toISOString() };
        });
      });
      notify("success", action === "delete" ? "Device removed." : action === "rename" ? "Device renamed." : "Disconnect requested. The device signs out the next time it contacts the server.");
      setPending(null);
      setRenaming(null);
    } catch (err) {
      const message = describeAdminError(err);
      setDialogError(message);
      if (!pending && !renaming) notify("error", message);
    } finally {
      setRunning(null);
    }
  }

  const label = (device: AdminDevice) => `${device.deviceName || device.deviceId} (${device.email || device.userName || "unknown user"})`;

  return (
    <AdminPage title="Devices" description="Active desktop, mobile, receiver, and companion devices across users.">
      {loadError ? (
        <AdminLoadError what="devices" message={loadError} onRetry={load} />
      ) : (
        <>
          <div style={{ position: "relative", marginBottom: 16 }}>
            <Search className="h-4 w-4" aria-hidden="true" style={{ position: "absolute", left: 12, top: 10, color: "var(--mce-admin-text-muted)" }} />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search device, user, church, country, plan, version"
              aria-label="Search devices"
              className="adm-input"
              style={{ paddingLeft: 36 }}
            />
          </div>

          <div className="adm-card" style={{ overflow: "hidden" }}>
            {loading ? (
              <AdminTableSkeleton rows={6} columns={6} />
            ) : filtered.length === 0 ? (
              <p className="adm-empty">{search ? "No devices match this search." : "No devices found."}</p>
            ) : (
              <div className="adm-tablewrap">
                <table className="adm-table">
                  <thead>
                    <tr>
                      <th scope="col">Device</th>
                      <th scope="col">User</th>
                      <th scope="col">Trial</th>
                      <th scope="col">Version</th>
                      <th scope="col">Last seen</th>
                      <th scope="col" style={{ textAlign: "right" }}>
                        Actions
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {filtered.map((device) => (
                      <tr key={`${device.userId}:${device.deviceId || device.id}`}>
                        <td>
                          <p style={{ color: "var(--mce-admin-text)", fontWeight: 500 }}>{device.deviceName}</p>
                          <p className="adm-hint">{device.deviceId || device.id}</p>
                          {device.forceDisconnectAt ? <span className="adm-badge adm-badge--warning">Disconnect requested</span> : null}
                        </td>
                        <td>
                          <Link href={`/admin/users/${device.userId}`} style={{ color: "var(--mce-admin-accent-bright)", fontWeight: 500 }}>
                            {device.userName || "Unknown"}
                          </Link>
                          <p className="adm-hint">{device.email}</p>
                          {device.churchName || device.country ? <p className="adm-hint">{[device.churchName, device.country].filter(Boolean).join(" · ")}</p> : null}
                        </td>
                        <td>
                          <span className={`adm-badge ${device.trialUsed ? "adm-badge--warning" : ""}`}>{device.trialUsed ? "Used" : "Not used"}</span>
                          {device.trialUsedAt ? <p className="adm-hint">{formatAdminDate(device.trialUsedAt, { time: false })}</p> : null}
                        </td>
                        <td>
                          <p>{device.appVersion || "—"}</p>
                          <p className="adm-hint">{device.appPlatform || "—"}</p>
                        </td>
                        <td>
                          {formatAdminDate(device.lastSeen)}
                          <p className="adm-hint">First: {formatAdminDate(device.createdAt, { time: false })}</p>
                        </td>
                        <td>
                          <div style={{ display: "flex", justifyContent: "flex-end", gap: 4 }}>
                            <button
                              type="button"
                              className="adm-icon-btn"
                              aria-label={`Rename device ${device.deviceName || device.deviceId}`}
                              title="Rename device"
                              disabled={running !== null}
                              onClick={() => {
                                setRenameValue(device.deviceName || "");
                                setDialogError(null);
                                setRenaming(device);
                              }}
                            >
                              <Pencil className="h-4 w-4" aria-hidden="true" />
                            </button>
                            <button
                              type="button"
                              className="adm-icon-btn"
                              aria-label={`Force disconnect ${device.deviceName || device.deviceId}`}
                              title="Force disconnect"
                              disabled={running !== null}
                              onClick={() => {
                                setDialogError(null);
                                setPending({ device, action: "force_disconnect" });
                              }}
                            >
                              <LogOut className="h-4 w-4" aria-hidden="true" />
                            </button>
                            <button
                              type="button"
                              className="adm-icon-btn"
                              aria-label={`Remove device ${device.deviceName || device.deviceId}`}
                              title="Remove device"
                              disabled={running !== null}
                              onClick={() => {
                                setDialogError(null);
                                setPending({ device, action: "delete" });
                              }}
                            >
                              <Trash2 className="h-4 w-4" aria-hidden="true" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </>
      )}

      <AdminConfirm
        open={Boolean(pending)}
        title={pending?.action === "delete" ? "Remove this device?" : "Force disconnect this device?"}
        consequences={
          pending?.action === "delete"
            ? ["The device is removed from the account and frees up a device slot.", "The person must sign in again on it to use the app."]
            : ["The device is signed out the next time it contacts the server.", "Nothing is deleted. The person can sign in again."]
        }
        target={pending ? label(pending.device) : undefined}
        confirmLabel={pending?.action === "delete" ? "Remove device" : "Force disconnect"}
        tone="danger"
        busy={running !== null}
        error={dialogError}
        onConfirm={() => pending && void runDeviceAction(pending.device, pending.action)}
        onCancel={() => setPending(null)}
      />

      <AdminModal
        open={Boolean(renaming)}
        title="Rename device"
        dirty={Boolean(renaming && renameValue.trim() !== (renaming.deviceName || ""))}
        onClose={() => setRenaming(null)}
        footer={
          <>
            <button type="button" className="adm-btn" onClick={() => setRenaming(null)} disabled={running !== null}>
              Cancel
            </button>
            <button
              type="button"
              className="adm-btn adm-btn--primary"
              disabled={running !== null || !renameValue.trim()}
              onClick={() => renaming && void runDeviceAction(renaming, "rename", renameValue.trim())}
            >
              {running ? "Saving…" : "Save name"}
            </button>
          </>
        }
      >
        {renaming ? <div className="adm-target">{label(renaming)}</div> : null}
        <label style={{ display: "block", marginTop: 12 }}>
          <span className="adm-label">Device name</span>
          <input className="adm-input" value={renameValue} onChange={(e) => setRenameValue(e.target.value)} data-autofocus maxLength={80} />
        </label>
        {dialogError ? (
          <div className="adm-banner adm-banner--danger" role="alert" style={{ marginTop: 12 }}>
            {dialogError}
          </div>
        ) : null}
      </AdminModal>
      {toasts}
    </AdminPage>
  );
}
