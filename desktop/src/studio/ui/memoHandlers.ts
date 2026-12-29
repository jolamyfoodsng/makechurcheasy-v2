/**
 * memoHandlers.ts — keeps parts of the Studio from redrawing when nothing they show has changed.
 *
 * The Studio page redraws on every verse click and passes new functions down each time, so a plain
 * memo() would never help. memoHandlers(Component) redraws the component only when something other
 * than a function changes. Its handlers stay the same functions, and always call the newest ones.
 *
 * Only for handlers (onClick and the like). A function the component calls while drawing would not
 * make it redraw when its answer changes.
 */
import { createElement, memo, useRef, type ComponentType, type FunctionComponent } from "react";

type AnyFunction = (...args: unknown[]) => unknown;
type Props = Record<string, unknown>;

/** Returns a function that swaps each handler in the props for one that never changes. */
export function createStableHandlers(): (props: Props) => Props {
  let latest: Props = {};
  const stable = new Map<string, AnyFunction>();
  return (props) => {
    latest = props;
    const out: Props = {};
    for (const [name, value] of Object.entries(props)) {
      if (typeof value !== "function") {
        out[name] = value;
        continue;
      }
      let handler = stable.get(name);
      if (!handler) {
        handler = (...args) => (latest[name] as AnyFunction | undefined)?.(...args);
        stable.set(name, handler);
      }
      out[name] = handler;
    }
    return out;
  };
}

export function memoHandlers<P extends object>(Component: ComponentType<P>): FunctionComponent<P> {
  const Inner = memo(Component) as unknown as ComponentType<Props>;
  function WithStableHandlers(props: P) {
    const swap = useRef<ReturnType<typeof createStableHandlers> | null>(null);
    swap.current ??= createStableHandlers();
    return createElement(Inner, swap.current(props as Props));
  }
  WithStableHandlers.displayName = `memoHandlers(${Component.displayName || Component.name || "Component"})`;
  return WithStableHandlers;
}
