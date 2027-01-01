"use client";

import { useTranslations } from "next-intl";
import { useState } from "react";
import { Globe, ChevronDown } from "lucide-react";
import { usePathname } from "next/navigation";
import { normalizeLanguageValue } from "@/i18n/routing";
import { useAuth } from "@/contexts/AuthContext";
import { cn } from "@/lib/utils";
import { LanguageDialog, languageOwnName } from "./LanguageDialog";

export function LanguageSwitcher() {
  const say = useTranslations();
  const { mongoUser } = useAuth();
  const isAdmin = usePathname().startsWith("/admin");
  const [isOpen, setIsOpen] = useState(false);
  const currentCode = normalizeLanguageValue(mongoUser?.language || "en", mongoUser?.country);

  return (
    <>
      <button
        type="button"
        onClick={() => setIsOpen(true)}
        aria-haspopup="dialog"
        aria-label={`${say("ui.changeLanguage")}: ${languageOwnName(currentCode)}`}
        className={cn(
          "flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-sm font-medium transition-colors",
          isAdmin
            ? "text-slate-400 hover:bg-gray-800 hover:text-slate-300"
            : "text-slate-500 hover:bg-slate-100 hover:text-slate-700",
        )}
        title={say("ui.changeLanguage")}
      >
        <Globe className="w-5 h-5" aria-hidden="true" />
        <span className="hidden lg:inline whitespace-nowrap text-base">{languageOwnName(currentCode)}</span>
        <ChevronDown className="hidden lg:block w-4 h-4" aria-hidden="true" />
      </button>
      {isOpen && <LanguageDialog value={currentCode} dark={isAdmin} onClose={() => setIsOpen(false)} />}
    </>
  );
}
