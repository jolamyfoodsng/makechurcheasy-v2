/**
 * MultiviewLocked.tsx — the Multi-View tab on the Free plan: the ready-made screens to look at,
 * and one button to upgrade. Nothing here reaches OBS.
 */

import { useState } from "react";
import { useTranslation } from "react-i18next";
import ScreenStage from "../../multiview/screens/ScreenStage";
import { startingItems, STARTING_LAYOUTS } from "../../multiview/screens/screenModel";
import { openDashboardSubscriptionPlans } from "../../services/subscriptionNavigation";
import DockIcon from "../DockIcon";

const readScreens = () => STARTING_LAYOUTS.filter((layout) => layout.id !== "empty").map((layout) => ({ ...layout, items: startingItems(layout.id) }));

export default function MultiviewLocked() {
  const { t } = useTranslation();
  const [screens] = useState(readScreens);
  const upgrade = () => void openDashboardSubscriptionPlans({ source: "dock-multiview" });
  return (
    <div className="dock-mv-tab">
      <div className="dock-mv-locked">
        <div className="dock-mv-locked__head">
          <div>
            <h2>{t("multiviewHome.basicTitle", "Upgrade to use Multi-View")}</h2>
            <p>{t("multiviewHome.basicText", "Multi-View shows your camera, Bible verses, songs and notes together on one screen. It starts on the Basic plan.")}</p>
          </div>
          <button type="button" className="dock-btn dock-btn--primary" onClick={upgrade}>{t("multiviewHome.upgrade", "Upgrade")}</button>
        </div>
        <ul className="dock-mv-locked__grid">
          {screens.map((screen) => {
            const name = t(`multiviewBuilder.layout.${screen.id}`, screen.label);
            return (
              <li key={screen.id}>
                <span className="dock-mv-locked__picture" aria-hidden="true"><ScreenStage items={screen.items} /></span>
                <span className="dock-mv-locked__name"><DockIcon name="lock" size={12} /><span title={name}>{name}</span></span>
              </li>
            );
          })}
        </ul>
      </div>
    </div>
  );
}
