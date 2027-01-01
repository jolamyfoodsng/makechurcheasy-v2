/** LayersPanel.tsx — every layer, front to back: search, rename, hide, lock, group and drag into order. */

import { useRef, useState, type PointerEvent } from "react";
import { useTranslation } from "react-i18next";
import { Camera, ChevronDown, ChevronRight, Copy, Eye, EyeOff, Folder, GripVertical, Image as ImageIcon, LayoutGrid, Lock, Search, Square, Trash2, Type, Unlock, Video, Zap } from "./icons";
import { dropLayers, layerMatches, layerRows } from "../screens/screenLayers";
import { itemLabel, type ScreenGroup, type ScreenItem } from "../screens/screenModel";
import { IconButton } from "./controls";
import type { EditorTools } from "./tools";

function LayerIcon({ item }: { item: ScreenItem }) {
  if (item.kind === "field") return <Zap size={16} />;
  if (item.kind === "text") return <Type size={16} />;
  if (item.kind === "camera") return <Camera size={16} />;
  if (item.kind === "panel") return <Square size={16} />;
  return item.kind === "video" ? <Video size={16} /> : <ImageIcon size={16} />;
}

interface Drop { row: string; after: boolean }

export default function LayersPanel({ tools }: { tools: EditorTools }) {
  const { t } = useTranslation();
  const { editor, ids, select, connected, scenes, inputs } = tools;
  const [search, setSearch] = useState("");
  const [closed, setClosed] = useState<string[]>([]);
  const [renaming, setRenaming] = useState<string | null>(null);
  const [drop, setDrop] = useState<Drop | null>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const rows = layerRows(editor.design);
  const chosen = new Set(ids);

  const setItem = (id: string, values: Partial<ScreenItem>) => editor.patch([id], values);
  const setGroup = (id: string, values: Partial<ScreenGroup>) =>
    editor.change({ ...editor.ref.current, groups: (editor.ref.current.groups ?? []).map((group) => (group.id === id ? { ...group, ...values } : group)) });

  const drag = (event: PointerEvent, moving: string[]) => {
    event.preventDefault();
    let to: Drop | null = null;
    const move = (ev: globalThis.PointerEvent) => {
      const row = document.elementFromPoint(ev.clientX, ev.clientY)?.closest<HTMLElement>("[data-layer]");
      if (!row || !listRef.current?.contains(row)) { to = null; setDrop(null); return; }
      const box = row.getBoundingClientRect();
      to = { row: row.dataset.layer!, after: ev.clientY > box.top + box.height / 2 };
      setDrop(to);
    };
    const stop = (ev: Event) => {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", stop);
      window.removeEventListener("pointercancel", stop);
      setDrop(null);
      if (!to || ev.type === "pointercancel") return;
      const design = editor.ref.current;
      const rest = design.items.filter((item) => !moving.includes(item.id));
      const isGroup = to.row.startsWith("g:");
      const groupId = isGroup ? to.row.slice(2) : rest.find((item) => item.id === to!.row)?.groupId;
      const members = rest.filter((item) => item.groupId === groupId);
      // The list shows the front first: above a row is in front of it, below it is behind it.
      const row = isGroup ? members[members.length - 1] : rest.find((item) => item.id === to!.row);
      if (!row) return;
      const inside = isGroup ? to.after : Boolean(groupId);
      const behind = to.after && !isGroup ? rest[rest.indexOf(row) - 1]?.id ?? null : row.id;
      editor.change(dropLayers(design, moving, behind, inside ? groupId : undefined));
    };
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", stop);
    window.addEventListener("pointercancel", stop);
  };

  const row = ({ key, name, icon, moving, hidden, locked, onName, onHide, onLock, pressed, before, badge }: {
    key: string; name: string; icon: React.ReactNode; moving: string[]; hidden: boolean; locked: boolean; pressed: boolean; badge?: React.ReactNode; before?: React.ReactNode;
    onName: (name: string) => void; onHide: () => void; onLock: () => void;
  }) => (
    <div className="mve-layer" data-layer={key} data-drop={drop?.row === key ? (drop.after ? "after" : "before") : undefined} data-selected={pressed || undefined} data-hidden={hidden || undefined}>
      <span className="mve-layer__grip" onPointerDown={(event) => drag(event, moving)} title={t("multiviewBuilder.dragLayer", "Drag to change the order")}><GripVertical size={16} /></span>
      {before}
      {renaming === key ? (
        <input
          autoFocus defaultValue={name} maxLength={60} aria-label={t("multiviewBuilder.rename", "Rename")}
          onBlur={(event) => { const next = event.target.value.trim(); if (next && next !== name) onName(next); setRenaming(null); }}
          onKeyDown={(event) => { if (event.key === "Enter") event.currentTarget.blur(); if (event.key === "Escape") setRenaming(null); }}
        />
      ) : (
        <button
          type="button" className="mve-layer__name" aria-pressed={pressed} title={name}
          onClick={(event) => select(event.shiftKey || event.metaKey || event.ctrlKey ? (pressed ? ids.filter((id) => !moving.includes(id)) : [...new Set([...ids, ...moving])]) : moving)}
          onDoubleClick={() => setRenaming(key)}
        >{icon}<span>{name}</span>{badge}</button>
      )}
      <IconButton label={hidden ? t("multiviewBuilder.show", "Show") : t("multiviewBuilder.hide", "Hide")} icon={hidden ? <EyeOff size={16} /> : <Eye size={16} />} pressed={hidden} onClick={onHide} />
      <IconButton label={locked ? t("multiviewBuilder.unlock", "Unlock") : t("multiviewBuilder.lock", "Lock")} icon={locked ? <Lock size={16} /> : <Unlock size={16} />} pressed={locked} onClick={onLock} />
    </div>
  );

  const itemRow = (item: ScreenItem) => (
    <li key={item.id}>
      {row({
        key: item.id, name: itemLabel(item), icon: <LayerIcon item={item} />, moving: [item.id], hidden: Boolean(item.hidden), locked: Boolean(item.locked), pressed: chosen.has(item.id),
        badge: item.kind === "camera" && connected && (scenes.includes(item.scene) || inputs.includes(item.scene)) ? <em className="mve-live">{t("multiviewBuilder.connected", "Connected")}</em> : undefined,
        onName: (name) => setItem(item.id, { name }), onHide: () => setItem(item.id, { hidden: !item.hidden }), onLock: () => setItem(item.id, { locked: !item.locked }),
      })}
    </li>
  );

  return (
    <div className="mve-layers">
      <label className="mve-search"><Search size={16} /><input type="search" value={search} placeholder={t("multiviewBuilder.searchLayers", "Search layers…")} aria-label={t("multiviewBuilder.searchLayers", "Search layers…")} onChange={(event) => setSearch(event.target.value)} /></label>
      <div className="mve-layers__list" ref={listRef}>
        <ul>
          {rows.map((entry) => {
            if (entry.kind === "item") return layerMatches(entry.item, search) ? itemRow(entry.item) : null;
            const { group } = entry;
            const found = entry.items.filter((item) => layerMatches(item, search) || group.name.toLowerCase().includes(search.trim().toLowerCase()));
            if (!found.length) return null;
            const open = Boolean(search) || !closed.includes(group.id);
            const members = entry.items.map((item) => item.id);
            return (
              <li key={group.id} className="mve-layers__group">
                {row({
                  key: `g:${group.id}`, name: group.name, icon: <Folder size={16} />, moving: members, hidden: Boolean(group.hidden), locked: Boolean(group.locked), pressed: members.every((id) => chosen.has(id)),
                  before: <button type="button" className="mve-layer__fold" aria-expanded={open} aria-label={group.name} onClick={() => setClosed(open ? [...closed, group.id] : closed.filter((id) => id !== group.id))}>{open ? <ChevronDown size={14} /> : <ChevronRight size={14} />}</button>,
                  onName: (name) => setGroup(group.id, { name }), onHide: () => setGroup(group.id, { hidden: !group.hidden }), onLock: () => setGroup(group.id, { locked: !group.locked }),
                })}
                {open && <ul>{found.map(itemRow)}</ul>}
              </li>
            );
          })}
        </ul>
        {!rows.length && <p className="mve-note">{t("multiviewBuilder.noLayers", "Nothing on this screen yet.")}</p>}
      </div>
      <div className="mve-layers__foot">
        {tools.group
          ? <button type="button" className="app-btn" onClick={tools.breakGroup}><LayoutGrid size={16} />{t("multiviewBuilder.ungroup", "Ungroup")}</button>
          : <button type="button" className="app-btn" disabled={ids.length < 2} title={t("multiviewBuilder.groupHelp", "Hold Shift and click two or more layers")} onClick={tools.makeGroup}><LayoutGrid size={16} />{t("multiviewBuilder.group", "Group")}</button>}
        <button type="button" className="app-btn" disabled={!ids.length} onClick={tools.duplicate}><Copy size={16} />{t("multiviewBuilder.duplicate", "Duplicate")}</button>
        <button type="button" className="app-btn" disabled={!ids.length} onClick={tools.remove}><Trash2 size={16} />{t("multiviewBuilder.delete", "Delete")}</button>
      </div>
    </div>
  );
}
