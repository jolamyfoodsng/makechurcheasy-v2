/**
 * DockObsConnectModal.tsx — "OBS is not connected", with the steps to fix it.
 *
 * Opens when the operator clicks something that needs OBS while it is disconnected (see
 * obsConnectPrompt.ts) and closes by itself as soon as OBS connects.
 */
import { englishOf } from "../../i18n/englishOf";
import { useCallback, useEffect, useRef, useState } from "react";
import type { FormEvent } from "react";
import { useTranslation } from "react-i18next";
import ModalDialog, { ModalNotice } from "../../components/ModalDialog";
import { normalizeOBSWebSocketUrl } from "../../services/obsWebSocketUrl";
import { dockObsClient } from "../dockObsClient";
import {
  markObsConnectPromptClosed,
  noteObsPromptGesture,
  onObsConnectPrompt,
} from "../obsConnectPrompt";
import "./DockObsConnectModal.css";

const isPasswordError = (message: string) => /auth|password/i.test(englishOf(message));

export default function DockObsConnectModal() {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const [url, setUrl] = useState("");
  const [password, setPassword] = useState("");
  const [connecting, setConnecting] = useState(false);
  const [failure, setFailure] = useState<"password" | "unreachable" | null>(null);
  const openRef = useRef(false);

  const close = useCallback(() => {
    openRef.current = false;
    markObsConnectPromptClosed();
    setOpen(false);
  }, []);

  useEffect(() => {
    window.addEventListener("pointerdown", noteObsPromptGesture, true);
    window.addEventListener("keydown", noteObsPromptGesture, true);
    const stopPrompt = onObsConnectPrompt(() => {
      // Already open: keep what the operator has typed.
      if (openRef.current || dockObsClient.isConnected) return;
      openRef.current = true;
      setUrl(dockObsClient.url);
      setPassword("");
      setFailure(isPasswordError(dockObsClient.error) ? "password" : null);
      setOpen(true);
    });
    const stopStatus = dockObsClient.onStatusChange((status) => {
      if (status === "connected" && openRef.current) close();
    });
    return () => {
      window.removeEventListener("pointerdown", noteObsPromptGesture, true);
      window.removeEventListener("keydown", noteObsPromptGesture, true);
      stopPrompt();
      stopStatus();
    };
  }, [close]);

  const connect = useCallback(async () => {
    if (connecting) return;
    setConnecting(true);
    setFailure(null);
    // Read the reason from this attempt: a background retry can replace it straight after.
    let reason = "";
    const stop = dockObsClient.onStatusChange((status, error) => {
      if (status === "error" && error) reason = isPasswordError(reason) ? reason : error;
    });
    try {
      if (password) {
        await dockObsClient.connect(normalizeOBSWebSocketUrl(url), password, true);
      } else if (normalizeOBSWebSocketUrl(url) === dockObsClient.url) {
        // Nothing changed: try again with the saved password, if there is one.
        await dockObsClient.connect(undefined, undefined, true);
      } else {
        await dockObsClient.connect(normalizeOBSWebSocketUrl(url), undefined, true);
      }
    } catch (error) {
      reason = error instanceof Error ? error.message : String(error);
    } finally {
      stop();
      setConnecting(false);
    }
    if (!dockObsClient.isConnected) setFailure(isPasswordError(reason) ? "password" : "unreachable");
  }, [connecting, password, url]);

  const submit = (event: FormEvent) => {
    event.preventDefault();
    void connect();
  };

  return (
    <ModalDialog
      open={open}
      tone="warning"
      icon={null}
      title={t("obsConnect.title", "OBS is not connected")}
      className="dock-obs-connect"
      // Above the narrow dock's sticky search row and any open tab dialog.
      zIndex={20030}
      onClose={close}
      closeLabel={t("common.close")}
      extra={
        <>
          <ol className="dock-obs-connect__steps">
            <li>{t("obsConnect.stepOpen", "In OBS, open")} <strong>{t("dock.ui.toolsWebsocketServerSettings", "Tools → WebSocket Server Settings")}</strong> {t("obsConnect.stepEnable", "and turn on the server.")}</li>
            <li>{t("obsConnect.stepAuth", "Turn off")} <strong>{t("dock.ui.enableAuthentication", "Enable Authentication")}</strong>{t("obsConnect.stepAuthOr", ", or type its password here.")}</li>
          </ol>
          <form className="dock-obs-connect__form" onSubmit={submit}>
            <div className="dock-obs-connect__fields">
              <label className="dock-obs-connect__field">
                {t("obsConnect.address", "Address")}
                <input
                  value={url}
                  placeholder="ws://localhost:4455"
                  spellCheck={false}
                  autoComplete="off"
                  disabled={connecting}
                  onChange={(event) => setUrl(event.target.value)}
                />
              </label>
              <label className="dock-obs-connect__field">
                {t("obsConnect.password", "Password")}
                <input
                  type="password"
                  placeholder={t("obsConnect.passwordHint", "If turned on")}
                  value={password}
                  autoComplete="off"
                  disabled={connecting}
                  onChange={(event) => setPassword(event.target.value)}
                />
              </label>
            </div>
            {failure && (
              <ModalNotice tone="danger">
                {failure === "password"
                  ? t("obsConnect.wrongPassword", "Wrong or missing password. Check it in OBS.")
                  : t("obsConnect.unreachable", "Still can't reach OBS. Is the server turned on?")}
              </ModalNotice>
            )}
            {/* Lets Enter submit; the visible button is in the dialog's action row. */}
            <button type="submit" hidden />
          </form>
        </>
      }
      actions={[
        { label: t("common.cancel", "Cancel"), variant: "ghost", onClick: close },
        {
          label: connecting ? t("obsConnect.connecting", "Connecting…") : t("obsConnect.connect", "Connect"),
          variant: "primary",
          disabled: connecting,
          onClick: () => void connect(),
        },
      ]}
    />
  );
}
