import type { FrequencyBand, RecencyBand, SegmentCell, SegmentationResult } from "@/types/segmentation";

export type SegmentMapStatus = "stable" | "opportunity" | "review" | "risk";
export type SegmentMapNodeKind = "segment";

type Objective = SegmentCell["objective"];

export interface SegmentMapCluster {
  key: string;
  label: string;
  subtitle: string;
  x: number;
  y: number;
  width: number;
  height: number;
  recency: RecencyBand;
  frequency: FrequencyBand;
}

export interface SegmentMapNode {
  id: string;
  kind: SegmentMapNodeKind;
  cluster: string;
  segmentKey: string;
  label: string;
  shortLabel: string;
  subtitle: string;
  recency: RecencyBand;
  frequency: FrequencyBand;
  status: SegmentMapStatus;
  sizeWeight: number;
  urgency: number;
  pulse: number;
  confidence: number;
  importance: number;
  density: number;
  narrative: string;
  meta: string;
  revenueShare: number;
  revenueOpportunity: number;
  customerCount: number;
  objective: Objective;
  action: string;
  channels: string[];
  kpi: string;
  migrationPath: string[];
}

export interface SegmentMapLink {
  sourceId: string;
  targetId: string;
  weight: number;
  kind: "migration" | "shared-driver";
}

export interface SegmentMapDataset {
  mode: "preview" | "live";
  nodes: SegmentMapNode[];
  links: SegmentMapLink[];
  clusters: SegmentMapCluster[];
  suggestedSegmentKey: string;
  spotlightSegmentKey: string;
}

const RECENCY_LAYOUT: RecencyBand[] = ["Recent", "Not Recent", "Dormant"];
const FREQUENCY_LAYOUT: FrequencyBand[] = ["Low Frequency", "Medium Frequency", "High Frequency"];

const FREQUENCY_X: Record<FrequencyBand, number> = {
  "Low Frequency": 0.24,
  "Medium Frequency": 0.5,
  "High Frequency": 0.76,
};

const RECENCY_Y: Record<RecencyBand, number> = {
  Recent: 0.24,
  "Not Recent": 0.5,
  Dormant: 0.76,
};

const PREVIEW_TOTAL_REVENUE = 1_240_000;

export const SEGMENT_MAP_STATUS_META: Record<
  SegmentMapStatus,
  {
    label: string;
    color: string;
    glow: string;
    badgeClass: string;
  }
> = {
  stable: {
    label: "Stable / low pressure",
    color: "#58e6ff",
    glow: "rgba(88, 230, 255, 0.34)",
    badgeClass: "border-cyan-400/30 bg-cyan-400/10 text-cyan-100",
  },
  opportunity: {
    label: "Action upside",
    color: "#44f4a4",
    glow: "rgba(68, 244, 164, 0.34)",
    badgeClass: "border-emerald-400/30 bg-emerald-400/10 text-emerald-100",
  },
  review: {
    label: "Review / nurture",
    color: "#ffd664",
    glow: "rgba(255, 214, 100, 0.38)",
    badgeClass: "border-amber-300/30 bg-amber-300/10 text-amber-100",
  },
  risk: {
    label: "Risk / save now",
    color: "#ff62dc",
    glow: "rgba(255, 98, 220, 0.42)",
    badgeClass: "border-fuchsia-400/30 bg-fuchsia-400/10 text-fuchsia-100",
  },
};

const RFM_PRESENTATION: Record<
  `${RecencyBand}|${FrequencyBand}`,
  {
    label: string;
    subtitle: string;
    narrative: string;
    defaultAction: string;
    defaultChannels: string[];
    defaultKpi: string;
  }
> = {
  "Recent|High Frequency": {
    label: "Champions",
    subtitle: "Protect & expand",
    narrative: "Highest-value recent buyers. Protect margin, expand share of wallet, and keep them in premium motion.",
    defaultAction: "Protect behavior with premium loyalty, early access, and margin-safe bundles.",
    defaultChannels: ["Lifecycle email", "Onsite personalization"],
    defaultKpi: "Repeat purchase rate within 14 days",
  },
  "Recent|Medium Frequency": {
    label: "Growth potential",
    subtitle: "Convert to repeat habit",
    narrative: "Recent buyers with clear room to become a dependable repeat cohort if cadence is strengthened now.",
    defaultAction: "Push cross-sell, replenishment, and bundle nudges that convert momentum into habit.",
    defaultChannels: ["Email", "Onsite recommendations"],
    defaultKpi: "Average order value uplift in 21 days",
  },
  "Recent|Low Frequency": {
    label: "New / unproven",
    subtitle: "Secure the second order",
    narrative: "Fresh customers with weak repeat history. The key job is turning first-purchase energy into a second order.",
    defaultAction: "Run fast second-order onboarding with a simple next-best offer and low-friction CTA.",
    defaultChannels: ["Email", "SMS"],
    defaultKpi: "Second-order conversion rate",
  },
  "Not Recent|High Frequency": {
    label: "High-value at risk",
    subtitle: "Save now",
    narrative: "Historically strong customers sliding on recency. This is where revenue decay starts to matter fast.",
    defaultAction: "Launch a save play with personalized outreach and high-relevance product picks.",
    defaultChannels: ["Email", "SMS"],
    defaultKpi: "VIP reactivation rate in 14 days",
  },
  "Not Recent|Medium Frequency": {
    label: "Loyal but cooling",
    subtitle: "Re-engage before slide",
    narrative: "Previously healthy repeaters showing a meaningful cooling signal. They still respond well if you act before dormancy.",
    defaultAction: "Use reminder plus value framing to restore cadence before the segment falls into win-back territory.",
    defaultChannels: ["Email", "Paid retargeting"],
    defaultKpi: "30-day repeat rate",
  },
  "Not Recent|Low Frequency": {
    label: "Nurture",
    subtitle: "Low-friction education",
    narrative: "Occasional buyers who need education, light reminders, and efficient nurturing rather than aggressive spend.",
    defaultAction: "Use curated offers and lightweight reminder journeys with tight paid-media discipline.",
    defaultChannels: ["Email", "Paid retargeting"],
    defaultKpi: "Reactivation rate",
  },
  "Dormant|High Frequency": {
    label: "Win-back",
    subtitle: "Recover high-value demand",
    narrative: "Formerly valuable customers now dormant. The win-back upside is real, but pressure is high and timing matters.",
    defaultAction: "Run the highest-priority win-back flow with staged incentives and account-specific creative.",
    defaultChannels: ["Email", "SMS", "Paid retargeting"],
    defaultKpi: "Recovered revenue in 14 days",
  },
  "Dormant|Medium Frequency": {
    label: "Dormant",
    subtitle: "Structured reactivation test",
    narrative: "Past repeat customers with fading intent. Worth structured reactivation testing, but with tighter efficiency guardrails.",
    defaultAction: "Run a win-back test plan with escalating urgency and controlled offer depth.",
    defaultChannels: ["Email", "Paid retargeting"],
    defaultKpi: "Reactivation conversion over 21 days",
  },
  "Dormant|Low Frequency": {
    label: "Low priority",
    subtitle: "Suppress spend",
    narrative: "Low-repeat dormant customers with limited return per touch. Keep them in low-cost automation and cap paid spend.",
    defaultAction: "Automate low-cost touches, suppress broad paid reactivation, and monitor only for cheap recovery.",
    defaultChannels: ["Email automation"],
    defaultKpi: "Cost per reactivated customer",
  },
};

const PREVIEW_SEGMENTS: Array<{
  key: `${RecencyBand}|${FrequencyBand}`;
  customerCount: number;
  revenueShare: number;
  opportunityScore: number;
  urgencyScore: number;
  objective: Objective;
}> = [
  { key: "Recent|High Frequency", customerCount: 148, revenueShare: 0.19, opportunityScore: 78, urgencyScore: 40, objective: "defend margin" },
  { key: "Recent|Medium Frequency", customerCount: 236, revenueShare: 0.17, opportunityScore: 74, urgencyScore: 46, objective: "upsell" },
  { key: "Recent|Low Frequency", customerCount: 312, revenueShare: 0.11, opportunityScore: 68, urgencyScore: 54, objective: "retain" },
  { key: "Not Recent|High Frequency", customerCount: 102, revenueShare: 0.16, opportunityScore: 85, urgencyScore: 83, objective: "retain" },
  { key: "Not Recent|Medium Frequency", customerCount: 188, revenueShare: 0.1, opportunityScore: 61, urgencyScore: 61, objective: "retain" },
  { key: "Not Recent|Low Frequency", customerCount: 264, revenueShare: 0.07, opportunityScore: 52, urgencyScore: 58, objective: "reactivate" },
  { key: "Dormant|High Frequency", customerCount: 64, revenueShare: 0.13, opportunityScore: 88, urgencyScore: 92, objective: "reactivate" },
  { key: "Dormant|Medium Frequency", customerCount: 121, revenueShare: 0.05, opportunityScore: 49, urgencyScore: 76, objective: "reactivate" },
  { key: "Dormant|Low Frequency", customerCount: 410, revenueShare: 0.02, opportunityScore: 18, urgencyScore: 31, objective: "deprioritize" },
];

function buildClusters(): SegmentMapCluster[] {
  return RECENCY_LAYOUT.flatMap((recency) =>
    FREQUENCY_LAYOUT.map((frequency) => {
      const key = `${recency}|${frequency}` as const;
      const presentation = RFM_PRESENTATION[key];

      return {
        key,
        label: presentation.label,
        subtitle: presentation.subtitle,
        x: FREQUENCY_X[frequency],
        y: RECENCY_Y[recency],
        width: 0.38,
        height: 0.34,
        recency,
        frequency,
      };
    }),
  );
}

function objectiveForRisk(key: string, objective: Objective, urgencyScore: number, rank: number, highestRiskKey: string, highestUpsideKey: string): SegmentMapStatus {
  if (key === highestRiskKey) return "risk";
  if (key === highestUpsideKey || rank <= 2) return "opportunity";
  if (objective === "deprioritize") return "stable";
  if (urgencyScore >= 72) return "risk";
  if (objective === "reactivate" || urgencyScore >= 54) return "review";
  if (objective === "defend margin") return "stable";
  return "opportunity";
}

function compactPercent(value: number) {
  return `${Math.round(value * 100)}%`;
}

function densityFromCustomers(customerCount: number) {
  if (customerCount <= 0) return 3;
  return Math.max(4, Math.min(16, Math.round(Math.sqrt(customerCount) / 1.4)));
}

function migrationPathFor(key: `${RecencyBand}|${FrequencyBand}`) {
  const presentation = RFM_PRESENTATION[key];
  const [recency, frequency] = key.split("|") as [RecencyBand, FrequencyBand];
  const paths: string[] = [];

  const frequencyIndex = FREQUENCY_LAYOUT.indexOf(frequency);
  if (frequencyIndex < FREQUENCY_LAYOUT.length - 1) {
    const nextKey = `${recency}|${FREQUENCY_LAYOUT[frequencyIndex + 1]}` as const;
    paths.push(`${presentation.label} → ${RFM_PRESENTATION[nextKey].label} if repeat cadence improves.`);
  }

  const recencyIndex = RECENCY_LAYOUT.indexOf(recency);
  if (recencyIndex < RECENCY_LAYOUT.length - 1) {
    const driftKey = `${RECENCY_LAYOUT[recencyIndex + 1]}|${frequency}` as const;
    paths.push(`${presentation.label} → ${RFM_PRESENTATION[driftKey].label} if recency continues to decay.`);
  }

  if (!paths.length) {
    paths.push(`${presentation.label} stays in low-cost monitoring unless new signals lift it into a stronger cell.`);
  }

  return paths;
}

function buildBaseLinks(segmentKeys: string[]): SegmentMapLink[] {
  const links: SegmentMapLink[] = [];

  RECENCY_LAYOUT.forEach((recency) => {
    FREQUENCY_LAYOUT.forEach((frequency, frequencyIndex) => {
      const key = `${recency}|${frequency}`;
      if (!segmentKeys.includes(key)) return;

      const nextFrequency = FREQUENCY_LAYOUT[frequencyIndex + 1];
      if (nextFrequency) {
        const targetId = `${recency}|${nextFrequency}`;
        if (segmentKeys.includes(targetId)) {
          links.push({
            sourceId: key,
            targetId,
            weight: 0.56,
            kind: "shared-driver",
          });
        }
      }

      const nextRecency = RECENCY_LAYOUT[RECENCY_LAYOUT.indexOf(recency) + 1];
      if (nextRecency) {
        const targetId = `${nextRecency}|${frequency}`;
        if (segmentKeys.includes(targetId)) {
          links.push({
            sourceId: key,
            targetId,
            weight: 0.72,
            kind: "migration",
          });
        }
      }
    });
  });

  return links;
}

function nodeForCell(params: {
  key: `${RecencyBand}|${FrequencyBand}`;
  customerCount: number;
  revenueShare: number;
  revenueOpportunity: number;
  opportunityScore: number;
  urgencyScore: number;
  objective: Objective;
  action?: string;
  channels?: string[];
  kpi?: string;
  rank: number;
  highestRiskKey: string;
  highestUpsideKey: string;
  confidenceScore: number;
  interpretation?: string;
}): SegmentMapNode {
  const presentation = RFM_PRESENTATION[params.key];
  const [recency, frequency] = params.key.split("|") as [RecencyBand, FrequencyBand];
  const status = objectiveForRisk(
    params.key,
    params.objective,
    params.urgencyScore,
    params.rank,
    params.highestRiskKey,
    params.highestUpsideKey,
  );
  const confidence = Math.max(0.42, Math.min(0.98, params.confidenceScore / 100));
  const importance = Math.max(0.32, Math.min(1, params.revenueShare * 2.8 + params.opportunityScore / 110));

  return {
    id: params.key,
    kind: "segment",
    cluster: params.key,
    segmentKey: params.key,
    label: presentation.label,
    shortLabel: presentation.label,
    subtitle: presentation.subtitle,
    recency,
    frequency,
    status,
    sizeWeight: 26 + params.revenueShare * 210 + params.opportunityScore * 0.25,
    urgency: Math.min(1.08, 0.16 + params.urgencyScore / 95),
    pulse: status === "risk" ? 0.88 : status === "opportunity" ? 0.66 : status === "review" ? 0.5 : 0.24,
    confidence,
    importance,
    density: densityFromCustomers(params.customerCount),
    narrative: params.interpretation ?? presentation.narrative,
    meta: `${compactPercent(params.revenueShare)} revenue share • ${params.customerCount.toLocaleString()} customers`,
    revenueShare: params.revenueShare,
    revenueOpportunity: params.revenueOpportunity,
    customerCount: params.customerCount,
    objective: params.objective,
    action: params.action ?? presentation.defaultAction,
    channels: params.channels?.length ? params.channels : presentation.defaultChannels,
    kpi: params.kpi ?? presentation.defaultKpi,
    migrationPath: migrationPathFor(params.key),
  };
}

function previewDataset(): SegmentMapDataset {
  const highestUpsideKey = "Dormant|High Frequency";
  const highestRiskKey = "Not Recent|High Frequency";

  const nodes = PREVIEW_SEGMENTS.map((segment, index) =>
    nodeForCell({
      ...segment,
      revenueOpportunity: PREVIEW_TOTAL_REVENUE * segment.revenueShare,
      rank: index + 1,
      highestRiskKey,
      highestUpsideKey,
      confidenceScore: 88,
    }),
  );

  return {
    mode: "preview",
    nodes,
    links: buildBaseLinks(nodes.map((node) => node.id)),
    clusters: buildClusters(),
    suggestedSegmentKey: highestRiskKey,
    spotlightSegmentKey: highestUpsideKey,
  };
}

function liveDataset(result: SegmentationResult): SegmentMapDataset {
  const rankByKey = new Map(result.priorities.map((priority) => [priority.key, priority.rank]));
  const highestUpsideKey = result.summary.highestUpsideKey;
  const highestRiskKey = result.summary.highestRiskKey;

  const nodes = result.cells.map((cell) =>
    nodeForCell({
      key: cell.key as `${RecencyBand}|${FrequencyBand}`,
      customerCount: cell.customerCount,
      revenueShare: cell.revenueShare,
      revenueOpportunity: cell.revenue,
      opportunityScore: cell.opportunityScore,
      urgencyScore: cell.urgencyScore,
      objective: cell.objective,
      action: cell.action,
      channels: cell.suggestedChannels,
      kpi: cell.suggestedKpi,
      rank: rankByKey.get(cell.key) ?? 9,
      highestRiskKey,
      highestUpsideKey,
      confidenceScore: result.quality.confidenceScore + Math.min(12, cell.customerCount / 80),
      interpretation: cell.interpretation,
    }),
  );

  return {
    mode: "live",
    nodes,
    links: buildBaseLinks(nodes.map((node) => node.id)),
    clusters: buildClusters(),
    suggestedSegmentKey: result.priorities[0]?.key ?? highestUpsideKey,
    spotlightSegmentKey: highestUpsideKey,
  };
}

export function createSegmentMapDataset(result: SegmentationResult | null): SegmentMapDataset {
  if (!result) return previewDataset();
  return liveDataset(result);
}
