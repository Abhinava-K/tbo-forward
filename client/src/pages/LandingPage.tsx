import type { AuthUser } from '../types';
import { ROUTES } from '../utils/router';
import {
  BentoFeaturesSection,
  FloatingNavbar,
  HeroSection,
  MarqueeSection,
  PinnedWorkflowSection,
  StatementKpisSection,
  StickyReceiptsSection,
  TiltedDashboardSection,
} from '../components/landing/UpperSections';
import {
  ClosingCtaSection,
  FieldNotesSection,
  FooterSection,
  IntegrationHubSection,
  PricingSection,
  ProofReceiptSection,
  StickyFaqSection,
} from '../components/landing/LowerSections';

interface LandingPageProps {
  theme: 'dark' | 'light';
  currentUser: AuthUser | null;
  onToggleTheme: () => void;
}

export function LandingPage({
  theme,
  currentUser,
  onToggleTheme,
}: LandingPageProps) {
  const primaryHref = currentUser ? ROUTES.dashboard : ROUTES.signup;
  const primaryLabel = currentUser ? 'Open Dashboard' : 'Start free';

  return (
    <div className="min-h-screen bg-[var(--bg-white)] text-[var(--ink-primary)] selection:bg-[#8AE3AC] selection:text-[#09271A]">
      {/* 1. Floating White/Obsidian Pill Navbar + Mobile Drawer */}
      <FloatingNavbar
        theme={theme}
        currentUser={currentUser}
        onToggleTheme={onToggleTheme}
        primaryHref={primaryHref}
        primaryLabel={primaryLabel}
      />

      <main>
        {/* 2. Deep Forest Atmospheric Hero (#09271A, rounded-b-[32px]) + Strands */}
        <HeroSection
          theme={theme}
          currentUser={currentUser}
          primaryHref={primaryHref}
          primaryLabel={primaryLabel}
        />

        {/* 3. White Canvas: Scroll-Tilted Interactive Dashboard (6 Auto-Looping Tabs) */}
        <TiltedDashboardSection primaryHref={primaryHref} />

        {/* 4. White Canvas: Dual-Row Alternating Emerald/Dot-Matrix Marquee */}
        <MarqueeSection />

        {/* 5. White Canvas: Scroll-Scrubbed Manifesto Statement + 24-Bar Tick-Meter KPIs */}
        <StatementKpisSection />

        {/* 6. Alabaster Canvas (#F5F4F0): Pinned 3-Step Workflow Story */}
        <PinnedWorkflowSection />

        {/* 7. White Canvas: Asymmetric Bento Features + Waveform Footer Strip */}
        <BentoFeaturesSection primaryHref={primaryHref} />

        {/* 8. Alabaster Canvas: Sticky-Stacking Customer Proof Receipts */}
        <StickyReceiptsSection primaryHref={primaryHref} />

        {/* 9. White Canvas: Radial Animated Integration Hub + 3 Capability Cards */}
        <IntegrationHubSection primaryHref={primaryHref} />

        {/* 10. Alabaster Canvas: Audit Proof Split + Digital Contracting Receipt */}
        <ProofReceiptSection />

        {/* 11. Deep Forest Canvas (#09271A): 3-Col Pricing Grid + Monthly/Yearly Toggle */}
        <PricingSection currentUser={currentUser} primaryHref={primaryHref} />

        {/* 12. Alabaster Canvas: 3-Col Field Notes Research Grid + Brief Drawer */}
        <FieldNotesSection primaryHref={primaryHref} />

        {/* 13. White Canvas: Sticky Split FAQ Accordion + Support Card */}
        <StickyFaqSection primaryHref={primaryHref} />

        {/* 14. Alabaster Outer -> Deep Forest Rounded Closing CTA Card */}
        <ClosingCtaSection
          currentUser={currentUser}
          primaryHref={primaryHref}
          primaryLabel={primaryLabel}
        />
      </main>

      {/* 15. Alabaster Multi-Column Footer + Edge-to-Edge TBO FORWARD Wordmark */}
      <FooterSection primaryHref={primaryHref} />
    </div>
  );
}
