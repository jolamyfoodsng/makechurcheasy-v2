import { getTrialDays } from "@/lib/trialOffer";
import SignupForm from "./SignupForm";

// Read on every visit, so a change in Admin > Settings > Trial shows here without a deploy.
export const dynamic = "force-dynamic";

export default async function SignupPage() {
  return <SignupForm trialDays={await getTrialDays()} />;
}
