import { invoke } from "@tauri-apps/api/core";
import { obsService } from "./obsService";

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

/** True when OBS has loaded the MakeChurchEazy plugin (its dock is in the Docks menu). */
export async function isMceBridgeLoaded(): Promise<boolean> {
  if (!obsService.isConnected) return false;

  try {
    const response = await obsService.call("GetInputKindList", {});
    const inputKinds = Array.isArray(response?.inputKinds)
      ? response.inputKinds.map((kind: unknown) => String(kind).toLowerCase())
      : [];
    // "mce_move_bridge" is the name older installed plugin versions use.
    return inputKinds.includes("mce_bridge") || inputKinds.includes("mce_move_bridge");
  } catch {
    return false;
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

export interface ObsInstallInfo {
  installed: boolean;
  running: boolean;
  installPath: string | null;
  /** A portable copy keeps its settings and plugins in its own folder, so it is set up by hand. */
  portable: boolean;
  platform: string;
}

export interface ObsWebsocketSetup {
  port: number;
  /** Only when OBS already had a password set. */
  password: string | null;
  backupPath: string | null;
}

/** Whether OBS Studio is installed and running on this computer. */
export async function obsDetect(): Promise<ObsInstallInfo> {
  return invoke<ObsInstallInfo>("obs_detect");
}

/** Asks OBS to quit normally and waits for it to close. Resolves false if it is still open. */
export async function obsCloseGracefully(): Promise<boolean> {
  return invoke<boolean>("obs_close_gracefully");
}

/** Backs up OBS's WebSocket settings and turns the server on. OBS must be closed. */
export async function obsEnableWebsocket(): Promise<ObsWebsocketSetup> {
  return invoke<ObsWebsocketSetup>("obs_enable_websocket");
}

export async function obsLaunch(): Promise<void> {
  return invoke<void>("obs_launch");
}
