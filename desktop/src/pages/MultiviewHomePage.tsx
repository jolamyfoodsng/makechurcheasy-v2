/**
 * MultiviewHomePage.tsx — where Multi-View opens: the church's own screens, and templates to start from.
 * The editor (MultiviewBuilderPage) opens only once a screen or a template is picked.
 */

import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useTranslation } from "react-i18next";
import ModalDialog from "../components/ModalDialog";
import PlanLimitModal from "../components/PlanLimitModal";
import WatchTutorialButton from "../components/WatchTutorialButton";
import { AlertTriangle, Copy, Lock, Plus, Trash2 } from "../components/icons/NativeIcons";
import { useAuth } from "../contexts/AuthContext";
import { getEffectivePlan } from "../services/licenseService";
import { churchLogoUrl } from "../multiview/screens/churchLogo";
import ScreenStage from "../multiview/screens/ScreenStage";
import {
  loadScreens, newId, planCanBuild, planHasScreen, saveScreens, screenPlan, startingItems, STARTING_LAYOUTS,
  type MultiviewScreen, type ScreenItem, type ScreenPlan,
} from "../multiview/screens/screenModel";
import { deleteHistory } from "../multiview/screens/screenHistory";
import { openDashboardSubscriptionPlans } from "../services/subscriptionNavigation";
import "./MultiviewHomePage.css";

const PLAN_LABEL = { basic: "Basic", growth: "Growth" };
const readTemplates = () => STARTING_LAYOUTS.filter((layout) => layout.id !== "empty").map((layout) => ({ ...layout, items: startingItems(layout.id, churchLogoUrl()) }));

export default function MultiviewHomePage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { user } = useAuth();
  const plan = getEffectivePlan(user);
  const [templates] = useState(readTemplates);
  const [screens, setScreens] = useState<MultiviewScreen[] | null>(null);
  const [deleting, setDeleting] = useState<MultiviewScreen | null>(null);
  const [error, setError] = useState("");
  /** The plan to upgrade to, when something the church's plan does not include was pressed. */
  const [locked, setLocked] = useState<ScreenPlan | null>(null);
  const closed = plan === "free";
  const open = (path: string) => { if (closed) setLocked("basic"); else navigate(path); };
  /** The template the pointer is on moves as it would in OBS. */
  const [playing, setPlaying] = useState("");

  useEffect(() => {
    let gone = false;
    void loadScreens().then((saved) => { if (!gone) setScreens(saved); });
    return () => { gone = true; };
  }, []);

  const store = async (next: MultiviewScreen[], failed: string) => {
    try {
      await saveScreens(next);
      setScreens(next);
    } catch {
      setError(failed);
    }
  };

  const duplicate = (screen: MultiviewScreen) => {
    const name = t("multiviewHome.copyName", { defaultValue: "{{name}} copy", name: screen.name, interpolation: { escapeValue: false } }).slice(0, 60);
    const copy = { ...screen, id: newId(), name, obsScene: undefined, updatedAt: new Date().toISOString() };
    void store((screens ?? []).flatMap((entry) => (entry.id === screen.id ? [entry, copy] : [entry])), t("multiviewBuilder.saveFailed", "Your screen was not saved. Please try again."));
  };

  const remove = (screen: MultiviewScreen) => {
    setDeleting(null);
    void deleteHistory(screen.id);
    void store((screens ?? []).filter((entry) => entry.id !== screen.id), t("multiviewBuilder.deleteFailed", "The screen was not deleted. Please try again."));
  };

  const planTag = (items: ScreenItem[]) => !planHasScreen(plan, items) && (
    <span className="mvh-plan"><Lock size={12} />{t("multiviewBuilder.needsPlan", { defaultValue: "Needs {{plan}}", plan: PLAN_LABEL[screenPlan(items)] })}</span>
  );

  return (
    <div className="app-page mvh">
      <div className="app-page__inner">
        <header className="app-page__header">
          <div className="app-page__header-copy">
            <h1 className="app-page__title">{t("multiviewBuilder.title", "Multi-View")}</h1>
            <p className="app-page__subtitle">{t("multiviewHome.subtitle", "Show your camera, Bible verses, songs and notes together on one screen. Open one of your screens, or start from a template.")}</p>
          </div>
          <div className="app-page__actions">
            <WatchTutorialButton page="multiview" size="compact" />
            <button type="button" className="app-btn app-btn--primary" onClick={() => (planCanBuild(plan) ? navigate("/multiview/edit?template=empty") : setLocked("growth"))}>
              {planCanBuild(plan) ? <Plus size={16} /> : <Lock size={16} />}{t("multiviewHome.blank", "Blank screen")}
            </button>
          </div>
        </header>

        {closed && (
          <div className="app-banner mvh-locked">
            <span>{t("multiviewHome.locked", "Multi-View starts on the Basic plan. Look through the screens here, then upgrade to use them.")}</span>
            <button type="button" className="app-btn" onClick={() => void openDashboardSubscriptionPlans({ source: "multiview-home" })}>{t("multiviewHome.upgrade", "Upgrade")}</button>
          </div>
        )}

        {Boolean(screens?.length) && (
          <section aria-labelledby="mvh-mine">
            <h2 id="mvh-mine" className="mvh-heading">{t("multiviewBuilder.myScreens", "My screens")}</h2>
            <div className="mvh-grid">
              {screens?.map((screen) => (
                <article key={screen.id} className="mvh-card">
                  <button type="button" className="mvh-card__open" onClick={() => open(`/multiview/edit?screen=${encodeURIComponent(screen.id)}`)}>
                    <span className="mvh-card__picture" aria-hidden="true"><ScreenStage items={screen.items} groups={screen.groups} /></span>
                    <span className="mvh-card__name">{screen.name}</span>
                  </button>
                  <div className="mvh-card__foot">
                    {planTag(screen.items)}
                    <span className="mvh-space" />
                    <button type="button" className="app-btn" onClick={() => (planHasScreen(plan, screen.items) ? duplicate(screen) : setLocked(screenPlan(screen.items)))} aria-label={`${t("multiviewHome.duplicate", "Duplicate")}: ${screen.name}`} title={t("multiviewHome.duplicate", "Duplicate")}><Copy size={16} /></button>
                    <button type="button" className="app-btn" onClick={() => setDeleting(screen)} aria-label={`${t("multiviewBuilder.delete", "Delete")}: ${screen.name}`} title={t("multiviewBuilder.delete", "Delete")}><Trash2 size={16} /></button>
                  </div>
                </article>
              ))}
            </div>
          </section>
        )}

        <section aria-labelledby="mvh-templates">
          <h2 id="mvh-templates" className="mvh-heading">{t("multiviewHome.templates", "Templates")}</h2>
          <div className="mvh-grid">
            {templates.map((template) => (
              <article key={template.id} className="mvh-card" onPointerEnter={() => setPlaying(template.id)} onPointerLeave={() => setPlaying("")} onFocus={() => setPlaying(template.id)} onBlur={() => setPlaying("")}>
                <button type="button" className="mvh-card__open" onClick={() => open(`/multiview/edit?template=${template.id}`)}>
                  <span className="mvh-card__picture" aria-hidden="true"><ScreenStage items={template.items} moving={playing === template.id} /></span>
                  <span className="mvh-card__name">{t(`multiviewBuilder.layout.${template.id}`, template.label)}</span>
                </button>
                <div className="mvh-card__foot">{planTag(template.items)}</div>
              </article>
            ))}
          </div>
        </section>
      </div>

      {deleting && (
        <ModalDialog
          tone="danger" icon={<Trash2 size={26} />} onClose={() => setDeleting(null)}
          title={t("multiviewBuilder.deleteTitle", "Delete this screen?")}
          actions={[
            { label: t("common.cancel", "Cancel"), onClick: () => setDeleting(null) },
            { label: t("multiviewBuilder.delete", "Delete"), variant: "danger", onClick: () => remove(deleting) },
          ]}
        >{t("multiviewBuilder.deleteText", { defaultValue: "\"{{name}}\" will be removed. Your pictures and videos stay in Media.", name: deleting.name, interpolation: { escapeValue: false } })}</ModalDialog>
      )}
      {locked && (
        <PlanLimitModal
          open onClose={() => setLocked(null)} requiredPlan={locked} reason="multiview"
          title={locked === "growth" ? t("multiviewHome.growthTitle", "This part of Multi-View needs Growth") : t("multiviewHome.basicTitle", "Upgrade to use Multi-View")}
          message={locked === "growth"
            ? t("multiviewHome.growthText", "Building a screen from scratch, and screens with three or more live parts, are on the Growth plan.")
            : t("multiviewHome.basicText", "Multi-View shows your camera, Bible verses, songs and notes together on one screen. It starts on the Basic plan.")}
          benefit={locked === "growth" ? t("multiviewHome.growthBenefit", "All Multi-View layouts, and screens you build yourself") : t("multiviewHome.basicBenefit", "5 Multi-View layouts and ready-made screens")}
        />
      )}
      {error && (
        <ModalDialog tone="danger" icon={<AlertTriangle size={26} />} onClose={() => setError("")} title={t("multiviewBuilder.errorTitle", "Something went wrong")}
          actions={[{ label: t("common.ok", "OK"), variant: "primary", onClick: () => setError("") }]}
        >{error}</ModalDialog>
      )}
    </div>
  );
}
