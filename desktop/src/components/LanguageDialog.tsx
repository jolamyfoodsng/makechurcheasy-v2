import { useEffect, useId, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { Languages, Search } from "./icons/NativeIcons";
import ModalDialog from "./ModalDialog";
import { INTERFACE_LOCALES, type Locale } from "../i18n/localeCatalog";
import "./LanguageDialog.css";

/** "English (United States)" reads as "English": the app has one English. */
const shortName = (name: string) => name.replace(/\s*\(United States\)$/, "");

/** Lower case without accents, so "yoruba" finds "Yorùbá" and "francais" finds "Français". */
const searchable = (text: string) => text.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();

/** The language's own name, for the buttons that open this dialog. */
export function languageOwnName(code: string): string {
  const locale = INTERFACE_LOCALES.find((item) => item.code === code);
  return locale ? shortName(locale.nativeName) : code;
}

/** Languages whose own name, English name or code contains the search. An empty search lists them all. */
export function findLanguages(search: string): Locale[] {
  const query = searchable(search.trim());
  if (!query) return INTERFACE_LOCALES;
  return INTERFACE_LOCALES.filter((locale) =>
    [locale.nativeName, locale.name, locale.code].some((text) => searchable(text).includes(query)),
  );
}

interface LanguageDialogProps {
  /** The language in use now. */
  value: string;
  onSave: (code: string) => void;
  /** Cancel, Esc, the corner X and a click outside. Not used on first launch, where a language must be chosen. */
  onClose?: () => void;
  /** First launch: greets the person and has one Continue button. */
  welcome?: boolean;
  /** Called as soon as a language is picked, before it is saved. */
  onPreview?: (code: string) => void;
  zIndex?: number;
}

/** Choose the language of menus and buttons. Render it only while it is open. */
export function LanguageDialog({ value, onSave, onClose, welcome = false, onPreview, zIndex }: LanguageDialogProps) {
  const { t: tr } = useTranslation();
  const groupName = useId();
  const listRef = useRef<HTMLDivElement>(null);
  const [selected, setSelected] = useState(value);
  const [search, setSearch] = useState("");
  const shown = findLanguages(search);

  useEffect(() => {
    listRef.current?.querySelector("input:checked")?.closest("label")?.scrollIntoView?.({ block: "nearest" });
  }, []);

  const choose = (code: string) => {
    setSelected(code);
    onPreview?.(code);
  };

  const title = welcome ? tr("interfaceLanguagePrompt.title") : tr("ui.chooseAppLanguage");

  return (
    <ModalDialog
      className="language-dialog"
      icon={<Languages size={18} />}
      title={title}
      width={460}
      zIndex={zIndex}
      onClose={onClose}
      closeLabel={tr("worship.bulkImport.close")}
      onSubmit={() => onSave(selected)}
      extra={
        <>
          <div className="language-dialog__search">
            <input
              type="text"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              onKeyDown={(event) => {
                // While searching, Enter picks the first match; it must not save a language that is out of sight.
                if (event.key !== "Enter" || !search.trim()) return;
                event.preventDefault();
                if (shown[0]) choose(shown[0].code);
                setSearch("");
              }}
              placeholder={tr("ui.searchLanguages2")}
              aria-label={tr("ui.searchLanguages2")}
              autoComplete="off"
              spellCheck={false}
              autoFocus
            />
            {/* After the field: accessibility.css hides icons placed before one. */}
            <Search size={16} aria-hidden="true" />
          </div>
          <div className="language-dialog__list" role="radiogroup" aria-label={title} ref={listRef}>
            {shown.map((locale) => {
              const ownName = shortName(locale.nativeName);
              const englishName = shortName(locale.name);
              return (
                <label key={locale.code} className="language-dialog__row">
                  <span className="language-dialog__name" lang={locale.code}>{ownName}</span>
                  {englishName !== ownName && <span className="language-dialog__note">{englishName}</span>}
                  <input
                    type="radio"
                    name={groupName}
                    value={locale.code}
                    checked={locale.code === selected}
                    onChange={() => choose(locale.code)}
                  />
                </label>
              );
            })}
            {shown.length === 0 && <p className="language-dialog__empty" role="status">{tr("ui.noLanguagesFound")}</p>}
          </div>
        </>
      }
      hint={welcome ? tr("interfaceLanguagePrompt.helper") : undefined}
      actions={[
        ...(onClose ? [{ label: tr("ui.cancel"), onClick: onClose }] : []),
        {
          label: welcome ? tr("interfaceLanguagePrompt.continue") : tr("ui.saveLanguage"),
          variant: "primary" as const,
          onClick: () => onSave(selected),
        },
      ]}
    >
      {welcome ? tr("interfaceLanguagePrompt.description") : tr("ui.thisChangesMenusAndButtonsBibleTranslations")}
    </ModalDialog>
  );
}
