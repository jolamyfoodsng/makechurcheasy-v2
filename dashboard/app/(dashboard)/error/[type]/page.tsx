"use client";

import { useTranslations } from "next-intl";
import { Link2Off, Clock, MailX, AlertTriangle, MailCheck } from "lucide-react";
import ErrorScreen from "@/components/ErrorScreen";
import { useParams } from "next/navigation";

export default function ErrorView() {
  const say = useTranslations();
  const { type } = useParams();

  if (type === "email-sent") {
    return (
      <ErrorScreen
        title={say("ui.checkYourEmail")}
        description={say("ui.weVeSentAVerificationLinkTo")}
        icon={<MailCheck className="w-12 h-12 text-blue-500" />}
        primaryActionText={say("ui.backToSecurity")}
        primaryActionLink="/security"
      />
    );
  }

  if (type === "invalid-link") {
    return (
      <ErrorScreen
        title={say("ui.invalidLink")}
        description={say("ui.theLinkYouFollowedIsInvalidOr")}
        icon={<Link2Off className="w-12 h-12 text-red-500" />}
      />
    );
  }

  if (type === "expired") {
    return (
      <ErrorScreen
        title={say("ui.linkExpired")}
        description={say("ui.forYourSecurityVerificationLinksExpireAfter")}
        icon={<Clock className="w-12 h-12 text-orange-500" />}
      />
    );
  }

  if (type === "invalid-email") {
    return (
      <ErrorScreen
        title={say("ui.invalidEmailAddress")}
        description={say("ui.weCouldnTVerifyThisEmailAddress")}
        icon={<MailX className="w-12 h-12 text-red-500" />}
      />
    );
  }

  return (
    <ErrorScreen
      title={say("ui.anErrorOccurred")}
      description={say("ui.somethingWentWrongWhileProcessingYourRequest")}
      code="500"
      icon={<AlertTriangle className="w-12 h-12 text-red-500" />}
    />
  );
}
