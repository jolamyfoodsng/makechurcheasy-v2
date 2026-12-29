/** obsReady.ts — waiting for OBS to finish starting, and plain words for its connection errors. */
import OBSWebSocket from "obs-websocket-js";

export function friendlyObsError(raw: string | undefined | null): string {
  const text = (raw || "").replace(/^connection error:?\s*/i, "").trim();
  if (!text || /cannot read properties|undefined|is not a function/i.test(text)) {
    return "Could not set up OBS from here. Make sure OBS is installed and try again.";
  }
  if (/not ready/i.test(text)) return "OBS is still starting up. Give it a moment, then try again.";
  return text;
}

function withTimeout<T>(promise: Promise<T>, ms: number, label: string): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(`${label} timed out`)), ms);
    promise.then(
      (value) => { clearTimeout(timer); resolve(value); },
      (error) => { clearTimeout(timer); reject(error); },
    );
  });
}

/**
 * OBS accepts the WebSocket connection before it has finished loading its scenes, and
 * answers requests with "OBS is not ready" (code 207) until it has. That is temporary.
 * This uses its own short-lived connection, so the waiting never touches the app's shared
 * OBS connection or its request queue (which slows itself down after errors).
 * Resolves once OBS is ready, with whether our dock plugin is loaded.
 */
export async function waitForObsReady(
  url: string,
  password: string | undefined,
  cancelled: { current: boolean },
  onWaiting: (text: string) => void,
  timeoutMs = 120_000,
): Promise<{ bridgeLoaded: boolean }> {
  const deadline = Date.now() + timeoutMs;
  const client = new OBSWebSocket();
  let connected = false;
  let lastError: unknown = null;
  try {
    while (Date.now() < deadline) {
      if (cancelled.current) return { bridgeLoaded: false };
      try {
        if (!connected) {
          await withTimeout(client.connect(url, password, { rpcVersion: 1 }), 5000, "Connecting to OBS");
          connected = true;
          onWaiting("Waiting for OBS to finish starting…");
        }
        await withTimeout(client.call("GetVersion"), 5000, "OBS version check");
        await withTimeout(client.call("GetSceneList"), 5000, "OBS scene check");
        const kinds = await withTimeout(client.call("GetInputKindList"), 5000, "OBS plugin check");
        const list = Array.isArray(kinds?.inputKinds) ? kinds.inputKinds.map((k: unknown) => String(k)) : [];
        return { bridgeLoaded: list.includes("mce_bridge") };
      } catch (err) {
        lastError = err;
        console.warn("[Onboarding] Waiting for OBS:", err instanceof Error ? err.message : err);
        if (!connected) {
          try { await client.disconnect(); } catch { /* not connected yet */ }
        }
        await new Promise((r) => setTimeout(r, 1500));
      }
    }
    throw lastError instanceof Error ? lastError : new Error("OBS did not finish starting in time.");
  } finally {
    try { await client.disconnect(); } catch { /* already closed */ }
  }
}
