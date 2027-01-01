import i18n from "../i18n";
import { useTranslation } from "react-i18next";
import { useCallback, useEffect, useState, type ReactNode } from "react";
import LoadingScreen from "./LoadingScreen";

type GateStatus = "checking" | "allowed" | "blocked";

function isTauriWindow(): boolean {
  return typeof window !== "undefined" && "__TAURI_INTERNALS__" in window;
}

async function hasLocalDesktopSession(): Promise<boolean> {
  try {
    const res = await fetch("/api/auth/status", { cache: "no-store" });
    if (!res.ok) {
      return false;
    }

    const data = await res.json();
    return data?.authenticated !== false;
  } catch {
    return false;
  }
}

function FullscreenMessage({
  title,
  description,
  actionLabel,
  hint,
}: {
  title: string;
  description: string;
  actionLabel?: string;
  hint?: string;
}) {
  return (
    <div
      style={{
        minHeight: "100vh",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        padding: "24px",
        background: "var(--bg)",
        color: "var(--text-primary)",
        fontFamily: "var(--font-body)",
      }}
    >
      <div
        style={{
          width: "min(420px, 100%)",
          padding: "28px",
          border: "1px solid var(--border)",
          borderRadius: "var(--radius)",
          background: "var(--surface)",
          boxShadow: "0 28px 80px rgba(0, 0, 0, 0.5)",
        }}
      >
        <h1 style={{ margin: "0 0 12px", fontSize: "1.4rem", lineHeight: 1.2 }}>{title}</h1>
        <p style={{ margin: "0 0 16px", color: "var(--text-secondary)", lineHeight: 1.5 }}>{description}</p>
        {actionLabel ? (
          <button
            type="button"
            onClick={() => window.location.reload()}
            style={{
              border: 0,
              borderRadius: "var(--radius)",
              padding: "11px 16px",
              font: "inherit",
              fontWeight: 600,
              color: "#ffffff",
              background: "var(--primary)",
              cursor: "pointer",
            }}
          >
            {actionLabel}
          </button>
        ) : null}
        {hint ? (
          <p style={{ margin: "14px 0 0", color: "var(--text-secondary)", fontSize: "0.92rem", lineHeight: 1.45 }}>
            {hint}
          </p>
        ) : null}
      </div>
    </div>
  );
}

export default function DesktopBrowserGate({ children }: { children: ReactNode }) {
  const { t: tr } = useTranslation();
  const [status, setStatus] = useState<GateStatus>(() => (isTauriWindow() ? "allowed" : "checking"));

  const refreshStatus = useCallback(async () => {
    if (isTauriWindow()) {
      setStatus("allowed");
      return;
    }

    const allowed = await hasLocalDesktopSession();
    setStatus(allowed ? "allowed" : "blocked");
  }, []);

  useEffect(() => {
    void refreshStatus();
  }, [refreshStatus]);

  useEffect(() => {
    if (isTauriWindow()) {
      return;
    }

    const intervalId = setInterval(() => {
      void refreshStatus();
    }, 15_000);

    return () => clearInterval(intervalId);
  }, [refreshStatus]);

  if (status === "allowed") {
    return <>{children}</>;
  }

  if (status === "checking") {
    return (
      <LoadingScreen
        variant="fullscreen"
        label={tr("ui.connectingToMakechurcheazy")}
        sublabel={i18n.t("ui.waitingForTheLocalDesktopSession")}
      />
    );
  }

  return (
    <FullscreenMessage
      title={tr("ui.authenticationRequired")}
      description={tr("ui.pleaseOpenTheMakechurcheazyDesktopAppAnd")}
      actionLabel={i18n.t("ui.refresh")}
      hint={tr("ui.thisPageWillStartWorkingAgainAfter")}
    />
  );
}
