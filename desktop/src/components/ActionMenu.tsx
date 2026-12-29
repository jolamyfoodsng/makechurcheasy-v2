/**
 * ActionMenu.tsx — a button that opens a short list of actions ("…", "Profile Settings").
 *
 * The list is drawn on the page body so a scrolling panel can't cut it off, and opens upward when
 * there is no room below. Arrow keys, Home / End, Escape and Tab work, and only one can be open:
 * pressing anywhere outside closes it.
 */
import { Fragment, useCallback, useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import type { KeyboardEvent as ReactKeyboardEvent, ReactNode } from "react";
import { createPortal } from "react-dom";
import "./ActionMenu.css";

export interface ActionMenuItem {
  label: string;
  icon?: ReactNode;
  onSelect: () => void;
  disabled?: boolean;
  danger?: boolean;
  /** Draw a divider above this item. */
  divider?: boolean;
}

export interface ActionMenuProps {
  items: ActionMenuItem[];
  /** What the button shows. */
  children: ReactNode;
  className?: string;
  /** Needed when the button only shows an icon. */
  ariaLabel?: string;
  title?: string;
  disabled?: boolean;
}

const GAP = 4;
const EDGE = 8;

export default function ActionMenu({ items, children, className, ariaLabel, title, disabled }: ActionMenuProps) {
  const [open, setOpen] = useState(false);
  const [position, setPosition] = useState<{ left: number; top: number } | null>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const focusLastRef = useRef(false);
  const menuId = useId();
  const shown = open && !disabled;

  const close = useCallback((returnFocus: boolean) => {
    setOpen(false);
    setPosition(null);
    if (returnFocus) triggerRef.current?.focus();
  }, []);

  // Going live disables the button: don't bring the list back when the stream stops.
  useEffect(() => {
    if (disabled) close(false);
  }, [disabled, close]);

  useLayoutEffect(() => {
    if (!shown || !triggerRef.current || !menuRef.current) return;
    const trigger = triggerRef.current.getBoundingClientRect();
    const menu = menuRef.current.getBoundingClientRect();
    const below = trigger.bottom + GAP;
    const fitsBelow = below + menu.height <= window.innerHeight - EDGE;
    const top = fitsBelow ? below : trigger.top - GAP - menu.height;
    setPosition({
      left: Math.max(EDGE, Math.min(trigger.right - menu.width, window.innerWidth - menu.width - EDGE)),
      top: Math.max(EDGE, Math.min(top, window.innerHeight - menu.height - EDGE)),
    });
  }, [shown]);

  // Focus only once the list is in place, so the page never scrolls to an unplaced menu.
  const placed = position !== null;
  useEffect(() => {
    if (!shown || !placed) return;
    const buttons = menuRef.current?.querySelectorAll<HTMLButtonElement>("button:not(:disabled)");
    if (buttons?.length) buttons[focusLastRef.current ? buttons.length - 1 : 0].focus({ preventScroll: true });
  }, [shown, placed]);

  useEffect(() => {
    if (!shown) return;
    const onPointerDown = (event: PointerEvent) => {
      const target = event.target as Node;
      if (!menuRef.current?.contains(target) && !triggerRef.current?.contains(target)) close(false);
    };
    const onMove = (event: Event) => {
      if (event.target instanceof Node && menuRef.current?.contains(event.target)) return;
      close(false);
    };
    document.addEventListener("pointerdown", onPointerDown, true);
    window.addEventListener("resize", onMove);
    window.addEventListener("scroll", onMove, true);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown, true);
      window.removeEventListener("resize", onMove);
      window.removeEventListener("scroll", onMove, true);
    };
  }, [shown, close]);

  const onMenuKeyDown = (event: ReactKeyboardEvent) => {
    if (event.key === "Escape" || event.key === "Tab") {
      event.preventDefault();
      event.stopPropagation();
      close(true);
      return;
    }
    const buttons = Array.from(menuRef.current?.querySelectorAll<HTMLButtonElement>("button:not(:disabled)") ?? []);
    if (buttons.length === 0) return;
    const at = buttons.indexOf(document.activeElement as HTMLButtonElement);
    let next: number;
    if (event.key === "ArrowDown") next = (at + 1) % buttons.length;
    else if (event.key === "ArrowUp") next = at <= 0 ? buttons.length - 1 : at - 1;
    else if (event.key === "Home") next = 0;
    else if (event.key === "End") next = buttons.length - 1;
    else return;
    event.preventDefault();
    buttons[next].focus({ preventScroll: true });
  };

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        className={className}
        aria-label={ariaLabel}
        aria-haspopup="menu"
        aria-expanded={shown}
        aria-controls={shown ? menuId : undefined}
        title={title}
        disabled={disabled}
        onClick={() => {
          focusLastRef.current = false;
          if (open) close(true);
          else setOpen(true);
        }}
        onKeyDown={(event) => {
          if (event.key !== "ArrowDown" && event.key !== "ArrowUp") return;
          event.preventDefault();
          focusLastRef.current = event.key === "ArrowUp";
          setOpen(true);
        }}
      >
        {children}
      </button>
      {shown && createPortal(
        <div
          ref={menuRef}
          id={menuId}
          className="action-menu"
          role="menu"
          aria-label={ariaLabel}
          style={position ?? { left: 0, top: 0, visibility: "hidden" }}
          onKeyDown={onMenuKeyDown}
        >
          {items.map((item) => (
            <Fragment key={item.label}>
              {item.divider && <div className="action-menu__divider" role="separator" />}
              <button
                type="button"
                role="menuitem"
                tabIndex={-1}
                disabled={item.disabled}
                className={`action-menu__item${item.danger ? " action-menu__item--danger" : ""}`}
                onClick={() => {
                  // Focus goes back first, so a dialog opened here returns it to the button when it closes.
                  close(true);
                  item.onSelect();
                }}
              >
                {item.icon}
                <span>{item.label}</span>
              </button>
            </Fragment>
          ))}
        </div>,
        document.body,
      )}
    </>
  );
}
