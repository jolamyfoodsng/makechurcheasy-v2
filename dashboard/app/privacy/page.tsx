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

const sections: { id: string; heading: string; intro?: string; items?: string[] }[] = [
  {
    id: "collect",
    heading: "What we collect",
    items: [
      "Account details: your name, email address, church details and sign-in information. If you sign in with Google, we receive your name, email address and profile picture.",
      "Devices and security: the computers you connect to your account, sign-in sessions, IP address and approximate country.",
      "Plans and payments: your plan, payment records and references. Card and mobile money details are entered with the payment provider, not stored by us.",
      "How the product is used: activity such as features used, downloads, error reports and the recent actions that led to an error.",
      "Content you choose to send to our servers: for example cloud backups, uploaded files, announcements and saved transcripts.",
      "Audio and text for speech and AI features: when you turn these on, the audio or text needed for the task is sent to be processed.",
      "Messages you send us, such as support emails and feedback.",
    ],
  },
  {
    id: "use",
    heading: "How we use it",
    items: [
      "To run your account and provide the app, Dock and website.",
      "To take payments and apply the limits of your plan.",
      "To keep accounts secure, find faults and prevent abuse.",
      "To send account, billing and product emails.",
      "To understand what is useful and whether our advertising works.",
    ],
  },
  {
    id: "cookies",
    heading: "Cookies, analytics and advertising",
    intro: "We use cookies and similar storage to keep you signed in and remember your settings. A first-party cookie also remembers, for up to 90 days, where you first found us.",
    items: [
      "Google Analytics measures visits and pages viewed on our website.",
      "TikTok Pixel tells TikTok about visits to our website so we can measure and improve our TikTok ads. TikTok may link this to your TikTok account and use it under its own privacy policy.",
      "You can block or delete cookies in your browser settings, and ad or tracking blockers can stop the analytics and advertising tools. Blocking sign-in cookies will sign you out.",
    ],
  },
  {
    id: "share",
    heading: "Who we share it with",
    intro: "We do not sell your personal information. We share only what is needed with services that help us operate:",
    items: [
      "Hosting, database, file storage and live streaming providers.",
      "Sign-in providers, including Google.",
      "Payment providers, such as Paystack, Flutterwave, Bachs, MTN Mobile Money and NOWPayments, depending on how you pay.",
      "Email and messaging providers.",
      "Speech-to-text and AI providers, such as AssemblyAI, OpenAI, Anthropic and Google.",
      "Analytics and advertising services: Google Analytics and TikTok.",
      "Authorities, when the law requires it.",
    ],
  },
  {
    id: "keep",
    heading: "Where it goes and how long we keep it",
    intro: "Some of these providers process information outside your country. We keep information while your account is active or as long as we need it for the purposes above, including payment, security and legal records. You can ask us to delete your account and its data.",
  },
  {
    id: "rights",
    heading: "Your choices",
    intro: "You can ask to see, correct, export or delete your personal information, or object to how we use it. Depending on where you live, you may also complain to your data protection authority. You can unsubscribe from product emails at any time.",
  },
  {
    id: "children",
    heading: "Children",
    intro: "MakeChurchEazy is made for church media teams and is not directed at young children. If you believe a child has given us personal information, contact us and we will remove it.",
  },
  {
    id: "changes",
    heading: "Changes to this policy",
    intro: "We will update this page when our practices change, and change the date at the top.",
  },
];

export default function PrivacyPage() {
  return <div className={shared.home}>
    <a className={shared.skipLink} href="#main">Skip to content</a>
    <MarketingHeader />
    <main id="main" className={styles.page}>
      <section className={styles.intro} aria-labelledby="privacy-heading">
        <p className={styles.eyebrow}>Last updated 31 December 2026</p>
        <h1 id="privacy-heading">{title}</h1>
        <p className={styles.lead}>
          This policy explains what MakeChurchEazy collects when you use our website, app and Dock, and what we do with it.
          Questions or requests: <a href="mailto:support@makechurcheazy.com?subject=Privacy">support@makechurcheazy.com</a>.
        </p>
      </section>
      {sections.map((section) => <section key={section.id} className={styles.section} aria-labelledby={`${section.id}-heading`}>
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
