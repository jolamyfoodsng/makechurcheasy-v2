"use client";

import { useCallback, useState } from "react";
import { CheckCircle2, Loader2, Search } from "lucide-react";
import { AdminModal } from "@/components/admin/AdminUi";

interface FoundUser {
  id: string;
  name?: string;
  email?: string;
  churchName?: string;
  plan?: string;
}

export type AssignReferralMode = "set_referrer" | "add_referee";

/** Links two existing accounts as referrer and referred user. Sends no email. */
export default function AssignReferralDialog({
  user,
  mode,
  onClose,
  onLinked,
}: {
  user: { id: string; name: string; email: string };
  mode: AssignReferralMode;
  onClose: () => void;
  onLinked: () => void;
}) {
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<FoundUser[]>([]);
  const [searching, setSearching] = useState(false);
  const [searchError, setSearchError] = useState("");
  const [selected, setSelected] = useState<FoundUser | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  const search = useCallback(
    async (value: string) => {
      setQuery(value);
      setSearchError("");
      const q = value.trim();
      if (!q) {
        setResults([]);
        return;
      }
      setSearching(true);
      try {
        const res = await fetch(`/api/admin/users/search?q=${encodeURIComponent(q)}`, { credentials: "include" });
        if (!res.ok) throw new Error(`The search answered ${res.status}.`);
        const data = await res.json();
        setResults((data.users || []).filter((u: FoundUser) => u.id !== user.id));
      } catch (err) {
        setSearchError(err instanceof Error ? err.message : "The search failed. Try again.");
      } finally {
        setSearching(false);
      }
    },
    [user.id],
  );

  const submit = async () => {
    if (!selected) return;
    setSaving(true);
    setError("");
    setSuccess("");
    try {
      const referrerUserId = mode === "set_referrer" ? selected.id : user.id;
      const referredUserId = mode === "set_referrer" ? user.id : selected.id;
      const res = await fetch("/api/admin/referrals", {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ referrerUserId, referredUserId }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to assign referral");
      setSuccess("Referral linked. No email was sent.");
      onLinked();
      setTimeout(onClose, 1200);
    } catch (err: any) {
      setError(err?.message || "Failed to assign referral");
    } finally {
      setSaving(false);
    }
  };

  const who = mode === "set_referrer" ? "referrer" : "referred user";
  return (
    <AdminModal
      open
      title={mode === "set_referrer" ? `Assign referrer to ${user.name || user.email}` : `Add account referred by ${user.name || user.email}`}
      description={
        <p className="adm-hint">
          {mode === "set_referrer"
            ? "Search every account by name or email to choose who invited this user."
            : "Search every account by name or email to link another user as referred by this user."}{" "}
          No email is sent; the change shows at once.
        </p>
      }
      dirty={!!selected || !!query}
      onClose={onClose}
      footer={
        <>
          <button type="button" className="adm-btn" onClick={onClose}>
            Cancel
          </button>
          <button type="button" className="adm-btn adm-btn--primary" onClick={() => void submit()} disabled={!selected || saving}>
            {saving ? <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" /> : null}
            {saving ? "Linking…" : "Link referral (no email)"}
          </button>
        </>
      }
    >
      <div style={{ display: "grid", gap: 12 }}>
        <label>
          <span className="adm-label">Search {who} by name or email</span>
          <span className="relative block">
            <Search className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-(--mce-admin-text-muted)" aria-hidden="true" />
            <input
              className="adm-input"
              style={{ paddingLeft: 36 }}
              value={query}
              onChange={(e) => void search(e.target.value)}
              placeholder="Type a name, email or church"
              data-autofocus
            />
          </span>
        </label>
        {searching ? <p className="adm-hint">Searching…</p> : null}
        {searchError ? (
          <div className="adm-banner adm-banner--danger" role="alert">
            {searchError}
          </div>
        ) : null}

        {results.length > 0 && (
          <ul className="max-h-48 overflow-y-auto rounded-xl border border-(--mce-admin-border) p-1" style={{ listStyle: "none", margin: 0 }}>
            {results.map((u) => {
              const isSelected = selected?.id === u.id;
              return (
                <li key={u.id}>
                  <button
                    type="button"
                    aria-pressed={isSelected}
                    onClick={() => setSelected(u)}
                    className={`w-full p-2.5 rounded-lg flex items-center justify-between gap-3 text-left ${isSelected ? "bg-(--mce-admin-accent)/15" : "hover:bg-(--mce-admin-surface-hover)"}`}
                  >
                    <span className="min-w-0">
                      <span className="block text-sm font-semibold text-(--mce-admin-text) truncate">{u.name || "Unnamed user"}</span>
                      <span className="block text-xs text-(--mce-admin-text-secondary) truncate">{u.email}</span>
                      {u.churchName && <span className="block text-xs text-(--mce-admin-text-muted) truncate">{u.churchName}</span>}
                    </span>
                    <span className="shrink-0 flex items-center gap-2">
                      <span className="adm-badge">{u.plan}</span>
                      {isSelected ? <CheckCircle2 className="w-4 h-4 text-(--mce-admin-success)" aria-label="Selected" /> : <span className="text-xs text-(--mce-admin-accent-bright)">Select</span>}
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
        )}

        {query && !searching && !searchError && results.length === 0 && <p className="adm-hint">No matching users found.</p>}

        {selected && (
          <div className="adm-banner adm-banner--success">
            <div>
              <p className="adm-label">Selected {who}</p>
              <strong>{selected.name || "Unnamed user"}</strong>
              <p className="adm-hint">{selected.email}</p>
            </div>
          </div>
        )}
        {error ? (
          <div className="adm-banner adm-banner--danger" role="alert">
            {error}
          </div>
        ) : null}
        {success ? (
          <div className="adm-banner adm-banner--success" role="status">
            {success}
          </div>
        ) : null}
      </div>
    </AdminModal>
  );
}
