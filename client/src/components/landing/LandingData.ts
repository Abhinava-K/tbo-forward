export interface DashboardKpi {
  label: string;
  value: string;
  delta: string;
}

export interface DashboardKanbanItem {
  code: string;
  title: string;
  meta: string;
  rate: string;
  column: 'queued' | 'review' | 'locked';
}

export interface DashboardCategoryTab {
  id: string;
  label: string;
  shortTag: string;
  statusNote: string;
  kpis: DashboardKpi[];
  items: DashboardKanbanItem[];
}

export const DASHBOARD_TABS: DashboardCategoryTab[] = [
  {
    id: 'all-blocks',
    label: 'All Blocks',
    shortTag: 'LIVE',
    statusNote: 'Solver re-balanced 18 corridors · Under retail across 100% of active POs',
    kpis: [
      { label: 'Net Margin Lift', value: '+24.8%', delta: '+4.1% vs baseline' },
      { label: 'Active Committed', value: '1,420', delta: 'rooms + seats' },
      { label: 'Avg Retail Undercut', value: '-8.4%', delta: 'strictly below OTA' },
      { label: 'Capital Locked', value: '$384K', delta: 'within ceiling' },
    ],
    items: [
      { code: 'GOI-HTL-05', title: 'Taj Exotica Goa Suite', meta: 'Peak Festive · 499 rms', rate: '$263 / -$17', column: 'queued' },
      { code: 'DXB-HTL-01', title: 'Atlantis Palm Deluxe', meta: 'Winter Sun · 294 rms', rate: '$432 / -6%', column: 'locked' },
      { code: 'MLE-HTL-03', title: 'Olhuveli Water Villa', meta: 'L2B 2720x spike audit', rate: '$580 -> $493', column: 'review' },
      { code: 'LON-FLT-07', title: 'DEL–LHR Business Block', meta: 'Charter · 87 seats', rate: '$1,357 / -15%', column: 'locked' },
      { code: 'SIN-HTL-04', title: 'Marina Bay Club Room', meta: 'F1 Weekend · 140 rms', rate: '$398 / -9%', column: 'queued' },
      { code: 'BKK-HTL-09', title: 'Capella Chao Phraya', meta: 'Margin cap verified', rate: '$342 / -11%', column: 'review' },
    ],
  },
  {
    id: 'peak-resorts',
    label: 'Peak Resorts',
    shortTag: 'GOA/MLE',
    statusNote: 'Diwali & New Year coastal blocks locked 6.8% below competing retail OTAs',
    kpis: [
      { label: 'Resort Gross Margin', value: '+27.4%', delta: 'Goa + Maldives' },
      { label: 'Rooms Committed', value: '812', delta: '94.2% forecast fill' },
      { label: 'Retail Undercut', value: '-7.2%', delta: 'agent wholesale' },
      { label: 'Refund Guard', value: 'T-14d', delta: 'zero sunk penalty' },
    ],
    items: [
      { code: 'GOI-RES-02', title: 'W Goa Ocean Escape', meta: 'Dec 22–29 · 160 rms', rate: '$274 / -7%', column: 'locked' },
      { code: 'MLE-VIL-08', title: 'Siyam World Lagoon', meta: 'Dec 18–Jan 04 · 92 rms', rate: '$545 / -9%', column: 'locked' },
      { code: 'GOI-RES-11', title: 'St. Regis South Goa', meta: 'Rate audit vs Agoda', rate: '$310 -> $289', column: 'review' },
      { code: 'HKT-RES-03', title: 'Trisara Phuket Suite', meta: 'Persona: Luxury Couples', rate: '$418 / -6%', column: 'queued' },
      { code: 'DPS-RES-06', title: 'Ayana Resort Bali', meta: ' Shoulder extension', rate: '$232 / -10%', column: 'queued' },
      { code: 'MLE-VIL-12', title: 'Anantara Dhigu', meta: 'PO ready to sign', rate: '$488 / -8%', column: 'locked' },
    ],
  },
  {
    id: 'festive-family',
    label: 'Festive Family',
    shortTag: 'SEASONAL',
    statusNote: 'Persona weights shifted +31% toward Multi-Generation Suite & connecting rooms',
    kpis: [
      { label: 'Family Mix Share', value: '62.5%', delta: 'updated by telemetry' },
      { label: 'Connecting Suites', value: '340', delta: 'blocked early' },
      { label: 'Sell-Through Speed', value: '18 days', delta: 'faster than LY' },
      { label: 'Avg Stay Length', value: '4.6 nt', delta: '+0.9 nt uplift' },
    ],
    items: [
      { code: 'DXB-FAM-01', title: 'Lapita Parks Resort', meta: 'Kids Free + 2BR Suite', rate: '$214 / -11%', column: 'locked' },
      { code: 'SIN-FAM-04', title: 'Shangri-La Rasa Sentosa', meta: 'Family Pavilion · 120 rms', rate: '$286 / -8%', column: 'queued' },
      { code: 'GOI-FAM-09', title: 'Grand Hyatt Bambolim', meta: 'Check twin-bed ratio', rate: '$194 / -7%', column: 'review' },
      { code: 'DXB-FAM-14', title: 'Rixos The Palm Suite', meta: 'All-Inclusive block', rate: '$465 / -9%', column: 'locked' },
      { code: 'JAI-FAM-03', title: 'Rambagh Heritage Wing', meta: 'Wedding buyout check', rate: '$356 / -6%', column: 'queued' },
      { code: 'BKK-FAM-05', title: 'Anantara Riverside', meta: '2-bedroom family block', rate: '$178 / -12%', column: 'locked' },
    ],
  },
  {
    id: 'flight-charters',
    label: 'Flight Charters',
    shortTag: 'AIR',
    statusNote: 'Long-haul seat allotments priced dynamically against GDS Y/J cabin fares',
    kpis: [
      { label: 'Seat Load Factor', value: '96.1%', delta: '+8.3% vs spot' },
      { label: 'Charter Blocks', value: '410', delta: 'business + flex' },
      { label: 'GDS Fare Savings', value: '-14.2%', delta: 'wholesale spread' },
      { label: 'Void Risk', value: '< 1.8%', delta: 'name-list flex' },
    ],
    items: [
      { code: 'LON-FLT-07', title: 'DEL–LHR Business Block', meta: '87 seats · Daily dep', rate: '$1,357 / -15%', column: 'locked' },
      { code: 'DXB-FLT-12', title: 'BOM–DXB Morning Wave', meta: '140 seats · Widebody', rate: '$294 / -12%', column: 'locked' },
      { code: 'SIN-FLT-03', title: 'BLR–SIN Red-Eye Flex', meta: '65 seats · Groupfare', rate: '$268 / -10%', column: 'queued' },
      { code: 'IST-FLT-09', title: 'DEL–IST Euro Gateway', meta: 'Review fuel surcharge', rate: '$640 -> $588', column: 'review' },
      { code: 'ZRH-FLT-02', title: 'BOM–ZRH Alpine Link', meta: '48 seats · Ski cohort', rate: '$892 / -13%', column: 'locked' },
      { code: 'BKK-FLT-18', title: 'MAA–BKK Weekend Pair', meta: '110 seats · Agent quota', rate: '$218 / -9%', column: 'queued' },
    ],
  },
  {
    id: 'corporate-expo',
    label: 'Corporate Expo',
    shortTag: 'MICE',
    statusNote: 'Convention week compression detected early across Singapore & Dubai hubs',
    kpis: [
      { label: 'Event Surge Capture', value: '+31.2%', delta: 'Fintech + Medical' },
      { label: 'MICE Room Nights', value: '625', delta: 'firm contracting' },
      { label: 'Attrition Shield', value: '100%', delta: 'release T-21d' },
      { label: 'Desk Turnaround', value: '0.8s', delta: 'MILP quote gen' },
    ],
    items: [
      { code: 'DXB-MICE-01', title: 'Conrad Trade Centre', meta: 'GITEX Week · 210 rms', rate: '$278 / -9%', column: 'locked' },
      { code: 'SIN-MICE-06', title: 'Pan Pacific Marina', meta: 'FinTech Fest · 180 rms', rate: '$334 / -8%', column: 'locked' },
      { code: 'FRA-MICE-04', title: 'Steigenberger Messe', meta: 'Trade fair audit', rate: '$295 -> $262', column: 'review' },
      { code: 'BOM-MICE-11', title: 'Trident BKC Convention', meta: '120 rms · 4-nt min', rate: '$212 / -10%', column: 'queued' },
      { code: 'LON-MICE-08', title: 'InterContinental O2', meta: 'WTM Delegate pool', rate: '$264 / -7%', column: 'queued' },
      { code: 'BLR-MICE-02', title: 'JW Marriott Aero Hub', meta: 'Summit buyout locked', rate: '$188 / -11%', column: 'locked' },
    ],
  },
  {
    id: 'rate-audits',
    label: 'Rate Audits',
    shortTag: 'GUARD',
    statusNote: 'Comp-set crawler caught 4 supplier wholesale hikes exceeding retail parity',
    kpis: [
      { label: 'Overpriced Blocked', value: '42', delta: 'saved capital' },
      { label: 'L2B Noise Filtered', value: '2,720x', delta: 'crawler spikes' },
      { label: 'Target Re-bid Match', value: '88.0%', delta: 'accepted by supplier' },
      { label: 'Parity Compliance', value: '100%', delta: 'zero retail breaches' },
    ],
    items: [
      { code: 'MLE-AUD-03', title: 'Olhuveli Water Villa', meta: 'Supplier $580 vs Mkt $640', rate: 'Re-bid $493', column: 'review' },
      { code: 'PAR-AUD-11', title: 'Pullman Eiffel View', meta: 'OTA promo dropped $42', rate: 'Hold / Renego', column: 'review' },
      { code: 'GOI-AUD-07', title: 'Alila Diwa Loft Suite', meta: 'Counter-offer accepted', rate: '$178 / -11%', column: 'locked' },
      { code: 'DPS-AUD-04', title: 'Uluwatu Cliff Villa', meta: 'Bot L2B filtered out', rate: '$312 -> $276', column: 'queued' },
      { code: 'SYD-AUD-15', title: 'Shangri-La Harbour', meta: 'FX spread drift caught', rate: 'Waitlist T-7d', column: 'review' },
      { code: 'DXB-AUD-02', title: 'Jumeirah Beach Deluxe', meta: 'Parity restored ✓', rate: '$348 / -8%', column: 'locked' },
    ],
  },
];

export const MANIFESTO_KPIS = [
  {
    metric: '+24.8%',
    label: 'Realized wholesale net margin vs static seasonal contracting',
    filledTicks: 20,
  },
  {
    metric: '12.4x',
    label: 'Look-to-book noise isolated before committing supplier capital',
    filledTicks: 17,
  },
  {
    metric: '-8.4%',
    label: 'Strict B2B travel agent price advantage under retail OTAs',
    filledTicks: 21,
  },
  {
    metric: '1.4sec',
    label: 'Stochastic MILP solver sizing & undercut pricing turnaround',
    filledTicks: 22,
  },
] as const;

export interface WorkflowStepItem {
  num: string;
  title: string;
  duration: string;
  shortDesc: string;
  toastTitle: string;
  toastDetail: string;
  telemetryRows: Array<{ label: string; value: string; tone: 'emerald' | 'neutral' }>;
}

export const WORKFLOW_STEPS: WorkflowStepItem[] = [
  {
    num: '01 / Ingest',
    title: 'Benchmark every corridor against live hotel & OTA retail',
    duration: '0.4 sec',
    shortDesc:
      'Comp-set crawlers stream Booking, Expedia, and direct GDS rates alongside historical Look-to-Book ratios so phantom searches never inflate room blocks.',
    toastTitle: 'Comp-Set Benchmark Updated',
    toastDetail: 'Goa 5-Star Retail Avg: $280 · Max Buy Floor: $194',
    telemetryRows: [
      { label: 'Competing Retail Average', value: '$280.00 / nt', tone: 'neutral' },
      { label: 'L2B Crawler Noise Scrubbed', value: '84.2% filtered', tone: 'emerald' },
      { label: 'True Booking Conversion Prob.', value: 'p = 0.784', tone: 'emerald' },
    ],
  },
  {
    num: '02 / Optimize',
    title: 'Solve risk-capped allotments & re-weight seasonal personas',
    duration: '0.8 sec',
    shortDesc:
      'Mixed-Integer Linear Programming sizes exact room & charter blocks within your working-capital ceiling while online Ridge telemetry updates customer mix by season.',
    toastTitle: 'MILP Block Allocation Locked',
    toastDetail: 'Sized 499 rooms · Undercut ceiling $263 (-6.1% vs Mkt)',
    telemetryRows: [
      { label: 'Solver Recommended Commitment', value: '499 Room Nights', tone: 'emerald' },
      { label: 'Agent Quote Undercut Floor', value: '$263.00 (-6.1%)', tone: 'emerald' },
      { label: 'Downside Void Capital At Risk', value: '$0 under T-14d cut', tone: 'neutral' },
    ],
  },
  {
    num: '03 / Dispatch',
    title: 'Execute supplier POs & absorb closed-loop settlement profits',
    duration: '1.4 sec',
    shortDesc:
      'Push signed allotment schedules to hoteliers, quote 14,000+ travel agents below retail, and feed actualized sell-through directly back into next quarter’s priors.',
    toastTitle: 'PO Dispatched & Telemetry Fed Back',
    toastDetail: 'Batch #GOI-Q4 settled · +24.8% realized TBO margin',
    telemetryRows: [
      { label: 'Dispatched Supplier POs', value: '18 Hotels Signed', tone: 'emerald' },
      { label: 'Agent Sell-Through Velocity', value: '96.4% @ T-10d', tone: 'emerald' },
      { label: 'Next-Season Prior Shift', value: '+0.14 Festive Family', tone: 'neutral' },
    ],
  },
];

export interface ReceiptCaseItem {
  id: string;
  regionTag: string;
  quote: string;
  author: string;
  role: string;
  beforeLabel: string;
  beforeValue: string;
  afterValue: string;
  totalImpact: string;
  topOffsetClass: string;
  corridorCode: string;
  metricsPreview: Array<{ k: string; v: string }>;
}

export const CUSTOMER_RECEIPTS: ReceiptCaseItem[] = [
  {
    id: 'goa-coastal',
    regionTag: 'India Coastal Contracting · Q4 Festive',
    quote:
      '“We stopped over-committing beachfront suites off inflated Look-to-Book clicks. Every Goa PO now clears 96% before release cutoffs.”',
    author: 'Raghavendra Kulkarni',
    role: 'VP Hotel Contracting, West & South Corridors',
    beforeLabel: 'Unsold Spoilage / Season',
    beforeValue: '19.4%',
    afterValue: '2.1%',
    totalImpact: '$142K saved',
    topOffsetClass: 'lg:top-[96px]',
    corridorCode: 'GOI /BOM /COK',
    metricsPreview: [
      { k: 'Blocks Optimized', v: '1,240 rms' },
      { k: 'Agent Undercut', v: '-7.8%' },
    ],
  },
  {
    id: 'dubai-luxury',
    regionTag: 'Middle East Luxury Wholesale · Winter Peak',
    quote:
      '“Our quoting desk used to spend three days reconciling supplier net sheets against OTA promos. Now every Dubai agent quote auto-undercuts retail.”',
    author: 'Amira Al-Mansoor',
    role: 'Head of Commercial Supply, GCC Desk',
    beforeLabel: 'Quote Turnaround',
    beforeValue: '42 hrs',
    afterValue: '1.4 sec',
    totalImpact: '+26.2% margin',
    topOffsetClass: 'lg:top-[116px]',
    corridorCode: 'DXB / AUH / DOH',
    metricsPreview: [
      { k: 'Parity Protection', v: '100% live' },
      { k: 'Active Agency Desk', v: '3,400+' },
    ],
  },
  {
    id: 'europe-charter',
    regionTag: 'Long-Haul Air & MICE · Multi-City',
    quote:
      '“Feeding realized settlement margin back into our seasonal persona model caught an early family-suite swing six weeks before competitors reacted.”',
    author: 'Siddharth Patwardhan',
    role: 'Director of Inventory Risk & Air Charters',
    beforeLabel: 'Manual Audit Hours / Wk',
    beforeValue: '34 hrs',
    afterValue: '3.2 hrs',
    totalImpact: '30.8 hrs saved',
    topOffsetClass: 'lg:top-[136px]',
    corridorCode: 'DEL / LHR / ZRH',
    metricsPreview: [
      { k: 'Charter Load Factor', v: '96.1%' },
      { k: 'Solver Guardrails', v: 'Strict MILP' },
    ],
  },
];

export interface PricingTier {
  id: string;
  name: string;
  tagline: string;
  monthlyPrice: number;
  yearlyPrice: number;
  unit: string;
  badge?: string;
  featured?: boolean;
  features: string[];
  cta: string;
}

export const PRICING_TIERS: PricingTier[] = [
  {
    id: 'desk',
    name: 'Supply Desk',
    tagline: 'For regional contracting analysts testing comp-set benchmarking.',
    monthlyPrice: 0,
    yearlyPrice: 0,
    unit: '/ forever',
    features: [
      'Up to 15 active hotel or route corridors',
      'Daily Booking & OTA retail comp-set snapshot',
      'Look-to-Book noise ratio inspector',
      'Manual PO simulation exports',
    ],
    cta: 'Start free',
  },
  {
    id: 'network',
    name: 'Wholesale Pro',
    tagline: 'Full stochastic MILP optimizer, undercut floor enforcement & closed-loop telemetry.',
    monthlyPrice: 149,
    yearlyPrice: 119,
    unit: '/ seat / mo',
    badge: 'Recommended',
    featured: true,
    features: [
      'Unlimited hotel blocks & air charter corridors',
      'Real-time retail undercut enforcement (-6% to -15%)',
      'Closed-loop online seasonal persona learning',
      'One-click CSV supplier PO & rate audit dispatch',
      'Role-based workspace governance & capital ceiling',
    ],
    cta: 'Deploy optimization desk',
  },
  {
    id: 'enterprise',
    name: 'Global Allotment',
    tagline: 'Custom GDS webhooks, multi-currency FX hedging, and dedicated solver SLA.',
    monthlyPrice: 449,
    yearlyPrice: 359,
    unit: '/ org / mo',
    features: [
      'Everything in Wholesale Pro',
      'Dedicated low-latency FastAPI / MILP solver nodes',
      'Direct Sabre, Amadeus & Bedbank webhook sync',
      'Custom contractual T-14d release & FX rules',
      'SOC-ready audit ledger & dedicated quantitative engineer',
    ],
    cta: 'Configure global instance',
  },
];

export interface FieldNoteItem {
  id: string;
  category: string;
  readTime: string;
  title: string;
  excerpt: string;
  visualType: 'curve' | 'matrix' | 'persona';
  takeaways: string[];
}

export const FIELD_NOTES: FieldNoteItem[] = [
  {
    id: 'milp-l2b',
    category: 'Quantitative Pricing',
    readTime: '4 min read',
    title: 'Separating genuine intent from bot Look-to-Book inflation in peak corridors',
    excerpt:
      'Why raw search volume over-sizes coastal blocks by 2.3x, and how Bayes-filtered conversion bounds protect working capital.',
    visualType: 'curve',
    takeaways: [
      'Meta-search price caches generate up to 2,700x non-converting pings during flash events.',
      'Truncating demand priors at p90 confirmed look-to-book eliminates 81% of end-of-season write-downs.',
      'Pair strict supplier buy floors directly to competing retail OTA snapshots before signing POs.',
    ],
  },
  {
    id: 'undercut-mechanics',
    category: 'Wholesale Architecture',
    readTime: '6 min read',
    title: 'How strictly bounded agent undercutting accelerates block velocity by 18 days',
    excerpt:
      'Setting agent B2B quotes blindly with flat percentage markups stalls sell-through whenever retail OTAs run flash discounts.',
    visualType: 'matrix',
    takeaways: [
      'Dynamic retail tracking caps agent quotes at -6% to -15% below lowest live OTA rate.',
      'MILP solver rejects supplier contracts whose net margin drops below risk-adjusted threshold.',
      'Automatic Rate Audit queue escalates broken parity directly to contracting leads.',
    ],
  },
  {
    id: 'seasonal-personas',
    category: 'Closed-Loop ML',
    readTime: '5 min read',
    title: 'Updating seasonal persona weights from realized TBO profit settlement feeds',
    excerpt:
      'Static buyer personas lag reality by months. Lightweight Ridge regression shifts suite vs shuttle mix within 48 hours of settlement.',
    visualType: 'persona',
    takeaways: [
      'Track Festive Family, Business Transient, and Luxury Couples weights dynamically per quarter.',
      'Closed-loop settlement telemetry updates solver coefficients without full batch retraining.',
      'Auditable weight deltas explain every room allocation change to finance reviewers.',
    ],
  },
];

export interface FaqItem {
  q: string;
  a: string;
}

export const FAQ_ITEMS: FaqItem[] = [
  {
    q: 'How does TBO Forward prevent committing too much capital to slow properties?',
    a: 'Every candidate room block or charter allocation runs through our stochastic Mixed-Integer Linear Program (MILP) constrained by a global working-capital cap. Properties whose supplier rate fails to clear a strict retail undercut margin or whose Look-to-Book signal is inflated automatically route to the Rate Audit queue instead of locking capital.',
  },
  {
    q: 'What does “strictly below competing retail” mean in practice?',
    a: 'TBO Forward continuously benchmarks each hotel property and flight corridor against live public OTA and retail averages. Agent wholesale quotes are programmatically capped below the retail price band (typically -6% to -15%), guaranteeing travel advisors have an unbeatable margin spread.',
  },
  {
    q: 'How does closed-loop seasonal persona learning actually update?',
    a: 'Whenever a batch of committed allotments finishes booking, actualized realized profit per buyer persona (e.g., Festive Family, Luxury Couples, Corporate Transient) is logged back into the solver feedback endpoint, adjusting ridge-regularized persona weights for the upcoming season.',
  },
  {
    q: 'Can our contracting analysts review and override solver blocks before PO dispatch?',
    a: 'Yes. Inside the Workspace Queue, allocations are separated into Ready to Commit, Needs Audit, and Locked PO columns. Contracting leads can inspect every constraint, simulate custom periods or capital budgets, and approve or hold POs with full audit attribution.',
  },
  {
    q: 'Does TBO Forward integrate with existing GDS, hotel XML, and ERP workflows?',
    a: 'Yes. Supply streams ingest clean REST/JSON payloads from hotelier net sheets, GDS queues, and channel managers, while finalized allocation schedules export directly to ERP/accounting ledgers or signed webhook listeners.',
  },
];
