import { useTranslations } from "next-intl";
import type { Metadata } from "next";
import { socialPreview } from "@/lib/social-preview";
import { MarketingFooter, MarketingHeader } from "../marketing-shell";
import shared from "../homepage.module.css";
import PricingContent from "./PricingContent";

const title = "Pricing — Simple plans for every church media team | MakeChurchEazy";
const description = "Compare MakeChurchEazy Free, Basic and Growth plans. See monthly pricing for Nigeria in NGN, African countries in local currency/USD, and global markets in USD.";

export const metadata: Metadata = {
  title: { absolute: title },
  description,
  alternates: { canonical: "/pricing" },
  openGraph: {
    title,
    description,
    type: "website",
    url: "/pricing",
    images: [socialPreview],
  },
  twitter: {
    card: "summary_large_image",
    title,
    description,
    images: [socialPreview],
  },
};

export default function PricingPage() {
  const say = useTranslations();
  return (
    <div className={shared.home}>
      <a className={shared.skipLink} href="#main">{say("ui.skipToContent")}</a>
      <MarketingHeader />
      <PricingContent />
      <MarketingFooter />
    </div>
  );
}
