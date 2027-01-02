/** AnimationPanel.tsx — how the selected layer or group arrives and leaves. */

import { useState } from "react";
import { useTranslation } from "react-i18next";
import { ArrowRight, Ban, Maximize2, Play } from "./icons";
import type { AnimationEase, AnimationKind, AnimationSide, IdleKind, IdleMotion, ItemAnimation } from "../screens/screenModel";
import { DEFAULT_IDLE } from "../screens/screenMotion";
import { DEFAULT_ANIMATION } from "../screens/screenShapes";
import { Choice, NumberBox, Segmented, Slider } from "./controls";
import { DriftIcon, FadeIcon, FloatIcon, PulseIcon, SpinIcon, SwayIcon } from "./shapeIcons";
import type { EditorTools } from "./tools";

/** Gentle movement that goes on while the layer shows. It plays on the stage while this panel is open. */
function Ongoing({ tools, current }: { tools: EditorTools; current?: IdleMotion }) {
  const { t } = useTranslation();
  const edit = (values: Partial<IdleMotion>) => tools.patch({ idle: { ...DEFAULT_IDLE, ...current, ...values } });
  const kinds: Array<{ id: IdleKind | "none"; label: string; icon: React.ReactNode }> = [
    { id: "none", label: t("multiviewBuilder.animate.none", "None"), icon: <Ban size={22} /> }, { id: "float", label: t("multiviewBuilder.idle.float", "Float"), icon: <FloatIcon /> },
    { id: "drift", label: t("multiviewBuilder.idle.drift", "Drift"), icon: <DriftIcon /> }, { id: "pulse", label: t("multiviewBuilder.idle.pulse", "Breathe"), icon: <PulseIcon /> },
    { id: "sway", label: t("multiviewBuilder.idle.sway", "Sway"), icon: <SwayIcon /> }, { id: "spin", label: t("multiviewBuilder.idle.spin", "Spin"), icon: <SpinIcon /> },
  ];
  return (
    <>
      <h3 className="mve-label">{t("multiviewBuilder.preset", "Preset")}</h3>
      <div className="mve-tiles mve-tiles--three">
        {kinds.map(({ id, label, icon }) => (
          <button
            key={id} type="button" aria-pressed={(current?.kind ?? "none") === id}
            onClick={() => (id === "none" ? tools.patch({ idle: undefined }) : edit({ kind: id, ...(id === "spin" ? { seconds: 40 } : current?.kind === "spin" ? { seconds: DEFAULT_IDLE.seconds } : {}) }))}
          >{icon}<span>{label}</span></button>
        ))}
      </div>
      {current && <NumberBox label={t("multiviewBuilder.idle.seconds", "Time for one round")} suffix=" s" value={current.seconds} min={2} max={120} onChange={(seconds) => edit({ seconds })} />}
      {current && current.kind !== "spin" && <Slider label={t("multiviewBuilder.idle.amount", "How much")} value={current.amount} min={2} max={100} suffix="%" onChange={(amount) => edit({ amount })} />}
      <p className="mve-note">{t("multiviewBuilder.idle.help", "Keeps going while this layer shows. A few slow layers look best and keep this computer light.")}</p>
    </>
  );
}

export default function AnimationPanel({ tools }: { tools: EditorTools }) {
  const { t } = useTranslation();
  const [which, setWhich] = useState<"enter" | "exit" | "idle">("enter");
  const { item, group, selected } = tools;
  const title = <h2 className="mve-head"><Play size={22} /><span>{t("multiviewBuilder.animation", "Animation")}</span></h2>;
  const moving = selected.filter((entry) => entry.kind !== "camera");
  if (!moving.length) {
    return <>{title}<p className="mve-note">{selected.length ? t("multiviewBuilder.cameraStill", "OBS shows the camera itself, so it cannot be animated here. Animate the graphics around it instead.") : t("multiviewBuilder.chooseToAnimate", "Click something on the screen to animate it.")}</p></>;
  }
  const tabs = (
    <Segmented label={t("multiviewBuilder.animation", "Animation")} value={which} onChange={setWhich} options={[
      { id: "enter", label: t("multiviewBuilder.entrance", "Entrance") }, { id: "idle", label: t("multiviewBuilder.idle.title", "Ongoing") }, { id: "exit", label: t("multiviewBuilder.exit", "Exit") },
    ]} />
  );
  if (which === "idle") return <>{title}{tabs}<Ongoing tools={tools} current={(item ?? moving[0]).idle} /></>;
  const current = group ? group[which] : (item ?? moving[0])[which];
  const set = (animation: ItemAnimation | undefined) => (group ? tools.patchGroup({ [which]: animation }) : tools.patch({ [which]: animation }));
  const edit = (values: Partial<ItemAnimation>) => set({ ...DEFAULT_ANIMATION, ...current, ...values });
  const kinds: Array<{ id: AnimationKind | "none"; label: string; icon: React.ReactNode }> = [
    { id: "none", label: t("multiviewBuilder.animate.none", "None"), icon: <Ban size={22} /> }, { id: "fade", label: t("multiviewBuilder.animate.fade", "Fade"), icon: <FadeIcon /> },
    { id: "slide", label: t("multiviewBuilder.animate.slide", "Slide"), icon: <ArrowRight size={22} /> }, { id: "zoom", label: t("multiviewBuilder.animate.zoom", "Zoom"), icon: <Maximize2 size={22} /> },
  ];
  const sides: Record<AnimationSide, string> = which === "enter"
    ? { left: t("multiviewBuilder.from.left", "From left"), right: t("multiviewBuilder.from.right", "From right"), top: t("multiviewBuilder.from.top", "From top"), bottom: t("multiviewBuilder.from.bottom", "From bottom") }
    : { left: t("multiviewBuilder.to.left", "To left"), right: t("multiviewBuilder.to.right", "To right"), top: t("multiviewBuilder.to.top", "To top"), bottom: t("multiviewBuilder.to.bottom", "To bottom") };
  const eases: Record<AnimationEase, string> = {
    "ease-out": t("multiviewBuilder.ease.out", "Ease out"), "ease-in": t("multiviewBuilder.ease.in", "Ease in"), "ease-in-out": t("multiviewBuilder.ease.both", "Ease in and out"),
    linear: t("multiviewBuilder.ease.linear", "Same speed"), bounce: t("multiviewBuilder.ease.bounce", "Bounce"),
  };
  const options = <T extends string>(names: Record<T, string>) => (Object.keys(names) as T[]).map((id) => ({ id, label: names[id] }));
  return (
    <>
      {title}
      {tabs}
      <h3 className="mve-label">{t("multiviewBuilder.preset", "Preset")}</h3>
      <div className="mve-tiles">
        {kinds.map(({ id, label, icon }) => (
          <button key={id} type="button" aria-pressed={(current?.kind ?? "none") === id} onClick={() => (id === "none" ? set(undefined) : edit({ kind: id }))}>{icon}<span>{label}</span></button>
        ))}
      </div>
      {current && (
        <>
          {current.kind === "slide" && <Choice label={t("multiviewBuilder.direction", "Direction")} value={current.side} options={options(sides)} onChange={(side) => edit({ side })} />}
          <NumberBox label={t("multiviewBuilder.duration", "Duration")} suffix=" s" value={current.duration} min={0.1} max={5} step={0.1} onChange={(duration) => edit({ duration })} />
          <NumberBox label={t("multiviewBuilder.delay", "Delay")} suffix=" s" value={current.delay} min={0} max={10} step={0.1} onChange={(delay) => edit({ delay })} />
          <Choice label={t("multiviewBuilder.easing", "Easing")} value={current.ease} options={options(eases)} onChange={(ease) => edit({ ease })} />
          <button type="button" className="app-btn app-btn--primary mve-big" onClick={() => tools.animate(which)}><Play size={16} />{t("multiviewBuilder.playAnimation", "Play animation")}</button>
        </>
      )}
      <p className="mve-note">{which === "enter"
        ? t("multiviewBuilder.entranceHelp", "Plays when the screen goes live, and when words appear.")
        : t("multiviewBuilder.exitHelp", "Plays when words are cleared. Changing to another scene uses OBS's own transition.")}</p>
    </>
  );
}
