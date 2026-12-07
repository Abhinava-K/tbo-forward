import { useEffect, useId, useState } from 'react';
import type { FormEvent } from 'react';
import {
  Activity,
  ArrowRight,
  BarChart3,
  BookOpen,
  Building2,
  Check,
  Database,
  FileSpreadsheet,
  Globe,
  HelpCircle,
  Layers,
  Lock,
  Minus,
  Plane,
  Plus,
  RefreshCw,
  Server,
  ShieldCheck,
  Terminal,
  Webhook,
  X,
} from 'lucide-react';
import type { AuthUser } from '../../types';
import { ROUTES, navigateTo } from '../../utils/router';
import {
  BinaryScrambleText,
  CountUpMetric,
  SectionEyebrow,
  SectionFooterStrip,
  WordRevealHeading,
} from '../MetrivoMotion';
import { FAQ_ITEMS, FIELD_NOTES, PRICING_TIERS } from './LandingData';
import type { FieldNoteItem } from './LandingData';

/* -------------------------------------------------------------------------- */
/* 9. Radial Animated Integration Hub + 3 Capability Cards                    */
/* -------------------------------------------------------------------------- */

const LEFT_HUB_TILES = [
  { name: 'Sabre GDS', icon: Plane },
  { name: 'Amadeus API', icon: Globe },
  { name: 'Hotel XML', icon: Building2 },
  { name: 'OTA Crawler', icon: Activity },
  { name: 'Net Sheets', icon: FileSpreadsheet },
  { name: 'FX Feeds', icon: RefreshCw },
] as const;

const RIGHT_HUB_TILES = [
  { name: 'Agent Portal', icon: Database },
  { name: 'ERP PO Sync', icon: Server },
  { name: 'Rate Webhooks', icon: Webhook },
  { name: 'Risk Guard', icon: Lock },
  { name: 'BI Ledger', icon: BarChart3 },
  { name: 'CLI / SDK', icon: Terminal },
] as const;

export function IntegrationHubSection({ primaryHref }: { primaryHref: string }) {
  const [toggleStates, setToggleStates] = useState<{
    autoUndercut: boolean;
    l2bFilter: boolean;
    personaLoop: boolean;
  }>({
    autoUndercut: true,
    l2bFilter: true,
    personaLoop: false,
  });

  const handleToggle = (key: keyof typeof toggleStates) => {
    setToggleStates((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  return (
    <section className="border-b border-[var(--border-light)] bg-[var(--bg-white)] px-6 py-[96px] sm:px-10 lg:py-[128px]">
      <div className="mx-auto max-w-[1240px]">
        <div className="mx-auto flex max-w-[660px] flex-col items-center gap-4 text-center">
          <SectionEyebrow
            label="Ecosystem"
            icon={<Webhook className="h-[11px] w-[11px]" strokeWidth={2.2} />}
          />
          <WordRevealHeading
            text="Plugs into your contracting feeds, GDS, and ledger."
            as="h2"
          />
          <p className="text-[15.5px] leading-[1.55] text-[var(--ink-secondary)]">
            No rip-and-replace procurement software. Stream candidate allotments in, push verified
            retail-beating quotes out.
          </p>
        </div>

        {/* Radial 3-Zone Hub with Animated Bezier Beam Layer */}
        <div className="relative mt-14 flex flex-col items-center justify-between gap-8 md:flex-row">
          {/* SVG Connectors Behind Tiles (Desktop/Tablet) */}
          <svg
            viewBox="0 0 1000 220"
            preserveAspectRatio="none"
            className="pointer-events-none absolute inset-0 hidden h-full w-full md:block"
            aria-hidden="true"
          >
            {[42, 110, 178].map((yVal, idx) => {
              const leftPath = `M 210 ${yVal} C 350 ${yVal}, 395 110, 495 110`;
              const rightPath = `M 790 ${yVal} C 650 ${yVal}, 605 110, 505 110`;
              return (
                <g key={yVal}>
                  <path
                    d={leftPath}
                    fill="none"
                    stroke="var(--border-light)"
                    strokeWidth="1.4"
                  />
                  <path
                    d={leftPath}
                    fill="none"
                    stroke="var(--accent-emerald)"
                    strokeWidth="2"
                    strokeLinecap="round"
                    className="tbo-beam-pulse"
                    style={{ animationDelay: `${idx * 0.55}s` }}
                  />
                  <path
                    d={rightPath}
                    fill="none"
                    stroke="var(--border-light)"
                    strokeWidth="1.4"
                  />
                  <path
                    d={rightPath}
                    fill="none"
                    stroke="var(--accent-emerald)"
                    strokeWidth="2"
                    strokeLinecap="round"
                    className="tbo-beam-pulse"
                    style={{ animationDelay: `${idx * 0.55 + 0.25}s` }}
                  />
                </g>
              );
            })}
          </svg>

          {/* Left 2x3 Crisp White Bordered Tiles (#FFFFFF / #E3E9E1) */}
          <div className="relative z-10 grid grid-cols-3 gap-3.5 md:grid-cols-2">
            {LEFT_HUB_TILES.map((tile) => {
              const Icon = tile.icon;
              return (
                <div
                  key={tile.name}
                  title={tile.name}
                  className="flex h-[76px] w-[76px] flex-col items-center justify-center rounded-[20px] border border-[var(--border-soft)] bg-[var(--bg-card-surface)] text-[var(--ink-primary)] shadow-[0_6px_18px_rgba(16,55,42,0.05)] transition-transform duration-150 hover:-translate-y-0.5"
                >
                  <Icon className="h-[24px] w-[24px]" strokeWidth={1.65} />
                </div>
              );
            })}
          </div>

          {/* Center 132x132 Dark Forest Solver Core + Concentric #8FD3AE Halos */}
          <div
            style={{
              boxShadow:
                '0 0 0 12px rgba(143, 211, 174, 0.16), 0 0 0 26px rgba(143, 211, 174, 0.08)',
            }}
            className="relative z-10 flex h-[116px] w-[116px] shrink-0 items-center justify-center rounded-[34px] bg-[#10372A] text-[#8FD3AE] sm:h-[132px] sm:w-[132px]"
          >
            <svg
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.9"
              strokeLinecap="round"
              strokeLinejoin="round"
              className="relative h-[40px] w-[40px]"
              aria-hidden="true"
            >
              <circle cx="12" cy="5" r="2.2" />
              <circle cx="5" cy="12" r="2.2" />
              <circle cx="19" cy="12" r="2.2" />
              <circle cx="12" cy="19" r="2.2" />
              <path d="M10.2 6.8 6.8 10.2M7.2 12h9.6M13.8 17.2l3.4-3.4" />
            </svg>
          </div>

          {/* Right 2x3 Crisp White Bordered Tiles (#FFFFFF / #E3E9E1) */}
          <div className="relative z-10 grid grid-cols-3 gap-3.5 md:grid-cols-2">
            {RIGHT_HUB_TILES.map((tile) => {
              const Icon = tile.icon;
              return (
                <div
                  key={tile.name}
                  title={tile.name}
                  className="flex h-[76px] w-[76px] flex-col items-center justify-center rounded-[20px] border border-[var(--border-soft)] bg-[var(--bg-card-surface)] text-[var(--ink-primary)] shadow-[0_6px_18px_rgba(16,55,42,0.05)] transition-transform duration-150 hover:-translate-y-0.5"
                >
                  <Icon className="h-[24px] w-[24px]" strokeWidth={1.65} />
                </div>
              );
            })}
          </div>
        </div>

        {/* Row of 3 Capability Cards Below Hub */}
        <div className="mt-14 grid grid-cols-1 gap-5 md:grid-cols-3">
          {/* Card 1: Connection Status Widget */}
          <div className="flex flex-col justify-between rounded-[20px] border border-[var(--border-light)] bg-[var(--bg-card-subtle)] p-6">
            <div>
              <h3 className="text-[17.5px] font-medium tracking-[-0.015em] text-[var(--ink-primary)]">
                Two-way channel sync
              </h3>
              <p className="mt-1.5 text-[13.5px] leading-[1.5] text-[var(--ink-secondary)]">
                Reconcile bedbank supplier allotments directly with live comp-set streams.
              </p>
            </div>
            <div className="mt-5 rounded-[12px] border border-[var(--border-light)] bg-[var(--bg-card-surface)] p-3.5">
              <div className="flex items-center justify-between text-[12px]">
                <span className="font-medium text-[var(--ink-primary)]">Sabre · Net Feed</span>
                <span className="inline-flex items-center gap-1 rounded-full bg-[var(--accent-mint-soft)] px-2 py-0.5 font-mono text-[10.5px] font-semibold text-[var(--accent-emerald)]">
                  <span className="h-1.5 w-1.5 rounded-full bg-[var(--accent-emerald)]" />
                  Connected
                </span>
              </div>
              <div className="mt-2 font-mono text-[11px] text-[var(--ink-muted)] tabular-nums">
                Last sync: 0.4s ago · 1,420 SKUs
              </div>
            </div>
          </div>

          {/* Card 2: Interactive Toggle Switches */}
          <div className="flex flex-col justify-between rounded-[20px] border border-[var(--border-light)] bg-[var(--bg-card-subtle)] p-6">
            <div>
              <h3 className="text-[17.5px] font-medium tracking-[-0.015em] text-[var(--ink-primary)]">
                Policy guardrails
              </h3>
              <p className="mt-1.5 text-[13.5px] leading-[1.5] text-[var(--ink-secondary)]">
                Enable automated rate protection before PO commitments are signed.
              </p>
            </div>
            <div className="mt-5 space-y-2.5">
              {(
                [
                  ['autoUndercut', 'Enforce -6% OTA retail cap'],
                  ['l2bFilter', 'Scrub crawler L2B > 85x'],
                  ['personaLoop', 'Auto-apply closed-loop weights'],
                ] as const
              ).map(([key, label]) => {
                const enabled = toggleStates[key];
                return (
                  <button
                    key={key}
                    type="button"
                    role="switch"
                    aria-checked={enabled}
                    onClick={() => handleToggle(key)}
                    className="flex w-full items-center justify-between rounded-[11px] border border-[var(--border-light)] bg-[var(--bg-card-surface)] px-3 py-2 text-left"
                  >
                    <span className="text-[12px] font-medium text-[var(--ink-primary)]">
                      {label}
                    </span>
                    <span
                      className={`relative inline-flex h-[18px] w-[32px] shrink-0 items-center rounded-full transition-colors ${
                        enabled ? 'bg-[var(--accent-emerald)]' : 'bg-[var(--tick-muted)]'
                      }`}
                    >
                      <span
                        className={`inline-block h-[14px] w-[14px] rounded-full border border-black/10 bg-white transition-transform ${
                          enabled ? 'translate-x-[16px]' : 'translate-x-[2px]'
                        }`}
                      />
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Card 3: Dark Forest JSON Webhook Payload */}
          <div className="flex flex-col justify-between rounded-[20px] bg-[#10372A] p-6 text-white">
            <div>
              <span className="font-mono text-[10.5px] text-[#8FD3AE]">SIGNED WEBHOOK</span>
              <h3 className="mt-1.5 text-[17.5px] font-medium tracking-[-0.015em] text-white">
                Deterministic JSON dispatch
              </h3>
            </div>
            <pre className="mt-4 overflow-x-auto rounded-[12px] border border-white/10 bg-[#17483A] p-3.5 font-mono text-[11px] leading-[1.6] text-[#CFEEDD] tabular-nums">
              {`{\n  "corridor": "GOI-HTL-05",\n  "committed_rms": 499,\n  "agent_sell": 263,\n  "undercut_vs_retail": "-6.1%"\n}`}
            </pre>
          </div>
        </div>

        <SectionFooterStrip
          label="Configure workspace integrations"
          href={primaryHref}
          onClick={() => navigateTo(primaryHref)}
        />
      </div>
    </section>
  );
}

/* -------------------------------------------------------------------------- */
/* 10. Proof Split + Digital Contracting Receipt Card (#F5F4F0 Alabaster)     */
/* -------------------------------------------------------------------------- */

export function ProofReceiptSection() {
  return (
    <section className="border-b border-[var(--border-light)] bg-[var(--bg-alabaster)] px-6 py-[96px] sm:px-10 lg:py-[128px]">
      <div className="mx-auto grid max-w-[1240px] grid-cols-1 gap-12 lg:grid-cols-[1.15fr_0.85fr] lg:items-center">
        {/* Left 58%: Eyebrow, H2, 2x2 Hairline Proof Metrics */}
        <div>
          <SectionEyebrow
            label="Proof"
            icon={<ShieldCheck className="h-[11px] w-[11px]" strokeWidth={2.2} />}
          />
          <WordRevealHeading
            text="Audit-grade proof behind every locked room night."
            as="h2"
            className="mt-4 text-[clamp(2rem,3.4vw,2.875rem)] font-medium leading-[1.1] tracking-[-0.03em] text-[var(--ink-primary)] text-balance"
          />
          <p className="mt-4 max-w-[520px] text-[15.5px] leading-[1.55] text-[var(--ink-secondary)]">
            Every recommendation emits a deterministic audit trail comparing contracted net cost,
            live retail ceiling, Look-to-Book conversion score, and seasonal persona priors.
          </p>

          {/* 2x2 Hairline Divided KPI Grid */}
          <div className="mt-10 grid grid-cols-2 border-t border-[var(--border-light)]">
            {[
              { metric: '96.4%', desc: 'Verified seasonal block fill rate' },
              { metric: '-8.4%', desc: 'Mean agent undercut below public OTAs' },
              { metric: '1.4s', desc: 'Full portfolio MILP solve latency' },
              { metric: '0', desc: 'Unbudgeted capital breaches across POs' },
            ].map((item, idx) => (
              <div
                key={item.desc}
                className={`py-6 ${
                  idx % 2 === 1 ? 'border-l border-[var(--border-light)] pl-6' : 'pr-6'
                } ${idx < 2 ? 'border-b border-[var(--border-light)]' : ''}`}
              >
                <p className="font-mono text-[32px] font-medium leading-none tracking-[-0.03em] text-[var(--ink-primary)] tabular-nums sm:text-[36px]">
                  <CountUpMetric value={item.metric} />
                </p>
                <p className="mt-2 text-[13.5px] text-[var(--ink-secondary)]">{item.desc}</p>
              </div>
            ))}
          </div>
        </div>

        {/* Right 42%: #F2F4EF Paper Stage Wrapping #FFFFFF AgentNote Receipt */}
        <div className="rounded-[32px] border border-[var(--border-light)] bg-[var(--bg-card-subtle)] p-4 sm:p-6">
          <div className="relative rounded-[22px] border border-[var(--border-soft)] bg-[var(--bg-card-surface)] p-7 shadow-[0_20px_56px_rgba(16,55,42,0.08)] sm:p-8">
            <div className="flex items-center justify-between border-b border-dashed border-[var(--border-light)] pb-4">
              <span className="font-mono text-[11.5px] font-medium text-[var(--ink-muted)]">
                To: TBO Contracting Desk · Q4–Q1
              </span>
              <span className="font-mono text-[11px] text-[var(--accent-emerald)] tabular-nums">
                BATCH #4092-MILP
              </span>
            </div>

            <div className="mt-6 space-y-4 text-[14.5px] leading-[1.6] text-[var(--ink-secondary)]">
              <p>
                Allotment batch reconciled across{' '}
                <strong className="font-medium text-[var(--ink-primary)]">18 priority corridors</strong>.
                Comp-set crawler removed 2,720x look-to-book spike outliers before capital sizing.
              </p>
              <p>
                Final dispatch locked{' '}
                <strong className="font-mono font-medium text-[var(--accent-emerald)] tabular-nums">
                  499 rooms
                </strong>{' '}
                in Goa Coastal Suites at{' '}
                <strong className="font-mono font-medium text-[var(--accent-emerald)] tabular-nums">
                  $263/nt
                </strong>{' '}
                (<strong className="text-[var(--accent-emerald)]">-6.1% vs retail</strong>), securing a
                realized{' '}
                <strong className="font-mono font-medium text-[var(--accent-emerald)] tabular-nums">
                  +24.8%
                </strong>{' '}
                net margin settlement.
              </p>
            </div>

            <div className="mt-7 flex items-center justify-between border-t border-dashed border-[var(--border-light)] pt-5">
              <div className="flex items-center gap-3">
                <span className="flex h-10 w-10 items-center justify-center rounded-full bg-[#0A281E] font-mono text-[11px] font-semibold text-[#8FD3AE]">
                  TF
                </span>
                <div>
                  <p className="text-[12.5px] font-medium text-[var(--ink-primary)]">
                    TBO Forward Solver
                  </p>
                  <p className="font-mono text-[10.5px] text-[var(--ink-muted)] tabular-nums">
                    Signed via HMAC-SHA256
                  </p>
                </div>
              </div>

              {/* 76px Circular Dashed #2F8F62 Verified Stamp */}
              <div className="flex h-[76px] w-[76px] -rotate-12 items-center justify-center rounded-full border-2 border-dashed border-[var(--accent-emerald)]/70 font-mono text-[9.5px] font-semibold tracking-[0.08em] text-[var(--accent-emerald)]">
                VERIFIED
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}

/* -------------------------------------------------------------------------- */
/* 11. Dark Forest Pricing Band (#09271A + Monthly/Yearly Pill Toggle)        */
/* -------------------------------------------------------------------------- */

export function PricingSection({
  currentUser,
  primaryHref,
}: {
  currentUser: AuthUser | null;
  primaryHref: string;
}) {
  const [billing, setBilling] = useState<'monthly' | 'yearly'>('yearly');

  return (
    <section
      id="pricing"
      className="relative overflow-hidden bg-[#10372A] px-6 py-[96px] text-white sm:px-10 lg:py-[128px]"
      style={{
        backgroundImage:
          'radial-gradient(90% 65% at 50% 0%, #1C4E39 0%, #10372A 50%, #0A281E 100%)',
      }}
    >
      {/* Subtle Evergreen Canopy / Topographic Contour SVG Overlay */}
      <svg
        viewBox="0 0 1440 700"
        preserveAspectRatio="none"
        className="pointer-events-none absolute inset-0 h-full w-full opacity-[0.09]"
        aria-hidden="true"
      >
        <path
          d="M-60 520 Q 320 340 720 460 T 1500 320"
          fill="none"
          stroke="#8AE3AC"
          strokeWidth="1.5"
        />
        <path
          d="M-60 610 Q 420 430 820 550 T 1500 410"
          fill="none"
          stroke="#8AE3AC"
          strokeWidth="1.2"
        />
        <circle cx="1180" cy="140" r="240" fill="none" stroke="#8AE3AC" strokeWidth="1" />
        <circle cx="220" cy="560" r="190" fill="none" stroke="#8AE3AC" strokeWidth="1" />
      </svg>

      <div className="relative z-10 mx-auto max-w-[1240px]">
        <div className="mx-auto flex max-w-[660px] flex-col items-center gap-4 text-center">
          <SectionEyebrow
            label="Pricing"
            darkSurface={true}
            icon={<Layers className="h-[11px] w-[11px]" strokeWidth={2.2} />}
          />
          <WordRevealHeading
            text="Predictable pricing aligned with protected volume."
            as="h2"
            className="text-[clamp(2rem,3.4vw,2.875rem)] font-medium leading-[1.1] tracking-[-0.03em] text-white text-balance"
          />
          <p className="text-[15.5px] leading-[1.55] text-white/70">
            Start free on benchmark corridors. Upgrade when ready for live supplier PO optimization.
          </p>

          {/* Animated Monthly | Yearly Pill Toggle */}
          <div className="mt-2 inline-flex items-center rounded-full border border-white/15 bg-[#17483A] p-1">
            <button
              type="button"
              onClick={() => setBilling('monthly')}
              className={`rounded-full px-4 py-1.5 text-[12.5px] font-medium transition-colors ${
                billing === 'monthly'
                  ? 'bg-white text-[#10372A]'
                  : 'text-white/75 hover:text-white'
              }`}
            >
              Monthly
            </button>
            <button
              type="button"
              onClick={() => setBilling('yearly')}
              className={`inline-flex items-center gap-1.5 rounded-full px-4 py-1.5 text-[12.5px] font-medium transition-colors ${
                billing === 'yearly'
                  ? 'bg-[#8FD3AE] text-[#0A281E]'
                  : 'text-white/75 hover:text-white'
              }`}
            >
              <span>Yearly</span>
              <span className="font-mono text-[10.5px] font-semibold tabular-nums">-20%</span>
            </button>
          </div>
        </div>

        {/* 3-Column Pricing Grid */}
        <div className="mt-12 grid grid-cols-1 gap-6 lg:grid-cols-3 lg:items-stretch">
          {PRICING_TIERS.map((tier) => {
            const activePrice = billing === 'yearly' ? tier.yearlyPrice : tier.monthlyPrice;
            const isMintCard = Boolean(tier.featured);

            return (
              <div
                key={tier.id}
                className={`flex flex-col justify-between rounded-[22px] p-7 transition-transform duration-150 ${
                  isMintCard
                    ? 'bg-[#8FD3AE] text-[#0A281E] shadow-[0_24px_60px_rgba(0,0,0,0.28)]'
                    : 'border border-[var(--border-light)] bg-[var(--bg-card-surface)] text-[var(--ink-primary)]'
                }`}
              >
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="text-[19px] font-medium tracking-[-0.015em]">
                      {tier.name}
                    </h3>
                    {tier.badge && (
                      <span className="rounded-full bg-[#10372A] px-2.5 py-0.5 text-[11px] font-medium text-[#8FD3AE]">
                        {tier.badge}
                      </span>
                    )}
                  </div>

                  <p
                    className={`mt-2 text-[13.5px] leading-[1.5] ${
                      isMintCard ? 'text-[#0A281E]/80' : 'text-[var(--ink-secondary)]'
                    }`}
                  >
                    {tier.tagline}
                  </p>

                  <div className="mt-6 flex items-baseline gap-1.5">
                    <span className="font-mono text-[42px] font-medium leading-none tracking-[-0.03em] tabular-nums">
                      ${activePrice}
                    </span>
                    <span
                      className={`font-mono text-[12.5px] ${
                        isMintCard ? 'text-[#0A281E]/75' : 'text-[var(--ink-muted)]'
                      }`}
                    >
                      {tier.unit}
                    </span>
                  </div>

                  <ul
                    className={`mt-7 space-y-3 border-t pt-6 ${
                      isMintCard ? 'border-[#0A281E]/15' : 'border-[var(--border-light)]'
                    }`}
                  >
                    {tier.features.map((feat) => (
                      <li key={feat} className="flex items-start gap-2.5 text-[13.5px]">
                        <Check
                          className={`mt-0.5 h-4 w-4 shrink-0 ${
                            isMintCard ? 'text-[#0A281E]' : 'text-[var(--accent-emerald)]'
                          }`}
                          strokeWidth={2.2}
                        />
                        <span>{feat}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                <a
                  href={primaryHref}
                  onClick={(e) => {
                    e.preventDefault();
                    navigateTo(primaryHref);
                  }}
                  className={`mt-8 inline-flex h-[46px] items-center justify-center rounded-[12px] text-[14px] font-medium transition-opacity hover:opacity-90 ${
                    isMintCard
                      ? 'bg-[#10372A] text-white'
                      : 'bg-[#10372A] text-white dark:bg-[#8FD3AE] dark:text-[#0A281E]'
                  }`}
                >
                  {currentUser ? 'Open Workspace' : tier.cta}
                </a>
              </div>
            );
          })}
        </div>

        {/* Minimal Trust Bar */}
        <div className="mt-10 flex flex-wrap items-center justify-center gap-6 text-[12.5px] text-white/65">
          <span>No hidden markups</span>
          <span className="h-3 w-px bg-white/15" />
          <span>Cancel anytime</span>
          <span className="h-3 w-px bg-white/15" />
          <span>Deterministic MILP audit trails</span>
        </div>
      </div>
    </section>
  );
}

/* -------------------------------------------------------------------------- */
/* 12. 3-Col Field Notes Grid (#F5F4F0 Alabaster) + Inline Brief Drawer       */
/* -------------------------------------------------------------------------- */

function FieldNoteVisual({ type }: { type: FieldNoteItem['visualType'] }) {
  if (type === 'curve') {
    return (
      <svg viewBox="0 0 320 140" className="h-full w-full" aria-hidden="true">
        <path
          d="M 16 112 C 68 110, 92 42, 134 38 C 176 34, 198 92, 304 88"
          fill="none"
          stroke="currentColor"
          strokeOpacity="0.25"
          strokeWidth="1.5"
          strokeDasharray="4 4"
        />
        <path
          d="M 16 116 C 74 114, 118 84, 168 74 C 224 64, 260 56, 304 52"
          fill="none"
          stroke="#1D9E63"
          strokeWidth="2.2"
        />
        <circle cx="168" cy="74" r="4" fill="#1D9E63" />
      </svg>
    );
  }
  if (type === 'matrix') {
    return (
      <svg viewBox="0 0 320 140" className="h-full w-full" aria-hidden="true">
        {[0, 1, 2, 3, 4].map((col) =>
          [0, 1, 2].map((row) => (
            <rect
              key={`${col}-${row}`}
              x={38 + col * 52}
              y={26 + row * 32}
              width="38"
              height="20"
              rx="5"
              fill={col === 3 && row === 1 ? '#1D9E63' : 'currentColor'}
              fillOpacity={col === 3 && row === 1 ? 0.85 : 0.08}
            />
          ))
        )}
      </svg>
    );
  }
  return (
    <svg viewBox="0 0 320 140" className="h-full w-full" aria-hidden="true">
      <circle
        cx="132"
        cy="70"
        r="40"
        fill="none"
        stroke="currentColor"
        strokeOpacity="0.24"
        strokeWidth="1.5"
      />
      <circle
        cx="186"
        cy="70"
        r="40"
        fill="#1D9E63"
        fillOpacity="0.14"
        stroke="#1D9E63"
        strokeWidth="1.8"
      />
      <circle cx="159" cy="70" r="4" fill="#1D9E63" />
    </svg>
  );
}

export function FieldNotesSection({ primaryHref }: { primaryHref: string }) {
  const [selectedNote, setSelectedNote] = useState<FieldNoteItem | null>(null);

  useEffect(() => {
    if (!selectedNote) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setSelectedNote(null);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [selectedNote]);

  return (
    <section className="border-b border-[var(--border-light)] bg-[var(--bg-alabaster)] px-6 py-[96px] sm:px-10 lg:py-[128px]">
      <div className="mx-auto max-w-[1240px]">
        <div className="max-w-[660px] space-y-4">
          <SectionEyebrow
            label="Field notes"
            icon={<BookOpen className="h-[11px] w-[11px]" strokeWidth={2.2} />}
          />
          <WordRevealHeading
            text="Research notes from quantitative supply teams."
            as="h2"
          />
        </div>

        <div className="mt-12 grid grid-cols-1 gap-6 md:grid-cols-3">
          {FIELD_NOTES.map((note) => (
            <article
              key={note.id}
              className="flex flex-col justify-between overflow-hidden rounded-[20px] border border-[var(--border-light)] bg-[var(--bg-card-surface)] transition-transform duration-150 hover:-translate-y-0.5"
            >
              <div>
                <div className="h-[148px] border-b border-[var(--border-light)] bg-[var(--bg-card-subtle)] p-4 text-[var(--ink-primary)]">
                  <FieldNoteVisual type={note.visualType} />
                </div>
                <div className="p-6">
                  <div className="flex items-center justify-between gap-2 text-[11.5px]">
                    <span className="rounded-full bg-[var(--accent-mint-soft)] px-2.5 py-0.5 font-medium text-[var(--accent-emerald)]">
                      {note.category}
                    </span>
                    <BinaryScrambleText
                      text={note.readTime}
                      className="text-[11px] text-[var(--ink-muted)]"
                    />
                  </div>
                  <h3 className="mt-3 text-[18px] font-medium leading-[1.35] tracking-[-0.015em] text-[var(--ink-primary)]">
                    {note.title}
                  </h3>
                  <p className="mt-2 text-[13.5px] leading-[1.55] text-[var(--ink-secondary)]">
                    {note.excerpt}
                  </p>
                </div>
              </div>

              <div className="px-6 pb-6">
                <button
                  type="button"
                  onClick={() => setSelectedNote(note)}
                  className="inline-flex items-center gap-1.5 text-[13px] font-medium text-[var(--ink-primary)] transition-colors hover:text-[var(--accent-emerald)]"
                >
                  <span>Read field note</span>
                  <ArrowRight className="h-3.5 w-3.5" />
                </button>
              </div>
            </article>
          ))}
        </div>

        <SectionFooterStrip
          label="Open quantitative desk"
          href={primaryHref}
          onClick={() => navigateTo(primaryHref)}
        />
      </div>

      {/* Concise Modal Reader when a Field Note is opened */}
      {selectedNote && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={selectedNote.title}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4 overscroll-contain"
          onClick={() => setSelectedNote(null)}
        >
          <div
            className="w-full max-w-[540px] rounded-[22px] border border-[var(--border-light)] bg-[var(--bg-card-surface)] p-7 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-4">
              <div>
                <span className="rounded-full bg-[var(--accent-mint-soft)] px-2.5 py-0.5 text-[11px] font-medium text-[var(--accent-emerald)]">
                  {selectedNote.category} · {selectedNote.readTime}
                </span>
                <h3 className="mt-3 text-[21px] font-medium leading-[1.3] tracking-[-0.015em] text-[var(--ink-primary)]">
                  {selectedNote.title}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setSelectedNote(null)}
                aria-label="Close field note"
                className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-[var(--border-light)] text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <ul className="mt-5 space-y-3 border-t border-[var(--border-light)] pt-5">
              {selectedNote.takeaways.map((point) => (
                <li
                  key={point}
                  className="flex items-start gap-2.5 text-[14px] leading-[1.55] text-[var(--ink-secondary)]"
                >
                  <Check className="mt-1 h-3.5 w-3.5 shrink-0 text-[var(--accent-emerald)]" />
                  <span>{point}</span>
                </li>
              ))}
            </ul>

            <div className="mt-6 flex justify-end">
              <button
                type="button"
                onClick={() => {
                  setSelectedNote(null);
                  navigateTo(primaryHref);
                }}
                className="inline-flex h-[40px] items-center gap-2 rounded-[10px] bg-[#10372A] px-4 text-[13px] font-medium text-white dark:bg-[#8FD3AE] dark:text-[#0A281E]"
              >
                <span>Open Solver</span>
                <ArrowRight className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}

/* -------------------------------------------------------------------------- */
/* 13. Sticky Split FAQ Accordion (#FFFFFF White)                             */
/* -------------------------------------------------------------------------- */

export function StickyFaqSection({ primaryHref }: { primaryHref: string }) {
  const [openIdx, setOpenIdx] = useState<number | null>(0);

  return (
    <section
      id="faq"
      className="border-b border-[var(--border-light)] bg-[var(--bg-white)] px-6 py-[96px] sm:px-10 lg:py-[128px]"
    >
      <div className="mx-auto grid max-w-[1240px] grid-cols-1 gap-10 lg:grid-cols-[0.36fr_0.64fr] lg:items-start">
        {/* Left Sticky Header + Support Card */}
        <div className="lg:sticky lg:top-[104px]">
          <SectionEyebrow
            label="FAQ"
            icon={<HelpCircle className="h-[11px] w-[11px]" strokeWidth={2.2} />}
          />
          <WordRevealHeading
            text="Straight answers for supply desks."
            as="h2"
            className="mt-4 text-[clamp(2rem,3vw,2.75rem)] font-medium leading-[1.1] tracking-[-0.03em] text-[var(--ink-primary)] text-balance"
          />

          <div className="mt-8 rounded-[18px] border border-[var(--border-light)] bg-[var(--bg-card-subtle)] p-5">
            <div className="flex items-center -space-x-2">
              {['AM', 'RK', 'SP'].map((initials) => (
                <span
                  key={initials}
                  className="flex h-8 w-8 items-center justify-center rounded-full border-2 border-[var(--bg-card-subtle)] bg-[#10372A] font-mono text-[10px] font-medium text-[#8FD3AE]"
                >
                  {initials}
                </span>
              ))}
            </div>
            <p className="mt-3 text-[14px] font-medium text-[var(--ink-primary)]">
              Need custom GDS or capital rules?
            </p>
            <p className="mt-1 text-[13px] leading-[1.5] text-[var(--ink-secondary)]">
              Test live constraints directly inside the workspace or sign in to save scenarios.
            </p>
            <a
              href={primaryHref}
              onClick={(e) => {
                e.preventDefault();
                navigateTo(primaryHref);
              }}
              className="mt-4 inline-flex h-[38px] items-center gap-1.5 rounded-[10px] bg-[#10372A] px-4 text-[13px] font-medium text-white dark:bg-[#8FD3AE] dark:text-[#0A281E]"
            >
              <span>Launch Workspace</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </a>
          </div>
        </div>

        {/* Right Stack of Independent Bordered Cards */}
        <div className="space-y-3">
          {FAQ_ITEMS.map((item, idx) => {
            const isOpen = openIdx === idx;
            return (
              <div
                key={item.q}
                className="rounded-[16px] border border-[var(--border-light)] bg-[var(--bg-card-surface)] transition-colors"
              >
                <button
                  type="button"
                  aria-expanded={isOpen}
                  onClick={() => setOpenIdx(isOpen ? null : idx)}
                  className="flex w-full items-center justify-between gap-4 px-6 py-5 text-left"
                >
                  <span className="text-[15.5px] font-medium leading-[1.35] tracking-[-0.01em] text-[var(--ink-primary)]">
                    {item.q}
                  </span>
                  <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full border border-[var(--border-light)] text-[var(--ink-primary)]">
                    {isOpen ? (
                      <Minus className="h-3.5 w-3.5" />
                    ) : (
                      <Plus className="h-3.5 w-3.5" />
                    )}
                  </span>
                </button>
                {isOpen && (
                  <div className="border-t border-[var(--border-light)] px-6 pt-4 pb-5 text-[14px] leading-[1.6] text-[var(--ink-secondary)]">
                    {item.a}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}

/* -------------------------------------------------------------------------- */
/* 14. Dark Forest Closing CTA Card (#F5F4F0 Outer Frame -> #09271A Card)     */
/* -------------------------------------------------------------------------- */

const CTA_FLOW_TEXT =
  'GOI-HTL-05 · $263 (-6.1% OTA)   ·   DXB-HTL-01 · 294 RMS LOCKED   ·   LON-FLT-07 · -15% GDS SPREAD   ·   MLE-HTL-03 · L2B NOISE BLOCKED   ·   PERSONA PRIOR · FESTIVE +0.14   ·   ';

export function ClosingCtaSection({
  currentUser,
  primaryHref,
  primaryLabel,
}: {
  currentUser: AuthUser | null;
  primaryHref: string;
  primaryLabel: string;
}) {
  const ctaId = useId();

  return (
    <section className="bg-[var(--bg-alabaster)] px-6 pt-[72px] pb-[48px] sm:px-10">
      <div className="relative mx-auto max-w-[1240px] overflow-hidden rounded-[24px] bg-[#0A281E] px-6 py-[72px] text-center text-white sm:rounded-[32px] sm:px-10 sm:py-[88px]">
        <div className="relative z-10 mx-auto max-w-[680px]">
          <WordRevealHeading
            text="Untangle seasonal supply before the next peak opens."
            as="h2"
            className="text-[clamp(2rem,4vw,3rem)] font-medium leading-[1.08] tracking-[-0.03em] text-white text-balance"
          />
          <p className="mx-auto mt-5 max-w-[490px] text-[15.5px] leading-[1.55] text-white/75">
            Run live MILP sizing, benchmark comp-set undercuts, and protect every dollar of committed
            hotel or charter inventory.
          </p>
        </div>

        {/* Metrivo CtaFlow — Downward Curved Bezier SVG Stream between subcopy & CTAs */}
        <div className="relative mx-auto my-5 w-full max-w-[960px] overflow-hidden select-none">
          <svg
            viewBox="0 0 1200 108"
            preserveAspectRatio="xMidYMid meet"
            className="block h-[76px] w-full sm:h-[96px]"
            aria-hidden="true"
          >
            <defs>
              <linearGradient id={`cta-fade-${ctaId}`} x1="0%" y1="0%" x2="100%" y2="0%">
                <stop offset="0%" stopColor="white" stopOpacity="0" />
                <stop offset="16%" stopColor="white" stopOpacity="1" />
                <stop offset="84%" stopColor="white" stopOpacity="1" />
                <stop offset="100%" stopColor="white" stopOpacity="0" />
              </linearGradient>
              <mask id={`cta-mask-${ctaId}`}>
                <rect x="0" y="0" width="1200" height="108" fill={`url(#cta-fade-${ctaId})`} />
              </mask>
              <path id={`cta-arc-${ctaId}`} d="M 0 22 Q 600 95 1200 22" />
            </defs>
            <g mask={`url(#cta-mask-${ctaId})`}>
              <use
                href={`#cta-arc-${ctaId}`}
                fill="none"
                stroke="#8FD3AE"
                strokeOpacity="0.4"
                strokeWidth="1.35"
              />
              <text
                dy="-9"
                fill="#F2F4EF"
                fillOpacity="0.9"
                fontSize="12"
                fontFamily="IBM Plex Mono, ui-monospace, monospace"
                letterSpacing="0.03em"
              >
                <textPath href={`#cta-arc-${ctaId}`} startOffset="-33.333%">
                  {`${CTA_FLOW_TEXT}${CTA_FLOW_TEXT}${CTA_FLOW_TEXT}`}
                  <animate
                    attributeName="startOffset"
                    from="-33.333%"
                    to="0%"
                    dur="22s"
                    repeatCount="indefinite"
                  />
                </textPath>
              </text>
            </g>
          </svg>
        </div>

        <div className="relative z-10 flex flex-wrap items-center justify-center gap-3">
          <a
            href={primaryHref}
            onClick={(e) => {
              e.preventDefault();
              navigateTo(primaryHref);
            }}
            className="inline-flex h-[48px] items-center justify-center rounded-[12px] bg-white px-6 text-[14.5px] font-medium text-[#10372A] transition-opacity hover:opacity-95"
          >
            {currentUser ? 'Open Workspace' : primaryLabel}
          </a>
          <a
            href={currentUser ? ROUTES.dashboard : ROUTES.login}
            onClick={(e) => {
              e.preventDefault();
              navigateTo(currentUser ? ROUTES.dashboard : ROUTES.login);
            }}
            className="inline-flex h-[48px] items-center justify-center rounded-[12px] border border-white/15 bg-[#17483A] px-6 text-[14.5px] font-medium text-white transition-colors hover:bg-[#1E5947]"
          >
            {currentUser ? 'Go to Dashboard' : 'Sign in'}
          </a>
        </div>
      </div>
    </section>
  );
}

/* -------------------------------------------------------------------------- */
/* 15. 5-Column Footer + Edge-to-Edge SVG TBO FORWARD Wordmark                */
/* -------------------------------------------------------------------------- */

export function FooterSection({ primaryHref }: { primaryHref: string }) {
  const [email, setEmail] = useState<string>('');
  const [subscribed, setSubscribed] = useState<boolean>(false);

  const handleNewsletter = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!email.trim()) return;
    setSubscribed(true);
    setEmail('');
  };

  return (
    <footer className="bg-[var(--bg-alabaster)] pt-8 pb-4 text-[var(--ink-primary)]">
      <div className="mx-auto max-w-[1240px] px-6 sm:px-10">
        <div className="grid grid-cols-1 gap-10 border-t border-[var(--border-light)] pt-12 sm:grid-cols-2 lg:grid-cols-[1.4fr_0.8fr_0.8fr_0.8fr_1.4fr]">
          {/* Brand Column */}
          <div>
            <div className="flex items-center gap-2.5">
              <span className="flex h-7 w-7 items-center justify-center rounded-full bg-[#8FD3AE] text-[#10372A]">
                <span className="font-mono text-[10px] font-bold">TF</span>
              </span>
              <span className="text-[15px] font-medium tracking-[-0.015em]">
                TBO Forward
              </span>
            </div>
            <p className="mt-3 max-w-[230px] text-[13px] leading-[1.55] text-[var(--ink-secondary)]">
              Stochastic allotment &amp; wholesale margin engine for B2B hospitality contracting.
            </p>
          </div>

          {/* Nav Columns */}
          <div className="space-y-2.5 text-[13px]">
            <p className="font-medium text-[var(--ink-primary)]">Platform</p>
            <ul className="space-y-2 text-[var(--ink-secondary)]">
              <li>
                <a href="#queue" className="hover:text-[var(--ink-primary)]">
                  Queue preview
                </a>
              </li>
              <li>
                <a href="#workflow" className="hover:text-[var(--ink-primary)]">
                  Workflow
                </a>
              </li>
              <li>
                <a href="#features" className="hover:text-[var(--ink-primary)]">
                  Capabilities
                </a>
              </li>
              <li>
                <a href="#pricing" className="hover:text-[var(--ink-primary)]">
                  Pricing
                </a>
              </li>
            </ul>
          </div>

          <div className="space-y-2.5 text-[13px]">
            <p className="font-medium text-[var(--ink-primary)]">Resources</p>
            <ul className="space-y-2 text-[var(--ink-secondary)]">
              <li>
                <a href="#customers" className="hover:text-[var(--ink-primary)]">
                  Case receipts
                </a>
              </li>
              <li>
                <a href="#faq" className="hover:text-[var(--ink-primary)]">
                  Architecture FAQ
                </a>
              </li>
              <li>
                <a
                  href={primaryHref}
                  onClick={(e) => {
                    e.preventDefault();
                    navigateTo(primaryHref);
                  }}
                  className="hover:text-[var(--ink-primary)]"
                >
                  MILP Simulator
                </a>
              </li>
            </ul>
          </div>

          <div className="space-y-2.5 text-[13px]">
            <p className="font-medium text-[var(--ink-primary)]">Workspace Access</p>
            <ul className="space-y-2 text-[var(--ink-secondary)]">
              <li>
                <a
                  href={ROUTES.login}
                  onClick={(e) => {
                    e.preventDefault();
                    navigateTo(ROUTES.login);
                  }}
                  className="hover:text-[var(--ink-primary)]"
                >
                  Sign in (/login)
                </a>
              </li>
              <li>
                <a
                  href={ROUTES.signup}
                  onClick={(e) => {
                    e.preventDefault();
                    navigateTo(ROUTES.signup);
                  }}
                  className="hover:text-[var(--ink-primary)]"
                >
                  Create account (/signup)
                </a>
              </li>
              <li>
                <a
                  href={ROUTES.dashboard}
                  onClick={(e) => {
                    e.preventDefault();
                    navigateTo(ROUTES.dashboard);
                  }}
                  className="hover:text-[var(--ink-primary)]"
                >
                  Console (/dashboard)
                </a>
              </li>
            </ul>
          </div>

          {/* Newsletter Pill Input */}
          <div>
            <p className="text-[13px] font-medium text-[var(--ink-primary)]">
              Supply briefs &amp; model updates
            </p>
            <form onSubmit={handleNewsletter} className="mt-3 flex items-center gap-2">
              <input
                type="email"
                required
                value={email}
                onChange={(e) => {
                  setEmail(e.target.value);
                  if (subscribed) setSubscribed(false);
                }}
                placeholder="desk@company.com"
                aria-label="Work email for supply updates"
                className="h-[40px] min-w-0 flex-1 rounded-full border border-[var(--border-light)] bg-[var(--bg-card-surface)] px-4 text-[13px] text-[var(--ink-primary)] placeholder:text-[var(--ink-muted)]"
              />
              <button
                type="submit"
                className="inline-flex h-[40px] shrink-0 items-center justify-center rounded-full bg-[#10372A] px-4 text-[12.5px] font-medium text-white transition-opacity hover:opacity-90 dark:bg-[#8FD3AE] dark:text-[#0A281E]"
              >
                {subscribed ? 'Joined ✓' : 'Subscribe'}
              </button>
            </form>
            {subscribed && (
              <p className="mt-2 font-mono text-[11px] text-[var(--accent-emerald)]">
                Registered locally for quantitative changelog notes.
              </p>
            )}
          </div>
        </div>

        {/* Status Bar with BinaryScrambleText */}
        <div className="mt-12 flex flex-wrap items-center justify-between gap-4 border-t border-[var(--border-light)] py-5 text-[12px]">
          <div className="flex items-center gap-2 text-[var(--ink-secondary)]">
            <span className="h-2 w-2 rounded-full bg-[var(--accent-emerald)]" />
            <BinaryScrambleText
              text="All solver & comp-set feeds operational · 99.94% uptime"
              className="text-[12px] text-[var(--ink-secondary)]"
            />
          </div>
          <span className="font-mono text-[11.5px] text-[var(--ink-muted)] tabular-nums">
            © 2026 TBO Forward · Allotments &amp; Pricing Desk
          </span>
        </div>
      </div>

      {/* Edge-to-Edge Full-Bleed Architectural SVG Wordmark */}
      <div className="mt-2 w-full overflow-hidden select-none">
        <svg
          viewBox="0 0 1200 165"
          preserveAspectRatio="xMidYMid meet"
          className="block w-full"
          aria-hidden="true"
        >
          <text
            x="50%"
            y="142"
            textAnchor="middle"
            fill="var(--watermark-fill)"
            fontFamily="Inter, -apple-system, BlinkMacSystemFont, sans-serif"
            fontWeight="600"
            fontSize="158"
            letterSpacing="-6"
          >
            TBO FORWARD
          </text>
        </svg>
      </div>
    </footer>
  );
}
