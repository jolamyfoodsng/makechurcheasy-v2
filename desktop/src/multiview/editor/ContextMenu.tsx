/** ContextMenu.tsx — the right-click menu of a layer. */

import { useEffect, useLayoutEffect, useRef, useState, type KeyboardEvent, type ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { Brush, ChevronRight, ClipboardPaste, Copy, Eye, EyeOff, Layers, Lock, Trash2, Unlock } from "./icons";
import type { Arrange } from "../screens/screenLayers";
import type { EditorTools } from "./tools";

const MAC = /Mac/.test(navigator.platform);
const CMD = MAC ? "⌘" : "Ctrl+", SHIFT = MAC ? "⇧" : "Shift+";

export default function ContextMenu({ at, tools, onClose }: { at: { x: number; y: number }; tools: EditorTools; onClose: () => void }) {
  const { t } = useTranslation();
  const ref = useRef<HTMLDivElement>(null);
  const [place, setPlace] = useState({ left: at.x, top: at.y, flip: false });
  const [arranging, setArranging] = useState(false);

  useLayoutEffect(() => {
    const box = ref.current!.getBoundingClientRect();
    const left = Math.max(8, Math.min(at.x, innerWidth - box.width - 8));
    setPlace({ left, top: Math.max(8, Math.min(at.y, innerHeight - box.height - 8)), flip: left + box.width + 230 > innerWidth });
    ref.current!.querySelector<HTMLElement>("button:not(:disabled)")?.focus();
  }, [at]);

  useEffect(() => {
    const away = (event: Event) => { if (!ref.current?.contains(event.target as Node)) onClose(); };
    window.addEventListener("pointerdown", away, true);
    window.addEventListener("resize", onClose);
    window.addEventListener("blur", onClose);
    return () => { window.removeEventListener("pointerdown", away, true); window.removeEventListener("resize", onClose); window.removeEventListener("blur", onClose); };
  }, [onClose]);

  const keys = (event: KeyboardEvent) => {
    event.stopPropagation();
    if (event.key === "Escape") { event.preventDefault(); if (arranging) setArranging(false); else onClose(); return; }
    if (event.key === "ArrowRight" && (event.target as HTMLElement).dataset.sub) { setArranging(true); return; }
    if (event.key === "ArrowLeft") { setArranging(false); return; }
    if (event.key !== "ArrowDown" && event.key !== "ArrowUp") return;
    event.preventDefault();
    const buttons = [...ref.current!.querySelectorAll<HTMLElement>("button:not(:disabled)")];
    const index = buttons.indexOf(document.activeElement as HTMLElement);
    buttons[(index + (event.key === "ArrowDown" ? 1 : -1) + buttons.length) % buttons.length]?.focus();
  };
  const entry = (label: string, icon: ReactNode, keysText: string, go: () => void, more: { disabled?: boolean; danger?: boolean } = {}) => (
    <button type="button" role="menuitem" disabled={more.disabled} data-danger={more.danger || undefined} onClick={() => { onClose(); go(); }}>{icon}<span>{label}</span><kbd>{keysText}</kbd></button>
  );
  const arrange: Array<[Arrange, string, string]> = [
    ["front", t("multiviewBuilder.toFront", "Bring to front"), `${CMD}${SHIFT}]`], ["forward", t("multiviewBuilder.forward", "Bring forward"), `${CMD}]`],
    ["backward", t("multiviewBuilder.backward", "Send backward"), `${CMD}[`], ["back", t("multiviewBuilder.toBack", "Send to back"), `${CMD}${SHIFT}[`],
  ];

  return (
    <div ref={ref} className="mve-menu" role="menu" style={{ left: place.left, top: place.top }} onKeyDown={keys} onContextMenu={(event) => event.preventDefault()}>
      {entry(t("multiviewBuilder.duplicate", "Duplicate"), <Copy size={16} />, `${CMD}D`, tools.duplicate)}
      {entry(t("multiviewBuilder.copyStyle", "Copy style"), <Brush size={16} />, `${CMD}${SHIFT}C`, tools.copyStyle, { disabled: !tools.item })}
      {entry(t("multiviewBuilder.pasteStyle", "Paste style"), <ClipboardPaste size={16} />, `${CMD}${SHIFT}V`, tools.pasteStyle, { disabled: !tools.canPaste })}
      <div className="mve-menu__sub" onPointerEnter={() => setArranging(true)} onPointerLeave={() => setArranging(false)}>
        <button type="button" role="menuitem" aria-haspopup="menu" aria-expanded={arranging} data-sub="1" onClick={() => setArranging(true)}><Layers size={16} /><span>{t("multiviewBuilder.arrange", "Arrange")}</span><ChevronRight size={14} /></button>
        {arranging && (
          <div className={`mve-menu${place.flip ? " mve-menu--left" : ""}`} role="menu">
            {arrange.map(([to, label, keysText]) => <span key={to}>{entry(label, <Layers size={16} />, keysText, () => tools.arrange(to))}</span>)}
          </div>
        )}
      </div>
      {tools.group
        ? entry(t("multiviewBuilder.ungroup", "Ungroup"), <Layers size={16} />, `${CMD}${SHIFT}G`, tools.breakGroup)
        : tools.ids.length > 1 && entry(t("multiviewBuilder.group", "Group"), <Layers size={16} />, `${CMD}G`, tools.makeGroup)}
      {entry(tools.locked ? t("multiviewBuilder.unlock", "Unlock") : t("multiviewBuilder.lockPosition", "Lock position"), tools.locked ? <Unlock size={16} /> : <Lock size={16} />, `${CMD}L`, tools.toggleLock)}
      {entry(tools.hidden ? t("multiviewBuilder.show", "Show") : t("multiviewBuilder.hide", "Hide"), tools.hidden ? <Eye size={16} /> : <EyeOff size={16} />, `${CMD}H`, tools.toggleHide)}
      <hr />
      {entry(t("multiviewBuilder.delete", "Delete"), <Trash2 size={16} />, MAC ? "⌫" : "Del", tools.remove, { danger: true })}
    </div>
  );
}
