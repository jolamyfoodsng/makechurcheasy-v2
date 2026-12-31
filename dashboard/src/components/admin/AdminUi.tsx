"use client";

/**
 * AdminUi — the shared building blocks for every admin page.
 *
 * One page shell, one modal and confirm, one tab bar, one menu, one toast, one
 * skeleton, one error banner, one pagination bar and one date formatter, all on
 * the `--mce-admin-*` tokens and `.adm-*` classes in globals.css.
 */

import {
  useCallback,
  useEffect,
  useId,
  useRef,
  useState,
  type KeyboardEvent as ReactKeyboardEvent,
  type ReactNode,
} from "react";
import { createPortal } from "react-dom";
import { AlertTriangle, CheckCircle2, ChevronLeft, ChevronRight, Info, X } from "lucide-react";

/* ── Dates ─────────────────────────────────────────────────────────────── */

/** One date format for the whole admin: local time with the timezone named, so UTC server times are never ambiguous. */
export function formatAdminDate(value: string | number | Date | null | undefined, opts: { time?: boolean } = {}): string {
  if (value === null || value === undefined || value === "") return "—";
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) return "—";
  const withTime = opts.time !== false;
  return new Intl.DateTimeFormat("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
    ...(withTime ? { hour: "2-digit", minute: "2-digit", timeZoneName: "short" } : {}),
  }).format(date);
}

/* ── Page shell ────────────────────────────────────────────────────────── */

export function AdminPage({
  title,
  description,
  actions,
  children,
  wide,
}: {
  title: string;
  description?: ReactNode;
  actions?: ReactNode;
  children: ReactNode;
  wide?: boolean;
}) {
  // Next.js rewrites <title> after navigation, so keep ours until the page unmounts.
  useEffect(() => {
    const previous = document.title;
    const wanted = `${title} · Admin · MakeChurchEazy`;
    const apply = () => {
      if (document.title !== wanted) document.title = wanted;
    };
    apply();
    const node = document.querySelector("title");
    const observer = node ? new MutationObserver(apply) : null;
    if (node && observer) observer.observe(node, { childList: true, characterData: true, subtree: true });
    return () => {
      observer?.disconnect();
      document.title = previous;
    };
  }, [title]);

  return (
    <div className="adm-page" style={wide ? { maxWidth: 1600 } : undefined}>
      <header className="adm-header">
        <div>
          <h1 className="adm-title">{title}</h1>
          {description ? <p className="adm-subtitle">{description}</p> : null}
        </div>
        {actions ? <div style={{ display: "flex", flexWrap: "wrap", gap: 8, alignItems: "center" }}>{actions}</div> : null}
      </header>
      {children}
    </div>
  );
}

/* ── Loading and errors ────────────────────────────────────────────────── */

export function AdminSkeleton({ width = "100%", height = 14, style }: { width?: number | string; height?: number | string; style?: React.CSSProperties }) {
  return <span className="adm-skeleton" aria-hidden="true" style={{ width, height, ...style }} />;
}

export function AdminTableSkeleton({ rows = 6, columns = 5 }: { rows?: number; columns?: number }) {
  return (
    <div role="status" aria-label="Loading" style={{ display: "grid", gap: 10, padding: 16 }}>
      {Array.from({ length: rows }, (_, row) => (
        <div key={row} style={{ display: "grid", gridTemplateColumns: `repeat(${columns}, 1fr)`, gap: 12 }}>
          {Array.from({ length: columns }, (_, col) => (
            <AdminSkeleton key={col} height={16} />
          ))}
        </div>
      ))}
    </div>
  );
}

/** A failed load. Always show this instead of an empty state when `error` is set. */
export function AdminLoadError({ message, onRetry, what = "this page" }: { message?: string | null; onRetry?: () => void; what?: string }) {
  return (
    <div className="adm-banner adm-banner--danger" role="alert">
      <AlertTriangle className="h-4 w-4" style={{ flex: "none", marginTop: 2, color: "var(--mce-admin-danger)" }} aria-hidden="true" />
      <div style={{ flex: 1 }}>
        <strong>Could not load {what}.</strong>
        {message ? <span style={{ color: "var(--mce-admin-text-secondary)" }}> {message}</span> : null}
        <div style={{ color: "var(--mce-admin-text-secondary)" }}>This is not an empty list: nothing has been loaded. Check your connection or the API, then try again.</div>
      </div>
      {onRetry ? (
        <button type="button" className="adm-btn adm-btn--sm" onClick={onRetry}>
          Try again
        </button>
      ) : null}
    </div>
  );
}

export function AdminBanner({ tone = "info", children }: { tone?: "info" | "warning" | "danger" | "success"; children: ReactNode }) {
  const Icon = tone === "success" ? CheckCircle2 : tone === "info" ? Info : AlertTriangle;
  return (
    <div className={`adm-banner ${tone === "info" ? "" : `adm-banner--${tone}`}`} role={tone === "danger" ? "alert" : "status"}>
      <Icon className="h-4 w-4" style={{ flex: "none", marginTop: 2 }} aria-hidden="true" />
      <div style={{ flex: 1 }}>{children}</div>
    </div>
  );
}

/* ── Toasts ────────────────────────────────────────────────────────────── */

export type AdminToastTone = "success" | "error" | "info";
interface ToastItem {
  id: number;
  tone: AdminToastTone;
  message: string;
  action?: { label: string; onClick: () => void };
}

/**
 * `const { toasts, notify } = useAdminToast();` then render `{toasts}` once on the page.
 * Success and info clear after 6s. Errors stay until dismissed, so they can be read.
 */
export function useAdminToast() {
  const [items, setItems] = useState<ToastItem[]>([]);
  const counter = useRef(0);

  const dismiss = useCallback((id: number) => setItems((current) => current.filter((item) => item.id !== id)), []);

  const notify = useCallback(
    (tone: AdminToastTone, message: string, action?: ToastItem["action"]) => {
      const id = (counter.current += 1);
      setItems((current) => [...current.slice(-3), { id, tone, message, action }]);
      if (tone !== "error") window.setTimeout(() => dismiss(id), action ? 10000 : 6000);
    },
    [dismiss],
  );

  const toasts = (
    <div className="adm-toast-region">
      {items.map((item) => (
        <div
          key={item.id}
          className={`adm-banner ${item.tone === "error" ? "adm-banner--danger" : item.tone === "success" ? "adm-banner--success" : ""}`}
          role={item.tone === "error" ? "alert" : "status"}
          style={{ boxShadow: "0 12px 32px rgba(0,0,0,0.4)" }}
        >
          <div style={{ flex: 1 }}>{item.message}</div>
          {item.action ? (
            <button
              type="button"
              className="adm-btn adm-btn--sm"
              onClick={() => {
                item.action?.onClick();
                dismiss(item.id);
              }}
            >
              {item.action.label}
            </button>
          ) : null}
          <button type="button" className="adm-icon-btn" aria-label="Dismiss message" onClick={() => dismiss(item.id)}>
            <X className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        </div>
      ))}
    </div>
  );

  return { toasts, notify };
}

/** Turns an API failure into a short reason plus what to do next. */
export function describeAdminError(error: unknown, status?: number, fallback = "The request failed"): string {
  const message = error instanceof Error ? error.message : typeof error === "string" ? error : "";
  if (status === 401) return "Your session ended. Sign in again, then retry.";
  if (status === 403) return "Your account is not allowed to do this.";
  if (status === 429) return "Too many requests. Wait a moment, then retry.";
  if (status && status >= 500) return `${message || "The server had a problem"}. Try again; if it keeps happening, check Error logs.`;
  return message && message !== "Failed" ? message : `${fallback}. Try again.`;
}

/* ── Modal and confirm ─────────────────────────────────────────────────── */

const FOCUSABLE = 'a[href], button:not([disabled]), textarea:not([disabled]), input:not([disabled]), select:not([disabled]), [tabindex]:not([tabindex="-1"])';

/**
 * The one admin dialog: labelled, Esc closes it, focus is trapped and restored, the
 * page behind does not scroll. `dirty` stops a stray backdrop click from throwing away a
 * half-filled form (Esc and the buttons still close it).
 */
export function AdminModal({
  open,
  title,
  onClose,
  children,
  footer,
  size = "default",
  dirty = false,
  description,
}: {
  open: boolean;
  title: string;
  onClose: () => void;
  children: ReactNode;
  footer?: ReactNode;
  size?: "default" | "wide" | "xl";
  dirty?: boolean;
  description?: ReactNode;
}) {
  const titleId = useId();
  const descId = useId();
  const panelRef = useRef<HTMLDivElement>(null);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  useEffect(() => {
    if (!open) return;
    const previouslyFocused = document.activeElement as HTMLElement | null;
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const panel = panelRef.current;
    const first = panel?.querySelector<HTMLElement>("[data-autofocus]") || panel?.querySelector<HTMLElement>(FOCUSABLE);
    (first || panel)?.focus();
    return () => {
      document.body.style.overflow = overflow;
      previouslyFocused?.focus?.();
    };
  }, [open]);

  if (!open || typeof document === "undefined") return null;

  const onKeyDown = (event: ReactKeyboardEvent<HTMLDivElement>) => {
    if (event.key === "Escape") {
      event.stopPropagation();
      onCloseRef.current();
      return;
    }
    if (event.key !== "Tab") return;
    const nodes = Array.from(panelRef.current?.querySelectorAll<HTMLElement>(FOCUSABLE) || []);
    if (!nodes.length) return;
    const firstNode = nodes[0];
    const lastNode = nodes[nodes.length - 1];
    if (event.shiftKey && document.activeElement === firstNode) {
      event.preventDefault();
      lastNode.focus();
    } else if (!event.shiftKey && document.activeElement === lastNode) {
      event.preventDefault();
      firstNode.focus();
    }
  };

  return createPortal(
    <div
      className="adm-overlay"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget && !dirty) onClose();
      }}
    >
      <div
        ref={panelRef}
        className={`adm-modal ${size === "wide" ? "adm-modal--wide" : size === "xl" ? "adm-modal--xl" : ""}`}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        aria-describedby={description ? descId : undefined}
        tabIndex={-1}
        onKeyDown={onKeyDown}
      >
        <div className="adm-modal__head">
          <h2 id={titleId} className="adm-modal__title">
            {title}
          </h2>
          <button type="button" className="adm-icon-btn" aria-label={`Close ${title}`} onClick={onClose}>
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
        {description ? (
          <div id={descId} className="adm-modal__body" style={{ paddingBottom: 0 }}>
            {description}
          </div>
        ) : null}
        <div className="adm-modal__body">{children}</div>
        {footer ? <div className="adm-modal__foot">{footer}</div> : null}
      </div>
    </div>,
    document.body,
  );
}

/**
 * The one confirmation. Says what will happen, to whom, and (for anything big) makes the
 * admin type a phrase. Use instead of `window.confirm`.
 */
export function AdminConfirm({
  open,
  title,
  consequences,
  target,
  confirmLabel = "Confirm",
  cancelLabel = "Cancel",
  tone = "default",
  typedPhrase,
  busy = false,
  error,
  children,
  onConfirm,
  onCancel,
}: {
  open: boolean;
  title: string;
  /** What will happen. One short sentence, or a list of consequences. */
  consequences: ReactNode | string[];
  /** The thing being changed (user email, campaign name…), repeated so the admin sees the target. */
  target?: string;
  confirmLabel?: string;
  cancelLabel?: string;
  tone?: "default" | "danger";
  /** When set, the confirm button stays off until this exact text is typed. */
  typedPhrase?: string;
  busy?: boolean;
  error?: string | null;
  children?: ReactNode;
  onConfirm: () => void;
  onCancel: () => void;
}) {
  const [typed, setTyped] = useState("");
  useEffect(() => {
    if (!open) setTyped("");
  }, [open]);
  const typedOk = !typedPhrase || typed.trim() === typedPhrase;

  return (
    <AdminModal
      open={open}
      title={title}
      onClose={busy ? () => undefined : onCancel}
      dirty={Boolean(typed)}
      footer={
        <>
          <button type="button" className="adm-btn" onClick={onCancel} disabled={busy} data-autofocus>
            {cancelLabel}
          </button>
          <button
            type="button"
            className={`adm-btn ${tone === "danger" ? "adm-btn--danger-solid" : "adm-btn--primary"}`}
            onClick={onConfirm}
            disabled={busy || !typedOk}
          >
            {busy ? "Working…" : confirmLabel}
          </button>
        </>
      }
    >
      {Array.isArray(consequences) ? (
        <ul className="adm-consequences">
          {consequences.map((line) => (
            <li key={line}>{line}</li>
          ))}
        </ul>
      ) : (
        <p>{consequences}</p>
      )}
      {target ? <div className="adm-target">{target}</div> : null}
      {children}
      {typedPhrase ? (
        <label style={{ display: "block", marginTop: 12 }}>
          <span className="adm-label">
            Type <code className="adm-code">{typedPhrase}</code> to confirm
          </span>
          <input className="adm-input" value={typed} onChange={(event) => setTyped(event.target.value)} autoComplete="off" spellCheck={false} />
        </label>
      ) : null}
      {error ? (
        <div className="adm-banner adm-banner--danger" role="alert" style={{ marginTop: 12 }}>
          {error}
        </div>
      ) : null}
    </AdminModal>
  );
}

/* ── Tabs ──────────────────────────────────────────────────────────────── */

export interface AdminTabItem<T extends string = string> {
  id: T;
  label: string;
  badge?: ReactNode;
}

/** Real tab semantics: roles, aria-selected, arrow keys, Home and End. */
export function AdminTabs<T extends string>({
  tabs,
  value,
  onChange,
  label,
  idPrefix = "adm-tab",
}: {
  tabs: AdminTabItem<T>[];
  value: T;
  onChange: (id: T) => void;
  label: string;
  idPrefix?: string;
}) {
  const onKeyDown = (event: ReactKeyboardEvent<HTMLDivElement>) => {
    const index = tabs.findIndex((tab) => tab.id === value);
    let next = index;
    if (event.key === "ArrowRight") next = (index + 1) % tabs.length;
    else if (event.key === "ArrowLeft") next = (index - 1 + tabs.length) % tabs.length;
    else if (event.key === "Home") next = 0;
    else if (event.key === "End") next = tabs.length - 1;
    else return;
    event.preventDefault();
    onChange(tabs[next].id);
    document.getElementById(`${idPrefix}-${tabs[next].id}`)?.focus();
  };

  return (
    <div className="adm-tabs" role="tablist" aria-label={label} onKeyDown={onKeyDown} style={{ overflowX: "auto" }}>
      {tabs.map((tab) => (
        <button
          key={tab.id}
          id={`${idPrefix}-${tab.id}`}
          type="button"
          role="tab"
          aria-selected={tab.id === value}
          aria-controls={`${idPrefix}-panel-${tab.id}`}
          tabIndex={tab.id === value ? 0 : -1}
          className={`adm-tab ${tab.id === value ? "adm-tab--active" : ""}`}
          onClick={() => onChange(tab.id)}
        >
          {tab.label}
          {tab.badge ? <span style={{ marginLeft: 6 }}>{tab.badge}</span> : null}
        </button>
      ))}
    </div>
  );
}

/* ── Overflow menu ─────────────────────────────────────────────────────── */

export interface AdminMenuItem {
  label: string;
  onSelect?: () => void;
  href?: string;
  tone?: "danger";
  disabled?: boolean;
  /** A small group heading shown above this item. */
  group?: string;
  /** A divider shown above this item. */
  separator?: boolean;
}

/** A menu button that closes on choice, outside click and Esc, and announces itself. */
export function AdminMenu({ label, items, trigger }: { label: string; items: AdminMenuItem[]; trigger?: ReactNode }) {
  const [open, setOpen] = useState(false);
  const [pos, setPos] = useState<{ top?: number; bottom?: number; right: number } | null>(null);
  const rootRef = useRef<HTMLDivElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const menuId = useId();

  // The panel is portalled with fixed positioning so a table wrapper with overflow cannot clip it.
  const place = useCallback(() => {
    const rect = rootRef.current?.getBoundingClientRect();
    if (!rect) return;
    const right = Math.max(8, window.innerWidth - rect.right);
    const spaceBelow = window.innerHeight - rect.bottom;
    setPos(spaceBelow < 320 && rect.top > spaceBelow ? { bottom: window.innerHeight - rect.top + 4, right } : { top: rect.bottom + 4, right });
  }, []);

  useEffect(() => {
    if (!open) return;
    place();
    window.addEventListener("resize", place);
    window.addEventListener("scroll", place, true);
    return () => {
      window.removeEventListener("resize", place);
      window.removeEventListener("scroll", place, true);
    };
  }, [open, place]);

  useEffect(() => {
    if (!open) return;
    const onPointer = (event: MouseEvent) => {
      const target = event.target as Node;
      if (!rootRef.current?.contains(target) && !panelRef.current?.contains(target)) setOpen(false);
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setOpen(false);
        rootRef.current?.querySelector<HTMLElement>("[aria-haspopup]")?.focus();
      }
    };
    document.addEventListener("mousedown", onPointer);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onPointer);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  const onPanelKeyDown = (event: ReactKeyboardEvent<HTMLDivElement>) => {
    if (event.key !== "ArrowDown" && event.key !== "ArrowUp") return;
    const nodes = Array.from(event.currentTarget.querySelectorAll<HTMLElement>("[role=menuitem]:not(:disabled)"));
    const index = nodes.indexOf(document.activeElement as HTMLElement);
    const next = event.key === "ArrowDown" ? (index + 1) % nodes.length : (index - 1 + nodes.length) % nodes.length;
    event.preventDefault();
    nodes[next]?.focus();
  };

  return (
    <div className="adm-menu" ref={rootRef}>
      <button
        type="button"
        className={trigger ? "adm-btn adm-btn--sm" : "adm-btn adm-btn--sm"}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={open ? menuId : undefined}
        aria-label={trigger ? label : undefined}
        onClick={() => setOpen((value) => !value)}
      >
        {trigger || label}
      </button>
      {open && pos && typeof document !== "undefined"
        ? createPortal(
        <div
          id={menuId}
          ref={panelRef}
          className="adm-menu__panel"
          role="menu"
          aria-label={label}
          onKeyDown={onPanelKeyDown}
          style={{ position: "fixed", top: pos.top, bottom: pos.bottom, right: pos.right, left: "auto", maxHeight: "calc(100dvh - 16px)", overflowY: "auto" }}
        >
          {items.map((item, index) => (
            <div key={`${item.label}-${index}`}>
              {item.separator ? <div className="adm-menu__sep" role="separator" /> : null}
              {item.group ? <div className="adm-menu__group">{item.group}</div> : null}
              {item.href ? (
                <a role="menuitem" className={`adm-menu__item ${item.tone === "danger" ? "adm-menu__item--danger" : ""}`} href={item.href} onClick={() => setOpen(false)}>
                  {item.label}
                </a>
              ) : (
                <button
                  type="button"
                  role="menuitem"
                  className={`adm-menu__item ${item.tone === "danger" ? "adm-menu__item--danger" : ""}`}
                  disabled={item.disabled}
                  onClick={() => {
                    setOpen(false);
                    item.onSelect?.();
                  }}
                >
                  {item.label}
                </button>
              )}
            </div>
          ))}
        </div>,
        document.body,
      )
        : null}
    </div>
  );
}

/* ── Pagination ────────────────────────────────────────────────────────── */

/** Page numbers to offer: first, last and the ones around the current page. 0 marks a gap. */
function pageNumbers(page: number, pages: number): number[] {
  const shown = Array.from({ length: pages }, (_, i) => i + 1)
    .filter((n) => n === 1 || n === pages || Math.abs(n - page) <= 1 || (page <= 3 && n <= 4) || (page >= pages - 2 && n >= pages - 3));
  return shown.flatMap((n, i) => (i > 0 && n - shown[i - 1] > 1 ? [0, n] : [n]));
}

export function AdminPagination({
  page,
  pageSize,
  total,
  onPage,
  noun = "items",
}: {
  page: number;
  pageSize: number;
  total: number;
  onPage: (page: number) => void;
  noun?: string;
}) {
  const pages = Math.max(1, Math.ceil(total / pageSize));
  const from = total === 0 ? 0 : (page - 1) * pageSize + 1;
  const to = Math.min(total, page * pageSize);
  return (
    <nav className="adm-pager" aria-label="Pagination">
      <span aria-live="polite">
        {from.toLocaleString("en-GB")}–{to.toLocaleString("en-GB")} of {total.toLocaleString("en-GB")} {noun}
      </span>
      <span style={{ display: "inline-flex", flexWrap: "wrap", alignItems: "center", gap: 6 }}>
        <button type="button" className="adm-icon-btn" aria-label="Previous page" disabled={page <= 1} onClick={() => onPage(page - 1)}>
          <ChevronLeft className="h-4 w-4" aria-hidden="true" />
        </button>
        {pageNumbers(page, pages).map((n, i) => (n === 0 ? (
          <span key={`gap-${i}`} aria-hidden="true">…</span>
        ) : (
          <button
            key={n}
            type="button"
            className={`adm-btn adm-btn--sm ${n === page ? "adm-btn--primary" : "adm-btn--ghost"}`}
            aria-label={`Page ${n}`}
            aria-current={n === page ? "page" : undefined}
            onClick={() => n !== page && onPage(n)}
          >
            {n}
          </button>
        )))}
        <button type="button" className="adm-icon-btn" aria-label="Next page" disabled={page >= pages} onClick={() => onPage(page + 1)}>
          <ChevronRight className="h-4 w-4" aria-hidden="true" />
        </button>
      </span>
    </nav>
  );
}

/* ── URL-backed state (filters, tabs, pages survive refresh and Back) ──── */

/** Reads and writes one query-string value without a navigation, so state survives refresh and shares as a link. */
export function useQueryState(key: string, initial: string): [string, (value: string) => void] {
  const [value, setValue] = useState(initial);

  useEffect(() => {
    const read = () => setValue(new URLSearchParams(window.location.search).get(key) ?? initial);
    read();
    window.addEventListener("popstate", read);
    return () => window.removeEventListener("popstate", read);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);

  const update = useCallback(
    (next: string) => {
      setValue(next);
      const params = new URLSearchParams(window.location.search);
      if (!next || next === initial) params.delete(key);
      else params.set(key, next);
      const query = params.toString();
      window.history.replaceState(null, "", `${window.location.pathname}${query ? `?${query}` : ""}`);
    },
    [key, initial],
  );

  return [value, update];
}
