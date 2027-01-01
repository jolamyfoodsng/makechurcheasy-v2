/** Toolbar.tsx — quick controls over the stage. They belong to the kind of layer that is selected, never to another. */

import type { ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { ArrowLeftRight, Bold, Camera, Copy, Crop, Image as ImageIcon, Italic, Layers, Lock, MoreHorizontal, Pause, Play, RefreshCw, Square, Trash2, Type, Unlock, Video, Volume2, VolumeX } from "./icons";
import { fieldInfo, itemLabel, type FieldItem, type ScreenItem, type TextItem } from "../screens/screenModel";
import { Choice, ColourBox, IconButton, NumberBox, Segmented } from "./controls";
import { shapeOptions, useWordOptions } from "./PropertiesPanel";
import type { EditorTools } from "./tools";

export interface VideoControl { playing: boolean; toggle: () => void }

const isWords = (item: ScreenItem): item is FieldItem | TextItem => item.kind === "field" || item.kind === "text";

export default function Toolbar({ tools, video, onMore, onAnimation }: { tools: EditorTools; video: VideoControl; onMore: (at: { x: number; y: number }) => void; onAnimation: () => void }) {
  const { t } = useTranslation();
  const { selected, item, group, patch } = tools;
  const { fonts, aligns } = useWordOptions();
  if (!selected.length) return <div className="mve-tools" aria-hidden="true" />;

  const words = selected.filter(isWords);
  const allWords = words.length === selected.length;
  const first = words[0];
  const weightOf = (entry: FieldItem | TextItem) => entry.weight ?? (entry.kind === "field" ? fieldInfo(entry).weight : 800);
  const bold = allWords && words.every((entry) => weightOf(entry) >= 700);
  const italic = allWords && words.every((entry) => entry.italic);
  let controls: ReactNode = null;
  let kind: [ReactNode, string] | null = null;

  if (allWords && first) {
    controls = (
      <>
        <div className="mve-tools__font"><Choice hideLabel label={t("multiviewBuilder.font", "Font")} value={first.font ?? "app"} options={fonts} onChange={(font) => patch({ font })} /></div>
        <NumberBox hideLabel label={t("multiviewBuilder.textSize", "Text size")} value={first.size} min={10} max={400} onChange={(size) => patch({ size })} />
        <IconButton label={t("multiviewBuilder.bold", "Bold")} icon={<Bold size={18} />} pressed={bold} onClick={() => patch({ weight: bold ? 400 : 700 })} />
        <IconButton label={t("multiviewBuilder.italic", "Italic")} icon={<Italic size={18} />} pressed={Boolean(italic)} onClick={() => patch({ italic: !italic })} />
        <i className="mve-tools__line" />
        <Segmented label={t("multiviewBuilder.align", "Align")} value={first.align} options={aligns} onChange={(align) => patch({ align })} />
        <i className="mve-tools__line" />
        <span className="mve-tools__swatch"><Type size={18} /><ColourBox label={t("multiviewBuilder.colour", "Text colour")} value={first.color} onChange={(color) => patch({ color })} /></span>
      </>
    );
  } else if (item?.kind === "camera") {
    kind = [<Camera key="i" size={18} />, itemLabel(item)];
    controls = (
      <>
        <IconButton text label={t("multiviewBuilder.crop", "Crop")} icon={<Crop size={18} />} pressed={tools.cropping} onClick={() => tools.setCropping(!tools.cropping)} />
        <IconButton text label={t("multiviewBuilder.flip", "Flip")} icon={<ArrowLeftRight size={18} />} pressed={Boolean(item.flipX)} onClick={() => patch({ flipX: !item.flipX })} />
      </>
    );
  } else if (item?.kind === "image" || item?.kind === "video") {
    const isVideo = item.kind === "video";
    const sound = item.muted === false;
    kind = [isVideo ? <Video key="i" size={18} /> : <ImageIcon key="i" size={18} />, isVideo ? t("multiviewBuilder.video", "Video") : t("multiviewBuilder.image", "Image")];
    controls = (
      <>
        {isVideo && <IconButton text label={video.playing ? t("multiviewBuilder.pause", "Pause") : t("multiviewBuilder.play", "Play")} icon={video.playing ? <Pause size={18} /> : <Play size={18} />} onClick={video.toggle} />}
        {isVideo && (
          <span className="mve-volume">
            <IconButton label={sound ? t("multiviewBuilder.mute", "Mute audio") : t("multiviewBuilder.unmute", "Turn sound on")} icon={sound ? <Volume2 size={18} /> : <VolumeX size={18} />} onClick={() => patch({ muted: sound })} />
            <input type="range" min={0} max={100} aria-label={t("multiviewBuilder.volume", "Volume")} value={sound ? item.volume ?? 100 : 0} onChange={(event) => patch({ volume: Number(event.target.value), muted: event.target.value === "0" })} />
          </span>
        )}
        <IconButton text label={t("multiviewBuilder.crop", "Crop")} icon={<Crop size={18} />} pressed={tools.cropping} onClick={() => tools.setCropping(!tools.cropping)} />
        <IconButton text label={t("multiviewBuilder.replace", "Replace")} icon={<RefreshCw size={18} />} onClick={tools.replaceMedia} />
      </>
    );
  } else if (item?.kind === "panel") {
    controls = (
      <>
        <Segmented label={t("multiviewBuilder.shapeLabel", "Shape")} value={item.shape ?? "rect"} options={shapeOptions(t)} onChange={(shape) => patch({ shape })} />
        <i className="mve-tools__line" />
        <ColourBox label={t("multiviewBuilder.fill", "Fill")} value={item.fill} onChange={(fill) => patch({ fill })} />
        {(item.shape ?? "rect") === "rect" && <span className="mve-tools__swatch"><Square size={18} /><NumberBox hideLabel label={t("multiviewBuilder.radius", "Corner radius")} value={item.radius ?? 0} min={0} max={540} onChange={(radius) => patch({ radius })} /></span>}
      </>
    );
  } else {
    kind = [<Layers key="i" size={18} />, group?.name ?? t("multiviewBuilder.manySelected", { defaultValue: "{{count}} layers", count: selected.length })];
    controls = group
      ? <IconButton text label={t("multiviewBuilder.animation", "Animation")} icon={<Play size={18} />} onClick={onAnimation} />
      : <IconButton text label={t("multiviewBuilder.group", "Group")} icon={<Layers size={18} />} onClick={tools.makeGroup} />;
  }

  return (
    <div className="mve-tools" role="toolbar" aria-label={t("multiviewBuilder.tools", "Tools")}>
      {kind && <span className="mve-tools__kind">{kind[0]}<b title={kind[1]}>{kind[1]}</b></span>}
      {controls}
      <span className="mve-tools__end">
        <IconButton label={t("multiviewBuilder.duplicate", "Duplicate")} icon={<Copy size={18} />} onClick={tools.duplicate} />
        <IconButton label={t("multiviewBuilder.delete", "Delete")} icon={<Trash2 size={18} />} onClick={tools.remove} />
        <IconButton label={tools.locked ? t("multiviewBuilder.unlock", "Unlock") : t("multiviewBuilder.lock", "Lock")} icon={tools.locked ? <Lock size={18} /> : <Unlock size={18} />} pressed={tools.locked} onClick={tools.toggleLock} />
        <button type="button" className="mve-icon" aria-label={t("multiviewBuilder.more", "More")} title={t("multiviewBuilder.more", "More")} aria-haspopup="menu" onClick={(event) => { const box = event.currentTarget.getBoundingClientRect(); onMore({ x: box.left, y: box.bottom + 4 }); }}><MoreHorizontal size={18} /></button>
      </span>
    </div>
  );
}
