import type { UserDetail } from "../types";

/** Apps up to this version do not report OBS, vMix or setup problems. */
const LAST_VERSION_WITHOUT_REPORTS = [4, 3, 27];

/** Version of the app they used last, when it is too old to tell us about problems. */
export function versionWithoutProblemReports(devices: UserDetail["devices"]): string | null {
  const latest = [...(devices ?? [])]
    .filter((device) => /^v?\d+\.\d+\.\d+/.test(device.appVersion))
    .sort((a, b) => (Date.parse(b.lastSeen || "") || 0) - (Date.parse(a.lastSeen || "") || 0))[0];
  if (!latest) return null;
  const version = latest.appVersion.replace(/^v/, "");
  const parts = version.split(".").map((part) => parseInt(part, 10));
  const different = LAST_VERSION_WITHOUT_REPORTS.findIndex((part, i) => part !== parts[i]);
  return different === -1 || parts[different] < LAST_VERSION_WITHOUT_REPORTS[different] ? version : null;
}
