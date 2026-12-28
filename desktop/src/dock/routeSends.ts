/**
 * routeSends.ts — sends one item to several outputs at the same moment.
 *
 * Every output starts right away and runs on its own, so a slow or missing scene never holds up the
 * others (or MCE Presentation), and a failure says which output it was.
 */
export interface RouteSend {
  /** The scene (or MCE Presentation), as the operator knows it. */
  name: string;
  run: () => Promise<unknown>;
}

export interface RouteSendResult {
  /** Outputs that were updated. */
  sent: string[];
  /** What to show the operator, naming each output that failed. Null when every output was updated. */
  error: string | null;
}

const messageOf = (error: unknown): string => (error instanceof Error ? error.message : String(error));

/** Start every send together and wait for all of them. Never throws. */
export async function settleRouteSends(sends: RouteSend[]): Promise<RouteSendResult> {
  // The async wrapper turns a send that throws straight away into a normal failure.
  const results = await Promise.allSettled(sends.map(async (send) => { await send.run(); }));
  const sent: string[] = [];
  const failures: string[] = [];
  results.forEach((result, index) => {
    if (result.status === "fulfilled") sent.push(sends[index].name);
    else failures.push(`${sends[index].name}: ${messageOf(result.reason)}`);
  });
  return { sent, error: failures.length > 0 ? failures.join(" · ") : null };
}

/** Like settleRouteSends, for callers where one failed output means the send failed. */
export async function runRouteSends(sends: RouteSend[]): Promise<void> {
  const { error } = await settleRouteSends(sends);
  if (error) throw new Error(error);
}

/**
 * Send to MCE Presentation and the chosen scenes at the same moment.
 *
 * With MCE Presentation in the send, the result comes back as soon as it is done, so the next click
 * never waits for a slow scene; a scene that fails is passed to `onSceneError`. Without it, the
 * scenes are the whole output, so they are awaited and a failure is thrown.
 */
export async function sendToPresentationAndScenes<T>(options: {
  presentation?: () => Promise<T>;
  scenes: () => Promise<unknown>;
  onSceneError: (message: string) => void;
}): Promise<T | null> {
  const scenes = (async () => { await options.scenes(); })();
  if (!options.presentation) {
    await scenes;
    return null;
  }
  const presentation = options.presentation();
  void (async () => {
    try {
      await scenes;
    } catch (error) {
      await Promise.allSettled([presentation]);
      options.onSceneError(messageOf(error));
    }
  })();
  return presentation;
}
