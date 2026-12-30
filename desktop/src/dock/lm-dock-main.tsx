/**
 * lm-dock-main.tsx — Standalone entry point for the LM (Language Model) Dock.
 *
 * This dock provides speech-to-Bible lookup using AssemblyAI streaming.
 * URL in OBS: http://127.0.0.1:<overlay-port>/lm-dock.html
 */

import { useTranslation } from "react-i18next";
import { useState } from "react";
import ReactDOM from "react-dom/client";
import "../i18n";
import i18n from "../i18n";
import { resolveInterfaceLocale } from "../i18n/localeCatalog";
import DockLmTab from "./tabs/DockLmTab";
import DockAuthGate from "./DockAuthGate";
import { dockClient } from "../services/dockBridge";
import { writeNativeDockSetting } from "../services/localDockSettings";
import "../fonts.css";
import "./dock.css";
import "./dock-theme.css";
import "./dock-auth.css";
import { setUsagePage, startUsageTracking } from "../services/usageTracker";
import DockObsConnectModal from "./components/DockObsConnectModal";
import ModalDialog, { ModalPanel } from "../components/ModalDialog";
import { Megaphone } from "../components/icons/NativeIcons";

const BIBLE_TAB_NOTICE_SEEN_KEY = "mce-lm-dock-seen-bible-tab-notice";

function hasSeenBibleTabNotice(): boolean {
  try {
    return typeof localStorage !== "undefined" && localStorage.getItem(BIBLE_TAB_NOTICE_SEEN_KEY) === "1";
  } catch {
    return false;
  }
}

function markBibleTabNoticeSeen(): void {
  try {
    if (typeof localStorage !== "undefined") localStorage.setItem(BIBLE_TAB_NOTICE_SEEN_KEY, "1");
  } catch {
    /* keep going without it */
  }
}

/** This standalone Verse AI dock is superseded by the main Dock's Bible tab; tell first-time visitors once. */
function LmDockRoot() {
  const { t } = useTranslation();
  const [showNotice, setShowNotice] = useState(() => !hasSeenBibleTabNotice());

  return (
    <>
      <DockLmTab />
      <DockObsConnectModal />
      <ModalDialog
        open={showNotice}
        tone="info"
        icon={<Megaphone size={26} />}
        title={t("dock.ui.verseAiIsNowInTheBible", "Verse AI is now in the Bible tab")}
        onClose={() => {
          markBibleTabNoticeSeen();
          setShowNotice(false);
        }}
        actions={[
          {
            label: t("dock.ui.gotIt2", "Got it"),
            variant: "primary",
            autoFocus: true,
            onClick: () => {
              markBibleTabNoticeSeen();
              setShowNotice(false);
            },
          },
        ]}
      >
        <p>{t("dock.ui.youDontNeedThisSeparateDockAnymore", "You don't need this separate dock anymore. Verse AI now lives in the main Dock's Bible tab.")}</p>
        <ModalPanel heading={t("dock.ui.toEnableIt", "To enable it")}>
          <ol style={{ margin: 0, paddingLeft: 18 }}>
            <li>{t("dock.ui.openMakechurcheazyAndGoToTheStudio", "Open MakeChurchEazy and go to the Studio.")}</li>
            <li>{t("dock.ui.openTheVerseAiPanelAndClick", "Open the Verse AI panel and click Start Listening.")}</li>
            <li>{t("dock.ui.detectedVersesNowAppearLiveInThe", "Detected verses now appear live in the Dock's Bible tab.")}</li>
          </ol>
        </ModalPanel>
      </ModalDialog>
    </>
  );
}

dockClient.init();

// Listen for language changes from the main app
dockClient.onState((msg) => {
  if (msg.type === "state:language-changed") {
    const payload = msg.payload as { code: string } | null;
    if (payload?.code) {
      const code = resolveInterfaceLocale(payload.code);
      void i18n.changeLanguage(code);
      writeNativeDockSetting("mce_interface_language", code);
    }
  }
});

startUsageTracking("lm-dock");
setUsagePage("verse-ai-dock");

const el = document.getElementById("dock-root");
if (el) {
  ReactDOM.createRoot(el).render(
    <DockAuthGate>
      <LmDockRoot />
    </DockAuthGate>,
  );
}
