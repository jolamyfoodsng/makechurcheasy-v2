"use client";

/**
 * AdminUserSearch — a global "find a user" palette for the admin.
 * Opens with Cmd/Ctrl+K, or "/" when no field is focused. Searches the existing
 * GET /api/admin/users/search endpoint and opens /admin/users/<id>.
 *
 * Mount `<AdminUserSearch />` once in the admin layout and put `<AdminUserSearchButton />`
 * in the sidebar or header.
 */

import { useCallback, useEffect, useId, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Search } from "lucide-react";
import { AdminModal, describeAdminError } from "@/components/admin/AdminUi";

const OPEN_EVENT = "mce-admin-user-search:open";

interface SearchUser {
  id: string;
  name: string;
  email: string;
  churchName?: string;
  plan: string;
}

function isTypingTarget(target: EventTarget | null): boolean {
  const el = target as HTMLElement | null;
  if (!el || !el.tagName) return false;
  const tag = el.tagName;
  return tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT" || el.isContentEditable;
}

/** Opens the palette from anywhere (the button uses this). */
export function openAdminUserSearch() {
  window.dispatchEvent(new Event(OPEN_EVENT));
}

export function AdminUserSearch() {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<SearchUser[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [searched, setSearched] = useState("");
  const [active, setActive] = useState(0);
  const listId = useId();
  const requestRef = useRef(0);
  const listRef = useRef<HTMLUListElement>(null);

  const close = useCallback(() => {
    setOpen(false);
    setQuery("");
    setResults([]);
    setError(null);
    setSearched("");
    setActive(0);
  }, []);

  // Global shortcuts.
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        setOpen((value) => !value);
        return;
      }
      if (event.key === "/" && !event.metaKey && !event.ctrlKey && !event.altKey && !isTypingTarget(event.target)) {
        event.preventDefault();
        setOpen(true);
      }
    };
    const onOpen = () => setOpen(true);
    window.addEventListener("keydown", onKey);
    window.addEventListener(OPEN_EVENT, onOpen);
    return () => {
      window.removeEventListener("keydown", onKey);
      window.removeEventListener(OPEN_EVENT, onOpen);
    };
  }, []);

  // Debounced search, 200ms. A newer request cancels the meaning of an older one.
  useEffect(() => {
    if (!open) return;
    const q = query.trim();
    if (!q) {
      setResults([]);
      setError(null);
      setSearched("");
      setLoading(false);
      return;
    }
    setLoading(true);
    const id = (requestRef.current += 1);
    const timer = window.setTimeout(async () => {
      try {
        const res = await fetch(`/api/admin/users/search?q=${encodeURIComponent(q)}`, { credentials: "include" });
        const data = await res.json().catch(() => ({}));
        if (id !== requestRef.current) return;
        if (!res.ok) throw Object.assign(new Error(data?.error || ""), { status: res.status });
        setResults(Array.isArray(data.users) ? data.users : []);
        setError(null);
        setSearched(q);
        setActive(0);
      } catch (err) {
        if (id !== requestRef.current) return;
        setResults([]);
        setSearched("");
        setError(describeAdminError(err, (err as { status?: number })?.status, "The search failed"));
      } finally {
        if (id === requestRef.current) setLoading(false);
      }
    }, 200);
    return () => window.clearTimeout(timer);
  }, [query, open]);

  useEffect(() => {
    listRef.current?.querySelector<HTMLElement>(`[data-index="${active}"]`)?.scrollIntoView({ block: "nearest" });
  }, [active]);

  const choose = useCallback(
    (user: SearchUser | undefined) => {
      if (!user) return;
      close();
      router.push(`/admin/users/${user.id}`);
    },
    [close, router],
  );

  const onInputKeyDown = (event: React.KeyboardEvent<HTMLInputElement>) => {
    if (event.key === "ArrowDown") {
      event.preventDefault();
      if (results.length) setActive((value) => (value + 1) % results.length);
    } else if (event.key === "ArrowUp") {
      event.preventDefault();
      if (results.length) setActive((value) => (value - 1 + results.length) % results.length);
    } else if (event.key === "Enter") {
      event.preventDefault();
      choose(results[active]);
    }
  };

  const hasQuery = query.trim().length > 0;
  const optionId = (index: number) => `${listId}-option-${index}`;

  return (
    <AdminModal open={open} title="Search users" onClose={close}>
      <div style={{ display: "grid", gap: 10 }}>
        <label>
          <span className="adm-label">Name, email, church or referral code</span>
          <input
            role="combobox"
            aria-expanded={results.length > 0}
            aria-controls={listId}
            aria-autocomplete="list"
            aria-activedescendant={results.length > 0 ? optionId(active) : undefined}
            className="adm-input"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            onKeyDown={onInputKeyDown}
            placeholder="Start typing to search"
            autoComplete="off"
            spellCheck={false}
            data-autofocus
          />
        </label>

        <div aria-live="polite" style={{ fontSize: 12, color: "var(--mce-admin-text-muted)", minHeight: 16 }}>
          {loading ? "Searching…" : hasQuery && searched === query.trim() && !error ? `${results.length} ${results.length === 1 ? "user" : "users"} found. Use the up and down arrows, then Enter to open.` : ""}
        </div>

        {error ? (
          <div className="adm-banner adm-banner--danger" role="alert">
            <div style={{ flex: 1 }}>
              <strong>Search failed.</strong> {error}
            </div>
          </div>
        ) : null}

        <ul
          id={listId}
          ref={listRef}
          role="listbox"
          aria-label="Matching users"
          style={{ listStyle: "none", margin: 0, padding: 0, maxHeight: 320, overflowY: "auto", display: results.length ? "block" : "none" }}
        >
          {results.map((user, index) => (
            <li
              key={user.id}
              id={optionId(index)}
              role="option"
              aria-selected={index === active}
              data-index={index}
              onMouseEnter={() => setActive(index)}
              onClick={() => choose(user)}
              style={{
                display: "flex",
                alignItems: "center",
                justifyContent: "space-between",
                gap: 12,
                padding: "8px 10px",
                borderRadius: 8,
                cursor: "pointer",
                background: index === active ? "var(--mce-admin-surface-hover)" : "transparent",
                outline: index === active ? "1px solid var(--mce-admin-border-strong)" : undefined,
              }}
            >
              <span style={{ minWidth: 0 }}>
                <span style={{ display: "block", color: "var(--mce-admin-text)", fontWeight: 600, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                  {user.name || "Unnamed user"}
                </span>
                <span style={{ display: "block", fontSize: 12, color: "var(--mce-admin-text-muted)", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                  {user.email}
                  {user.churchName ? ` · ${user.churchName}` : ""}
                </span>
              </span>
              <span className={`adm-badge ${user.plan && user.plan !== "free" ? "adm-badge--info" : ""}`} style={{ textTransform: "capitalize" }}>
                {user.plan || "free"} plan
              </span>
            </li>
          ))}
        </ul>

        {!error && !loading && hasQuery && searched === query.trim() && results.length === 0 ? (
          <div className="adm-empty">No users match &ldquo;{query.trim()}&rdquo;. Try part of an email address or the church name.</div>
        ) : null}
        {!hasQuery ? <p className="adm-hint" style={{ margin: 0 }}>Press Esc to close. Opens from anywhere in the admin with Ctrl or Cmd+K, or /.</p> : null}
      </div>
    </AdminModal>
  );
}

/** A small "Search users ⌘K" button for the sidebar or header. */
export function AdminUserSearchButton({ className = "adm-btn adm-btn--sm", style }: { className?: string; style?: React.CSSProperties }) {
  const [hint, setHint] = useState("Ctrl K");
  useEffect(() => {
    if (/Mac|iPhone|iPad/.test(navigator.platform)) setHint("⌘K");
  }, []);
  return (
    <button type="button" className={className} style={style} onClick={openAdminUserSearch} aria-haspopup="dialog" aria-keyshortcuts="Control+K Meta+K">
      <Search className="h-3.5 w-3.5" aria-hidden="true" />
      Search users
      <kbd style={{ marginLeft: "auto", fontSize: 12, color: "var(--mce-admin-text-muted)" }}>{hint}</kbd>
    </button>
  );
}
