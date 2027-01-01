import { useTranslations } from "next-intl";
import type { Translate } from "@/i18n/translate";
import type { Metadata } from "next";
import { socialPreview } from "@/lib/social-preview";
import { MarketingFooter, MarketingHeader } from "../marketing-shell";
import shared from "../homepage.module.css";
import styles from "../about/about.module.css";

const title = "Privacy Policy";
const description = "What MakeChurchEazy collects, why it is used, who helps us process it and the choices you have.";

export const metadata: Metadata = {
  title,
  description,
  alternates: { canonical: "/privacy" },
  openGraph: { images: [socialPreview], title, description, url: "/privacy" },
};

const sections = (say: Translate): { id: string; heading: string; intro?: string; items?: string[] }[] => [
  {
    id: "collect",
    heading: say("ui.whatWeCollect"),
    items: [
      say("ui.accountDetailsYourNameEmailAddressChurch"),
      say("ui.devicesAndSecurityTheComputersYouConnect"),
      say("ui.plansAndPaymentsYourPlanPaymentRecords"),
      say("ui.howTheProductIsUsedActivitySuch"),
      say("ui.contentYouChooseToSendToOur"),
      say("ui.audioAndTextForSpeechAndAi"),
      say("ui.messagesYouSendUsSuchAsSupport"),
    ],
  },
  {
    id: "use",
    heading: say("ui.howWeUseIt"),
    items: [
      say("ui.toRunYourAccountAndProvideThe"),
      say("ui.toTakePaymentsAndApplyTheLimits"),
      say("ui.toKeepAccountsSecureFindFaultsAnd"),
      say("ui.toSendAccountBillingAndProductEmails"),
      say("ui.toUnderstandWhatIsUsefulAndWhether"),
    ],
  },
  {
    id: "cookies",
    heading: say("ui.cookiesAnalyticsAndAdvertising"),
    intro: say("ui.weUseCookiesAndSimilarStorageTo"),
    items: [
      say("ui.googleAnalyticsMeasuresVisitsAndPagesViewed"),
      say("ui.tiktokPixelTellsTiktokAboutVisitsTo"),
      say("ui.youCanBlockOrDeleteCookiesIn"),
    ],
  },
  {
    id: "share",
    heading: say("ui.whoWeShareItWith"),
    intro: say("ui.weDoNotSellYourPersonalInformation"),
    items: [
      say("ui.hostingDatabaseFileStorageAndLiveStreaming"),
      say("ui.signInProvidersIncludingGoogle"),
      say("ui.paymentProvidersSuchAsPaystackFlutterwaveBachs"),
      say("ui.emailAndMessagingProviders"),
      say("ui.speechToTextAndAiProvidersSuch"),
      say("ui.analyticsAndAdvertisingServicesGoogleAnalyticsAnd"),
      say("ui.authoritiesWhenTheLawRequiresIt"),
    ],
  },
  {
    id: "keep",
    heading: say("ui.whereItGoesAndHowLongWe"),
    intro: say("ui.someOfTheseProvidersProcessInformationOutside"),
  },
  {
    id: "rights",
    heading: say("ui.yourChoices"),
    intro: say("ui.youCanAskToSeeCorrectExport"),
  },
  {
    id: "children",
    heading: say("ui.children"),
    intro: say("ui.makechurcheazyIsMadeForChurchMediaTeams"),
  },
  {
    id: "changes",
    heading: say("ui.changesToThisPolicy"),
    intro: say("ui.weWillUpdateThisPageWhenOur"),
  },
];

export default function PrivacyPage() {
  const say = useTranslations();
  return <div className={shared.home}>
    <a className={shared.skipLink} href="#main">{say("ui.skipToContent")}</a>
    <MarketingHeader />
    <main id="main" className={styles.page}>
      <section className={styles.intro} aria-labelledby="privacy-heading">
        <p className={styles.eyebrow}>{say("ui.lastUpdated31December2026")}</p>
        <h1 id="privacy-heading">{say("ui.privacyPolicyTitle")}</h1>
        <p className={styles.lead}>
          {say.rich("ui.thisPolicyExplainsWhatMakechurcheazyCollectsWhen", { c1: (chunks) => <a href="mailto:support@makechurcheazy.com?subject=Privacy">{chunks}</a> })}
        </p>
      </section>
      {sections(say).map((section) => <section key={section.id} className={styles.section} aria-labelledby={`${section.id}-heading`}>
        <h2 id={`${section.id}-heading`}>{section.heading}</h2>
        {section.intro && <p>{section.intro}</p>}
        {section.items && <ul style={{ paddingLeft: 20, listStyle: "disc", color: "var(--secondary)", fontSize: 17, lineHeight: 1.8 }}>
          {section.items.map((item) => <li key={item}>{item}</li>)}
        </ul>}
      </section>)}
    </main>
    <MarketingFooter />
  </div>;
}
