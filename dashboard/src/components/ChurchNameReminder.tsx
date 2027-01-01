"use client";

import { useTranslations } from "next-intl";
import { useEffect, useState } from "react";
import { Church, X } from "lucide-react";
import { getChurchProfile, updateChurchProfile } from "@/lib/api";

const dismissKey = (userId: string) => `mce_church_name_reminder_closed:${userId}`;

/**
 * A small box asking for the church name, which sign-up doesn't ask for.
 * Shows only while the account has none, and stays away once closed (per account, on this browser).
 */
export function ChurchNameReminder({
  userId,
  churchName,
  onSaved,
}: {
  userId: string;
  churchName?: string | null;
  onSaved: () => Promise<void> | void;
}) {
  const say = useTranslations();
  const [visible, setVisible] = useState(false);
  const [name, setName] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const hasName = Boolean(churchName?.trim());

  useEffect(() => {
    setVisible(false);
    if (!userId || hasName) return;
    try {
      if (localStorage.getItem(dismissKey(userId))) return;
    } catch {
      // Storage unavailable: still show it.
    }
    // Older accounts can have the name on the church profile only. Don't ask them again.
    let cancelled = false;
    getChurchProfile(userId)
      .then((profile) => {
        if (!cancelled && !profile?.churchName?.trim()) setVisible(true);
      })
      .catch(() => {
        // Can't tell whether they already gave it, so don't nag.
      });
    return () => {
      cancelled = true;
    };
  }, [userId, hasName]);

  function close() {
    setVisible(false);
    try {
      localStorage.setItem(dismissKey(userId), "1");
    } catch {
      // Storage unavailable: it closes for this visit only.
    }
  }

  async function save(event: React.FormEvent) {
    event.preventDefault();
    const value = name.trim();
    if (!value || saving) return;
    setSaving(true);
    setError("");
    try {
      await updateChurchProfile(userId, { churchName: value });
    } catch {
      setError(say("ui.weCouldnTSaveThatPleaseTry"));
      setSaving(false);
      return;
    }
    setVisible(false);
    setSaving(false);
    await Promise.resolve(onSaved()).catch(() => undefined);
  }

  if (!visible) return null;

  return (
    <section
      aria-labelledby="church-name-reminder-title"
      className="relative flex flex-col gap-3 rounded-xl border border-border-subtle bg-surface p-4 pr-12 sm:flex-row sm:items-center sm:justify-between sm:gap-6 sm:pr-14"
    >
      <div className="flex items-start gap-3">
        <Church className="mt-0.5 h-5 w-5 shrink-0 text-brand-blue" aria-hidden="true" />
        <div>
          <h2 id="church-name-reminder-title" className="text-sm font-semibold text-text-primary">{say("ui.addYourChurchName")}</h2>
          <p className="mt-0.5 text-sm text-text-secondary">{say("ui.youCanChangeItAnyTimeIn")}</p>
        </div>
      </div>
      <form onSubmit={save} className="w-full sm:max-w-sm">
        <div className="flex gap-2">
          <input
            type="text"
            value={name}
            onChange={(event) => setName(event.target.value)}
            maxLength={200}
            autoComplete="organization"
            aria-label={say("ui.churchName")}
            aria-invalid={error ? true : undefined}
            aria-describedby={error ? "church-name-reminder-error" : undefined}
            placeholder={say("ui.egGraceFellowship")}
            className="h-11 min-w-0 flex-1 rounded-lg border border-border bg-surface px-3 text-base text-text-primary outline-none placeholder:text-text-muted focus:border-brand-blue focus:ring-2 focus:ring-brand-blue/20"
          />
          <button
            type="submit"
            disabled={saving || !name.trim()}
            className="h-11 shrink-0 cursor-pointer rounded-lg bg-brand-blue px-5 text-sm font-semibold text-white transition-colors hover:bg-brand-blue-dark focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-blue disabled:cursor-default disabled:opacity-50"
          >
            {saving ? say("ui.saving") : say("ui.save2")}
          </button>
        </div>
        {error && (
          <p id="church-name-reminder-error" role="alert" className="mt-1.5 text-sm font-medium text-red-600">{error}</p>
        )}
      </form>
      <button
        type="button"
        onClick={close}
        aria-label={say("ui.closeChurchNameReminder")}
        className="absolute right-1.5 top-1.5 flex h-10 w-10 cursor-pointer items-center justify-center rounded-lg text-text-muted transition-colors hover:bg-elevated hover:text-text-primary focus-visible:outline-2 focus-visible:outline-brand-blue"
      >
        <X className="h-4 w-4" aria-hidden="true" />
      </button>
    </section>
  );
}
