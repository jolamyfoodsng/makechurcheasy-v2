"use client";

import { useTranslations } from "next-intl";
import { useEffect, useId, useRef, useState } from "react";
import { Languages, Loader2, Search, X } from "lucide-react";
import { LOCALES, type Locale } from "@/i18n/routing";
import { updateUser } from "@/lib/api";
import { useAuth } from "@/contexts/AuthContext";
import { cn } from "@/lib/utils";

/** "Français (France)" reads as "Français": each language is offered once. */
const shortName = (name: string) => name.replace(/\s*\([^)]*\)$/, "");

/** Lower case without accents, so "yoruba" finds "Yorùbá" and "francais" finds "Français". */
const searchable = (text: string) => text.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();

const baseOf = (code: string) => code.split("-")[0].toLowerCase();

function findLocale(code: string): Locale | undefined {
  return LOCALES.find((locale) => locale.code === code) ?? LOCALES.find((locale) => baseOf(locale.code) === baseOf(code));
}

/** The language's own name, for the buttons that open this dialog. */
export function languageOwnName(code: string): string {
  return shortName((findLocale(code) ?? LOCALES[0]).nativeName);
}

interface LanguageDialogProps {
  /** The language in use now. */
  value: string;
  onClose: () => void;
  /** Runs after the language is saved on the account. Without it the page loads again in the new language. */
  onSaved?: (code: string) => void | Promise<void>;
  /** The admin pages are dark. */
  dark?: boolean;
}

/** Choose the language of the dashboard. Saves it on the account. Render it only while it is open. */
export function LanguageDialog({ value, onClose, onSaved, dark = false }: LanguageDialogProps) {
  const say = useTranslations();
  const { mongoUser } = useAuth();
  const titleId = useId();
  const groupName = useId();
  const dialogRef = useRef<HTMLDialogElement>(null);
  const searchRef = useRef<HTMLInputElement>(null);
  const [selected, setSelected] = useState(() => findLocale(value)?.code ?? LOCALES[0].code);
  const [search, setSearch] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  const query = searchable(search.trim());
  const shown = LOCALES.filter((locale) =>
    [shortName(locale.nativeName), shortName(locale.name), locale.code].some((text) => searchable(text).includes(query)),
  );

  // showModal keeps the keyboard inside and draws above everything, even from inside the blurred top bar.
  useEffect(() => {
    const dialog = dialogRef.current;
    if (dialog && !dialog.open) dialog.showModal();
    searchRef.current?.focus();
    dialog?.querySelector("input:checked")?.closest("label")?.scrollIntoView({ block: "nearest" });
  }, []);

  async function handleSave() {
    if (!mongoUser?._id) {
      setError(say("ui.couldNotIdentifyYourAccountPleaseTry"));
      return;
    }
    setSaving(true);
    setError("");
    try {
      await updateUser(mongoUser._id, { language: selected });
    } catch {
      setError(say("ui.couldNotSaveYourLanguagePleaseTry"));
      setSaving(false);
      return;
    }
    document.cookie = `NEXT_LOCALE=${selected}; path=/; max-age=${365 * 24 * 60 * 60}; SameSite=Lax`;
    if (!onSaved) {
      window.location.reload();
      return;
    }
    await onSaved(selected);
    onClose();
  }

  const close = () => {
    if (!saving) onClose();
  };

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby={titleId}
      onCancel={(event) => {
        event.preventDefault();
        close();
      }}
      onClick={(event) => {
        event.stopPropagation();
        if (event.target === event.currentTarget) close();
      }}
      className={cn(
        "m-auto w-[calc(100%-2rem)] max-w-[460px] rounded-2xl border p-0 text-left shadow-2xl backdrop:bg-slate-900/60",
        dark ? "border-slate-700 bg-gray-900 text-slate-100" : "border-slate-200 bg-white text-slate-900",
      )}
    >
      <div className="p-6">
        <div className="flex items-center gap-3">
          <span
            className={cn(
              "flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border",
              dark ? "border-indigo-500/40 bg-indigo-500/15 text-indigo-300" : "border-blue-200 bg-blue-50 text-blue-600",
            )}
          >
            <Languages className="h-5 w-5" aria-hidden="true" />
          </span>
          <h2 id={titleId} className="flex-1 text-lg font-bold">{say("ui.chooseYourLanguage")}</h2>
          <button
            type="button"
            onClick={close}
            aria-label={say("common.close")}
            className={cn(
              "-mr-2 rounded-lg p-2 transition-colors",
              dark ? "text-slate-400 hover:bg-gray-800 hover:text-slate-100" : "text-slate-500 hover:bg-slate-100 hover:text-slate-900",
            )}
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <p className={cn("mt-2 text-sm leading-relaxed", dark ? "text-slate-400" : "text-slate-600")}>
          {say("ui.thisChangesMenusAndButtonsBibleTranslations")}
        </p>

        <div className="relative mt-4">
          <Search
            className={cn("pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2", dark ? "text-slate-400" : "text-slate-500")}
            aria-hidden="true"
          />
          <input
            ref={searchRef}
            type="text"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            onKeyDown={(event) => {
              // Enter picks the first match; Save language then saves it.
              if (event.key !== "Enter") return;
              event.preventDefault();
              if (query && shown[0]) {
                setSelected(shown[0].code);
                setSearch("");
              }
            }}
            placeholder={say("ui.searchLanguages")}
            aria-label={say("ui.searchLanguages")}
            autoComplete="off"
            spellCheck={false}
            className={cn(
              "h-11 w-full rounded-xl border pl-10 pr-3 text-sm outline-none focus:ring-2",
              dark
                ? "border-slate-700 bg-gray-800 text-slate-100 placeholder:text-slate-400 focus:border-indigo-400 focus:ring-indigo-400/20"
                : "border-slate-200 bg-white text-slate-900 placeholder:text-slate-500 focus:border-blue-500 focus:ring-blue-500/20",
            )}
          />
        </div>

        {/* Tall enough for every language, shorter in a low window. Fixed, so the dialog doesn't jump while searching. */}
        <div
          role="radiogroup"
          aria-labelledby={titleId}
          className="mt-3 h-[clamp(92px,calc(100vh-360px),324px)] overflow-y-auto pr-1.5"
        >
          {shown.map((locale) => {
            const ownName = shortName(locale.nativeName);
            const englishName = shortName(locale.name);
            return (
              <label
                key={locale.code}
                className={cn(
                  "flex min-h-[46px] cursor-pointer items-center gap-3 border px-3 text-sm",
                  "has-[:focus-visible]:outline has-[:focus-visible]:outline-2 has-[:focus-visible]:-outline-offset-2",
                  locale.code === selected
                    ? dark ? "rounded-lg border-indigo-400 bg-indigo-500/15" : "rounded-lg border-blue-600 bg-blue-50"
                    : dark ? "border-transparent border-b-slate-700 hover:bg-gray-800" : "border-transparent border-b-slate-200 hover:bg-slate-50",
                )}
              >
                <span className="font-semibold" lang={locale.code}>{ownName}</span>
                {englishName !== ownName && (
                  <span className={cn("text-[13px]", dark ? "text-slate-400" : "text-slate-500")}>{englishName}</span>
                )}
                <input
                  type="radio"
                  name={groupName}
                  value={locale.code}
                  checked={locale.code === selected}
                  onChange={() => setSelected(locale.code)}
                  disabled={saving}
                  className={cn("ml-auto h-4 w-4 shrink-0 cursor-pointer outline-none", dark ? "accent-indigo-400" : "accent-blue-600")}
                />
              </label>
            );
          })}
          {shown.length === 0 && (
            <p role="status" className={cn("px-3 py-6 text-center text-sm", dark ? "text-slate-400" : "text-slate-500")}>
              {say("ui.noLanguagesFound")}
            </p>
          )}
        </div>

        {error && (
          <p role="alert" className={cn("mt-3 text-sm", dark ? "text-red-400" : "text-red-600")}>{error}</p>
        )}

        <div className={cn("mt-4 flex justify-end gap-3 border-t pt-4", dark ? "border-slate-700" : "border-slate-200")}>
          <button
            type="button"
            onClick={close}
            disabled={saving}
            className={cn(
              "h-11 rounded-xl border px-4 text-sm font-semibold transition-colors disabled:opacity-50",
              dark ? "border-slate-700 text-slate-200 hover:bg-gray-800" : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50",
            )}
          >
            {say("common.cancel")}
          </button>
          <button
            type="button"
            onClick={() => void handleSave()}
            disabled={saving}
            className={cn(
              "inline-flex h-11 items-center gap-2 rounded-xl px-4 text-sm font-semibold text-white transition-colors disabled:opacity-50",
              dark ? "bg-indigo-600 hover:bg-indigo-700" : "bg-blue-600 hover:bg-blue-700",
            )}
          >
            {saving && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
            {say("ui.saveLanguage")}
          </button>
        </div>
      </div>
    </dialog>
  );
}
