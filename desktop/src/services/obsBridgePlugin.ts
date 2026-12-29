import { invoke } from "@tauri-apps/api/core";

/** 1.5.4 adds the dock before OBS restores its layout, so its position is remembered; 1.5.0 shows the dock once after setup (OBS adds plugin docks hidden); 1.4.0 adds the dock after OBS finishes loading; 1.2.0 was the dock-only plugin; 1.1.0 added the built-in "MakeChurchEazy" entry to OBS's Docks menu. */
export const MCE_OBS_BRIDGE_VERSION = "1.5.4";

export interface ObsBridgeStatus {
  installed: boolean;
  bundled: boolean;
  version: string | null;
  installPath: string | null;
  platform: string;
  restartRequired: boolean;
  message: string;
}

/**
 * True when this user already installed the OBS dock but it's an older version than
 * the one bundled with the app. The app then refreshes it in place (the user agreed
 * to install it before, and it lives in their own OBS plugins folder); the new
 * version loads the next time OBS starts.
 */
export function shouldRefreshMceBridge(status: ObsBridgeStatus): boolean {
  return Boolean(status.bundled && status.installed && status.version !== MCE_OBS_BRIDGE_VERSION);
}

export async function getObsBridgeStatus(): Promise<ObsBridgeStatus> {
  try {
    return await invoke<ObsBridgeStatus>("get_obs_bridge_status");
  } catch {
    return {
      installed: false,
      bundled: false,
      version: null,
      installPath: null,
      platform: "Browser",
      restartRequired: false,
      message: "OBS dock status is available in the desktop app.",
    };
  }
}

/** Plugins from 1.5.4 on remember where the user put the dock, so updating them must not move it. */
export function bridgeRemembersDockPosition(version: string | null): boolean {
  const [major = 0, minor = 0, patch = 0] = (version ?? "").split(".").map((part) => Number.parseInt(part, 10) || 0);
  return major * 1_000_000 + minor * 1_000 + patch >= 1_005_004;
}

/**
 * Installs the MakeChurchEazy OBS dock plugin. OBS loads it the next time it starts.
 * With showDock (the default) the dock then opens once on the left of the OBS window.
 */
export async function installObsBridge(options: { showDock?: boolean } = {}): Promise<ObsBridgeStatus> {
  return invoke<ObsBridgeStatus>("install_obs_bridge", { showDock: options.showDock ?? true });
}
