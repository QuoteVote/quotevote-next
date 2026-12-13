import { PublicHeader } from "@/components/Public/PublicHeader";
import { PublicFooter } from "@/components/Public/PublicFooter";
import { LandingFeed } from "./LandingFeed";
import {
  LandingClosing,
  LandingCommunities,
  LandingDiscussions,
  LandingHero,
  LandingHowItWorks,
  LandingSpotlight,
  LandingStory,
  LandingSupport,
  LandingValues,
} from "./LandingSections";

/**
 * What guests see at `/`: the landing page of the approved design (#914), with the live public
 * posts (`#feed`) under "See what people are discussing", where every Explore button leads.
 */
export function LandingPage() {
  return (
    <div
      data-testid="landing-page"
      className="qv-auth qv-pub qv-land flex min-h-screen flex-col overflow-x-hidden"
    >
      <a className="ql ql-skip" href="#main">
        Skip to content
      </a>
      <PublicHeader />
      <main id="main" tabIndex={-1}>
        <LandingHero />
        <LandingValues />
        <LandingSpotlight />
        <LandingDiscussions />
        <LandingFeed />
        <LandingHowItWorks />
        <LandingStory />
        <LandingCommunities />
        <LandingSupport />
        <LandingClosing />
      </main>
      <PublicFooter />
    </div>
  );
}
