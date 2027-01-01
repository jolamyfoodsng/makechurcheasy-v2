"use client";

import { useTranslations } from "next-intl";
import type { Translate } from "@/i18n/translate";
import { useEffect, useState } from "react";
import { CheckCircle2, MessageCircle, X } from "lucide-react";

type SurveyReason =
  | "could_not_connect"
  | "did_not_understand"
  | "did_not_need_it_yet"
  | "missing_feature"
  | "technical_problem"
  | "already_use_something_else"
  | "still_testing"
  | "other";

const OPTIONS = (say: Translate): Array<{ value: SurveyReason; label: string }> => [
  { value: "could_not_connect", label: say("ui.iCouldnTConnectObs") },
  { value: "did_not_understand", label: say("ui.iDidnTUnderstandHowToUse") },
  { value: "did_not_need_it_yet", label: say("ui.iDonTNeedItYet") },
  { value: "missing_feature", label: say("ui.itIsMissingSomethingINeed") },
  { value: "technical_problem", label: say("ui.iHadATechnicalProblem") },
  { value: "already_use_something_else", label: say("ui.iAlreadyUseSomethingElse") },
  { value: "still_testing", label: say("ui.iMStillTestingIt") },
  { value: "other", label: say("ui.somethingElse") },
];

export function ActivationSurveyModal() {
  const say = useTranslations();
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState<SurveyReason | "">("");
  const [detail, setDetail] = useState("");
  const [saving, setSaving] = useState(false);
  const [submitted, setSubmitted] = useState(false);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      fetch("/api/user/activation-survey", { credentials: "include", cache: "no-store" })
        .then((response) => (response.ok ? response.json() : null))
        .then((data) => {
          if (data?.eligible) setOpen(true);
        })
        .catch(() => { });
    }, 3500);
    return () => window.clearTimeout(timer);
  }, []);

  async function closeSurvey() {
    setOpen(false);
    void fetch("/api/user/activation-survey", {
      method: "POST",
      credentials: "include",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "dismiss" }),
    }).catch(() => { });
  }

  async function submit() {
    if (!reason) return;
    setSaving(true);
    try {
      const response = await fetch("/api/user/activation-survey", {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ reason, detail }),
      });
      if (!response.ok) return;
      setSubmitted(true);
      window.setTimeout(() => setOpen(false), 1200);
    } finally {
      setSaving(false);
    }
  }

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-[70] flex items-center justify-center bg-slate-950/45 p-4" role="dialog" aria-modal="true" aria-labelledby="activation-survey-title">
      <div className="flex max-h-[calc(100dvh-2rem)] w-full max-w-lg flex-col overflow-hidden rounded-xl border border-slate-200 bg-white shadow-2xl">
        <div className="flex shrink-0 items-start justify-between gap-4 border-b border-slate-100 px-6 py-4">
          <div className="flex items-start gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-blue-50 text-blue-700">
              {submitted ? <CheckCircle2 className="h-5 w-5" /> : <MessageCircle className="h-5 w-5" />}
            </div>
            <div>
              <h2 id="activation-survey-title" className="text-lg font-semibold text-slate-900">
                {submitted ? say("ui.thankYou") : say("ui.canWeImproveYourFirstExperience")}
              </h2>
              <p className="mt-1 text-sm leading-5 text-slate-500">
                {submitted ? say("ui.yourAnswerHelpsUsMakeSetupEasier") : say("ui.youSignedUpButWeNoticedYou")}
              </p>
            </div>
          </div>
          {!submitted && (
            <button type="button" onClick={closeSurvey} className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700" aria-label={say("ui.closeSurvey")}>
              <X className="h-5 w-5" />
            </button>
          )}
        </div>

        {!submitted && (
          <>
          <div className="min-h-0 flex-1 space-y-4 overflow-y-auto px-6 py-4">
            <fieldset>
              <legend className="mb-2 text-sm font-semibold text-slate-800">{say("ui.whatStoppedYou")}</legend>
              <div className="grid gap-2 sm:grid-cols-2">
                {OPTIONS(say).map((option) => (
                  <label key={option.value} className={`flex cursor-pointer items-start gap-3 rounded-lg border px-3 py-2 text-sm transition-colors ${reason === option.value ? "border-blue-500 bg-blue-50 text-blue-900" : "border-slate-200 text-slate-700 hover:border-slate-300"}`}>
                    <input
                      type="radio"
                      name="activation-reason"
                      value={option.value}
                      checked={reason === option.value}
                      onChange={() => setReason(option.value)}
                      className="mt-0.5 accent-blue-700"
                    />
                    <span>{option.label}</span>
                  </label>
                ))}
              </div>
            </fieldset>

            <label className="block">
              <span className="mb-1.5 block text-sm font-semibold text-slate-800">{say.rich("ui.anythingElseOptional", { c1: (chunks) => <span className="font-normal text-slate-400">{chunks}</span> })}</span>
              <textarea
                value={detail}
                onChange={(event) => setDetail(event.target.value.slice(0, 600))}
                placeholder={say("ui.tellUsWhatHappened")}
                className="min-h-[72px] w-full resize-y rounded-lg border border-slate-300 px-3 py-2.5 text-sm text-slate-900 outline-none ring-blue-500 placeholder:text-slate-400 focus:ring-2"
              />
            </label>
          </div>

          <div className="flex shrink-0 items-center justify-end gap-3 border-t border-slate-100 px-6 py-3">
              <button type="button" onClick={closeSurvey} className="h-11 rounded-lg px-4 text-sm font-medium text-slate-500 hover:bg-slate-100">{say("ui.notNow")}</button>
              <button type="button" onClick={submit} disabled={!reason || saving} className="h-11 rounded-lg bg-blue-700 px-5 text-sm font-semibold text-white transition-colors hover:bg-blue-800 disabled:cursor-not-allowed disabled:opacity-50">
                {saving ? "Saving..." : say("ui.sendFeedback")}
              </button>
          </div>
          </>
        )}
      </div>
    </div>
  );
}
