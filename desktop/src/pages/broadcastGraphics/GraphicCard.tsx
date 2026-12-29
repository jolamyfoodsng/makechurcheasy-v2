import type { ReactNode } from "react";
import { Check, Plus, X } from "../../components/icons/NativeIcons";

/** "in" = the Dock lists it, "over" = added, but past what the plan covers, "out" = not added. */
export type DockState = "in" | "over" | "out";

interface GraphicCardProps {
  id?: string;
  name: string;
  /** Category and other short facts under the name. */
  meta: ReactNode;
  preview: ReactNode;
  badge?: { text: string; title: string } | null;
  /** Left out when the graphic can't be in the Dock (paused, original design gone). */
  dock?: { state: DockState; onToggle: () => void } | null;
  highlighted?: boolean;
  /** Buttons along the bottom. */
  children?: ReactNode;
}

const DOCK_LABEL: Record<DockState, string> = { in: "In Dock", over: "Remove from Dock", out: "Add to Dock" };

export default function GraphicCard({ id, name, meta, preview, badge, dock, highlighted, children }: GraphicCardProps) {
  return (
    <article id={id} className={`bg-card${dock?.state === "in" ? " bg-card--added" : ""}${highlighted ? " bg-card--highlighted" : ""}`}>
      <div className="bg-card__stage">
        {preview}
        {badge && <span className="bg-card__badge" title={badge.title}>{badge.text}</span>}
        {dock && (
          <button
            type="button"
            className={`bg-card__dock${dock.state === "in" ? " bg-card__dock--on" : ""}`}
            onClick={dock.onToggle}
            title={dock.state === "out" ? "Show this in the Dock" : "Remove from the Dock"}
            aria-label={dock.state === "in" ? `In Dock: ${name}. Press to remove` : `${DOCK_LABEL[dock.state]}: ${name}`}
          >
            {dock.state === "in" ? <Check size={14} /> : dock.state === "over" ? <X size={14} /> : <Plus size={14} />}
            <span>{DOCK_LABEL[dock.state]}</span>
          </button>
        )}
      </div>
      <div className="bg-card__body">
        <h3 className="bg-card__name" title={name}>{name}</h3>
        <div className="bg-card__meta">{meta}</div>
        {children && <div className="bg-card__actions">{children}</div>}
      </div>
    </article>
  );
}
