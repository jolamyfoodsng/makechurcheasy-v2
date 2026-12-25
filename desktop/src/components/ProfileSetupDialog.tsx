/**
 * ProfileSetupDialog — shown once to a new account made with an email code:
 * step 1 asks for a name, step 2 for the church (which can be skipped).
 */
import { useState, type KeyboardEvent } from "react";
import { useTranslation } from "react-i18next";
import ModalDialog, { ModalNotice } from "./ModalDialog";
import { CheckCircle, Church } from "./icons/NativeIcons";
import { saveAccountSetup, type AuthUser } from "@/services/authService";
import "../pages/LoginPage.css";

export default function ProfileSetupDialog({ onDone }: { onDone: (user: AuthUser) => void }) {
  const { t } = useTranslation();
  const [step, setStep] = useState<1 | 2>(1);
  const [name, setName] = useState("");
  const [churchName, setChurchName] = useState("");
  const [city, setCity] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  const next = () => {
    if (name.trim()) setStep(2);
  };

  async function finish(skip: boolean) {
    if (saving) return;
    setSaving(true);
    setError("");
    const result = await saveAccountSetup({
      name: name.trim(),
      ...(skip ? {} : { churchName: churchName.trim(), city: city.trim() }),
    });
    if (result.success) {
      onDone(result.user);
      return;
    }
    setSaving(false);
    setError(result.error);
  }

  const onEnter = (action: () => void) => (event: KeyboardEvent) => {
    if (event.key === "Enter" && !event.nativeEvent.isComposing) action();
  };

  if (step === 1) {
    return (
      <ModalDialog
        key="name"
        tone="success"
        icon={<CheckCircle size={26} />}
        eyebrow={t("profileSetup.step", "Step {{n}} of 2", { n: 1 })}
        title={t("profileSetup.name.title", "Your profile has been created")}
        extra={
          <div className="login-field">
            <label htmlFor="setup-name">{t("profileSetup.name.label", "Your name")}</label>
            <input
              id="setup-name"
              className="login-input"
              autoFocus
              autoComplete="name"
              maxLength={120}
              placeholder={t("profileSetup.name.placeholder", "First and last name")}
              value={name}
              onChange={(e) => setName(e.target.value)}
              onKeyDown={onEnter(next)}
            />
          </div>
        }
        actions={[{ label: t("profileSetup.next", "Next"), variant: "primary", onClick: next, disabled: !name.trim() }]}
      >
        {t("profileSetup.name.body", "Welcome to MakeChurchEazy. What should we call you?")}
      </ModalDialog>
    );
  }

  return (
    <ModalDialog
      key="church"
      icon={<Church size={26} />}
      eyebrow={t("profileSetup.step", "Step {{n}} of 2", { n: 2 })}
      title={t("profileSetup.church.title", "Tell us about your church")}
      extra={
        <>
          <div className="login-field">
            <label htmlFor="setup-church">{t("profileSetup.church.label", "Church name")}</label>
            <input
              id="setup-church"
              className="login-input"
              autoFocus
              autoComplete="organization"
              maxLength={200}
              value={churchName}
              onChange={(e) => setChurchName(e.target.value)}
              onKeyDown={onEnter(() => { if (churchName.trim()) void finish(false); })}
            />
          </div>
          <div className="login-field">
            <label htmlFor="setup-city">{t("profileSetup.church.city", "City (optional)")}</label>
            <input
              id="setup-city"
              className="login-input"
              autoComplete="address-level2"
              maxLength={120}
              value={city}
              onChange={(e) => setCity(e.target.value)}
              onKeyDown={onEnter(() => { if (churchName.trim()) void finish(false); })}
            />
          </div>
          {error && <ModalNotice tone="danger">{error}</ModalNotice>}
        </>
      }
      actions={[
        { label: t("profileSetup.skip", "Skip for now"), onClick: () => void finish(true), disabled: saving },
        {
          label: saving ? t("profileSetup.saving", "Saving…") : t("profileSetup.save", "Save and open app"),
          variant: "primary",
          onClick: () => void finish(false),
          disabled: saving || !churchName.trim(),
        },
      ]}
    >
      {t("profileSetup.church.body", "We'll use it on your lower thirds and graphics. You can change it later in Settings.")}
    </ModalDialog>
  );
}
