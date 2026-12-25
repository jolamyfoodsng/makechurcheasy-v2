import type OBSWebSocket from "obs-websocket-js";

/**
 * obs-websocket-js never settles requests that were waiting for an answer when the
 * connection dropped (OBS crashed, froze or was closed). Whatever awaited one then waited
 * forever, and so did every later send queued behind it, even after OBS came back.
 *
 * This makes those requests fail as soon as the connection closes.
 */
export function failPendingRequestsOnClose<T extends OBSWebSocket>(obs: T): T {
  const pending = new Set<(reason: Error) => void>();

  const track = <A extends unknown[], R>(send: (...args: A) => Promise<R>) =>
    (...args: A): Promise<R> =>
      new Promise<R>((resolve, reject) => {
        pending.add(reject);
        send(...args).then(
          (value) => { pending.delete(reject); resolve(value); },
          (error) => { pending.delete(reject); reject(error); },
        );
      });

  obs.call = track(obs.call.bind(obs) as (...args: unknown[]) => Promise<unknown>) as T["call"];
  obs.callBatch = track(obs.callBatch.bind(obs) as (...args: unknown[]) => Promise<unknown>) as T["callBatch"];

  obs.on("ConnectionClosed", () => {
    const waiting = [...pending];
    pending.clear();
    for (const reject of waiting) reject(new Error("OBS closed before it answered. Please try again."));
  });

  return obs;
}
