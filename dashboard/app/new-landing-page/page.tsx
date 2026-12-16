import type { Metadata } from "next";
import NewLanding from "./NewLanding";

// A side-by-side redesign of the home page. Kept out of search results so it never competes with "/".
export const metadata: Metadata = {
  title: { absolute: "Show Bible Verses, Lyrics & Lower Thirds in OBS | MakeChurchEazy" },
  description:
    "Church presentation software for OBS Studio and vMix. Verse AI finds Bible verses as they are preached. Show verses, worship lyrics, media and lower thirds on your livestream or projector. Free plan available.",
  alternates: { canonical: "/" },
  robots: { index: false, follow: false },
};

export default function Page() {
  return <NewLanding />;
}
