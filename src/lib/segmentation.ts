import type {
  ActionPlan,
  ActionPlay,
  CustomerAggregate,
  DataQuality,
  FrequencyBand,
  MonetaryBand,
  NormalizedRecord,
  Objective,
  PriorityItem,
  RecencyBand,
  SegmentCell,
  SegmentationResult,
} from "@/types/segmentation";

const RECENCY_ORDER: RecencyBand[] = ["Recent", "Not Recent", "Dormant"];
const FREQUENCY_ORDER: FrequencyBand[] = ["High Frequency", "Medium Frequency", "Low Frequency"];

const SEGMENT_BLUEPRINT: Record<
  `${RecencyBand}|${FrequencyBand}`,
  {
    label: string;
    interpretation: string;
    objective: Objective;
    action: string;
    messagingAngle: string;
    sampleTactic: string;
    suggestedChannels: string[];
    suggestedKpi: string;
    timeHorizon: string;
    offerIntensity: string;
  }
> = {
  "Recent|High Frequency": {
    label: "Champions",
    interpretation: "Highly active and recently engaged. They’re your most dependable growth lever.",
    objective: "defend margin",
    action: "Protect behavior with premium loyalty perks, not broad discounts.",
    messagingAngle: "Insider-first positioning with early access and premium bundles.",
    sampleTactic: "Launch a VIP tier with exclusive bundles and referral multipliers.",
    suggestedChannels: ["Lifecycle email", "Onsite personalization"],
    suggestedKpi: "Repeat purchase rate within 14 days",
    timeHorizon: "7-14 days",
    offerIntensity: "Low discount, high exclusivity",
  },
  "Recent|Medium Frequency": {
    label: "Loyal Core",
    interpretation: "Consistent repeat buyers with room to increase basket size.",
    objective: "upsell",
    action: "Push category expansion and cross-sell campaigns anchored to recent purchases.",
    messagingAngle: "You’re already getting value — here’s the smart next add-on.",
    sampleTactic: "3-step cross-sell sequence triggered by last category purchased.",
    suggestedChannels: ["Email", "Onsite recommendations"],
    suggestedKpi: "Average order value uplift in 21 days",
    timeHorizon: "2-3 weeks",
    offerIntensity: "Medium",
  },
  "Recent|Low Frequency": {
    label: "New Momentum",
    interpretation: "Recently active but early in repeat cadence.",
    objective: "retain",
    action: "Accelerate second-order conversion with simple starter offers.",
    messagingAngle: "Help them get their next quick win fast.",
    sampleTactic: "Post-purchase onboarding flow with a time-boxed second-order benefit.",
    suggestedChannels: ["Email", "SMS"],
    suggestedKpi: "Second-order conversion rate",
    timeHorizon: "7-10 days",
    offerIntensity: "Medium",
  },
  "Not Recent|High Frequency": {
    label: "At-Risk VIPs",
    interpretation: "Historically valuable customers showing recency deterioration.",
    objective: "retain",
    action: "Run immediate save plays with personalized outreach and high-relevance bundles.",
    messagingAngle: "We noticed you haven’t been back — here’s what’s new for you.",
    sampleTactic: "Priority save campaign with dynamic product picks by order history.",
    suggestedChannels: ["Email", "SMS"],
    suggestedKpi: "VIP reactivation rate in 14 days",
    timeHorizon: "7-14 days",
    offerIntensity: "Medium-high",
  },
  "Not Recent|Medium Frequency": {
    label: "Warming Up",
    interpretation: "Moderate repeat behavior with soft recency drift.",
    objective: "retain",
    action: "Use reminder + value framing to prevent slide into dormancy.",
    messagingAngle: "A practical reason to return now, not later.",
    sampleTactic: "Lifecycle reminder with social proof and low-friction CTA.",
    suggestedChannels: ["Email", "Paid retargeting"],
    suggestedKpi: "30-day repeat rate",
    timeHorizon: "2-4 weeks",
    offerIntensity: "Medium",
  },
  "Not Recent|Low Frequency": {
    label: "Drifting Occasionals",
    interpretation: "Occasional purchasers at risk of quietly churning.",
    objective: "reactivate",
    action: "Run low-cost reactivation with tightly curated offers.",
    messagingAngle: "Small reason to come back, zero commitment.",
    sampleTactic: "Curated category picks + limited-time reminder sequence.",
    suggestedChannels: ["Email", "Paid retargeting"],
    suggestedKpi: "Reactivation rate",
    timeHorizon: "2-3 weeks",
    offerIntensity: "Medium",
  },
  "Dormant|High Frequency": {
    label: "Sleeping Giants",
    interpretation: "Previously frequent, now dormant — high downside and high upside.",
    objective: "reactivate",
    action: "Deploy highest-priority win-back with personalized incentives and account-specific creative.",
    messagingAngle: "We rebuilt this around what you used most.",
    sampleTactic: "Three-touch win-back with staged incentives over 14 days.",
    suggestedChannels: ["Email", "SMS", "Paid retargeting"],
    suggestedKpi: "Recovered revenue in 14 days",
    timeHorizon: "10-21 days",
    offerIntensity: "Medium-high",
  },
  "Dormant|Medium Frequency": {
    label: "Cold Repeaters",
    interpretation: "Past repeat customers with fading intent.",
    objective: "reactivate",
    action: "Run structured win-back and test offer depth by cohort.",
    messagingAngle: "Worth another look — here’s a relevant reason to return.",
    sampleTactic: "Three-touch reactivation flow with escalating urgency.",
    suggestedChannels: ["Email", "Paid retargeting"],
    suggestedKpi: "Reactivation conversion over 21 days",
    timeHorizon: "2-4 weeks",
    offerIntensity: "Medium",
  },
  "Dormant|Low Frequency": {
    label: "Long-tail Dormant",
    interpretation: "Low-repeat, long-inactive customers with limited ROI per touch.",
    objective: "deprioritize",
    action: "Automate low-cost touches and reserve budget for higher-yield segments.",
    messagingAngle: "Always-on, low-pressure reminder.",
    sampleTactic: "Quarterly automated digest without paid media spend.",
    suggestedChannels: ["Email automation"],
    suggestedKpi: "Cost per reactivated customer",
    timeHorizon: "Monthly monitoring",
    offerIntensity: "Low",
  },
};

const quantile = (values: number[], q: number): number => {
  if (!values.length) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const pos = (sorted.length - 1) * q;
  const base = Math.floor(pos);
  const rest = pos - base;

  if (sorted[base + 1] !== undefined) {
    return sorted[base] + rest * (sorted[base + 1] - sorted[base]);
  }
  return sorted[base];
};

const safeDiv = (a: number, b: number) => (b === 0 ? 0 : a / b);
const clamp = (v: number, min = 0, max = 100) => Math.min(max, Math.max(min, v));
const fmtPercent = (value: number) => `${(value * 100).toFixed(1)}%`;

const objectiveMetricLabel = (objective: Objective) => {
  switch (objective) {
    case "retain":
      return "Repeat rate";
    case "reactivate":
      return "Reactivation rate";
    case "upsell":
      return "Incremental AOV";
    case "defend margin":
      return "Margin-safe repeat rate";
    default:
      return "Cost per recovered customer";
  }
};

const urgencyFromScore = (urgencyScore: number): ActionPlay["urgency"] => {
  if (urgencyScore >= 72) return "High";
  if (urgencyScore >= 48) return "Medium";
  return "Low";
};

const difficultyFromEase = (easeScore: number): ActionPlay["difficulty"] => {
  if (easeScore >= 70) return "Low";
  if (easeScore >= 52) return "Medium";
  return "High";
};

function toAggregate(records: NormalizedRecord[]): { customers: CustomerAggregate[]; referenceDate: Date } {
  const maxDate =
    records
      .map((record) => record.orderDate)
      .filter((d): d is Date => Boolean(d))
      .sort((a, b) => b.getTime() - a.getTime())[0] ?? new Date();

  const grouped = new Map<string, CustomerAggregate>();

  records.forEach((record) => {
    const existing = grouped.get(record.customerId);
    const currentDate = record.orderDate;

    if (!existing) {
      grouped.set(record.customerId, {
        customerId: record.customerId,
        orderCount: record.orderCountContribution,
        totalRevenue: record.revenue,
        lastOrderDate: currentDate,
        daysSinceLastOrder: 0,
      });
      return;
    }

    existing.orderCount += record.orderCountContribution;
    existing.totalRevenue += record.revenue;
    if (currentDate && (!existing.lastOrderDate || currentDate > existing.lastOrderDate)) {
      existing.lastOrderDate = currentDate;
    }
  });

  const customers = Array.from(grouped.values()).map((customer) => {
    const last = customer.lastOrderDate ?? maxDate;
    const daysSince = Math.max(0, Math.round((maxDate.getTime() - last.getTime()) / (24 * 60 * 60 * 1000)));
    return { ...customer, daysSinceLastOrder: daysSince };
  });

  return { customers, referenceDate: maxDate };
}

function recencyBand(daysSince: number, q33: number, q66: number): RecencyBand {
  if (daysSince <= q33) return "Recent";
  if (daysSince <= q66) return "Not Recent";
  return "Dormant";
}

function frequencyBand(count: number, q33: number, q66: number): FrequencyBand {
  if (count >= q66) return "High Frequency";
  if (count >= q33) return "Medium Frequency";
  return "Low Frequency";
}

function monetaryBand(value: number, q33: number, q66: number): MonetaryBand {
  if (value >= q66) return "High";
  if (value >= q33) return "Medium";
  return "Low";
}

function buildPriorityReason(cell: SegmentCell): string {
  const impact = cell.businessImpactScore >= 68 ? "strong upside" : "moderate upside";
  const urgency =
    cell.urgencyScore >= 70 ? "high urgency" : cell.urgencyScore >= 50 ? "medium urgency" : "lower urgency";
  const ease = cell.easeScore >= 68 ? "easy to activate" : cell.easeScore >= 50 ? "moderate effort" : "heavier lift";

  return `${impact}, ${urgency}, and ${ease}.`;
}

function buildConfidenceNote(cell: SegmentCell, quality: DataQuality): string {
  const base = quality.confidenceScore;
  const cohortWeight = cell.customerCount >= 20 ? 6 : cell.customerCount >= 8 ? 3 : -4;
  const score = clamp(base + cohortWeight, 30, 99);

  if (score >= 85) return "High confidence: data quality and cohort size are strong.";
  if (score >= 70) return "Moderate confidence: direction is reliable, validate with a holdout.";
  return "Lower confidence: treat as a test-first recommendation.";
}

function buildCampaignPlays(
  priorities: PriorityItem[],
  byKey: Map<string, SegmentCell>,
  quality: DataQuality,
): ActionPlay[] {
  return priorities.slice(0, 3).map((priority) => {
    const segment = byKey.get(priority.key);
    if (!segment) {
      return {
        rank: priority.rank,
        key: priority.key,
        targetSegment: priority.label,
        objective: priority.objective,
        whyNow: "Top-ranked segment based on combined upside and urgency.",
        channels: ["Email"],
        offerIntensity: "Medium",
        sampleTactic: "Run a focused lifecycle campaign.",
        suggestedKpi: objectiveMetricLabel(priority.objective),
        timeHorizon: "2 weeks",
        difficulty: "Medium",
        urgency: "Medium",
        businessRationale: priority.reason,
      };
    }

    const urgency = urgencyFromScore(segment.urgencyScore);
    const difficulty = difficultyFromEase(segment.easeScore);

    return {
      rank: priority.rank,
      key: segment.key,
      targetSegment: segment.label,
      objective: segment.objective,
      whyNow: `${segment.customerCount.toLocaleString()} customers and ${fmtPercent(segment.revenueShare)} revenue share are in play with ${urgency.toLowerCase()} urgency.`,
      channels: segment.suggestedChannels,
      offerIntensity: segment.offerIntensity,
      sampleTactic: segment.sampleTactic,
      suggestedKpi: segment.suggestedKpi,
      timeHorizon: segment.timeHorizon,
      difficulty,
      urgency,
      businessRationale: `${buildPriorityReason(segment)} ${buildConfidenceNote(segment, quality)}`,
    };
  });
}

function buildActionPlan(campaignPlays: ActionPlay[]): ActionPlan {
  const thisWeek = campaignPlays.map(
    (play) =>
      `#${play.rank} ${play.targetSegment}: launch via ${play.channels.join(" + ")} | KPI: ${play.suggestedKpi} | horizon: ${play.timeHorizon}.`,
  );

  const thisMonth = [
    "Run weekly performance readouts by segment: response rate, recovered revenue, and margin impact.",
    "Promote winning top-three playbooks into always-on automations and pause low-yield variants.",
    "Tighten audience exclusions to reduce overlap between retain and reactivate campaigns.",
    "Use holdout cohorts every week to validate incremental lift before scaling spend.",
  ];

  const channels = Array.from(new Set(campaignPlays.flatMap((play) => play.channels)));

  const offerIntensity = campaignPlays.map(
    (play) => `${play.targetSegment}: ${play.offerIntensity.toLowerCase()} (${play.objective}).`,
  );

  const experiments = [
    "Subject line test: urgency-led vs. benefit-led for reactivation cohorts.",
    "Offer depth test: incentive tier A/B on top-priority segment with 14-day readout.",
    "Channel sequencing test: email-first vs. SMS-first for high-value dormant cohorts.",
  ];

  return {
    thisWeek,
    thisMonth,
    channels,
    offerIntensity,
    experiments,
  };
}

export function analyzeSegmentation(
  records: NormalizedRecord[],
  quality: DataQuality,
  businessContext: string,
): SegmentationResult {
  const { customers } = toAggregate(records);

  const recencyValues = customers.map((c) => c.daysSinceLastOrder);
  const frequencyValues = customers.map((c) => c.orderCount);
  const revenueValues = customers.map((c) => c.totalRevenue);

  const recencyQ33 = quantile(recencyValues, 0.33);
  const recencyQ66 = quantile(recencyValues, 0.66);
  const frequencyQ33 = quantile(frequencyValues, 0.33);
  const frequencyQ66 = quantile(frequencyValues, 0.66);
  const revenueQ33 = quantile(revenueValues, 0.33);
  const revenueQ66 = quantile(revenueValues, 0.66);

  const buckets = new Map<string, CustomerAggregate[]>();

  customers.forEach((customer) => {
    const r = recencyBand(customer.daysSinceLastOrder, recencyQ33, recencyQ66);
    const f = frequencyBand(customer.orderCount, frequencyQ33, frequencyQ66);
    const key = `${r}|${f}`;
    buckets.set(key, [...(buckets.get(key) ?? []), customer]);
  });

  const totalRevenue = customers.reduce((sum, c) => sum + c.totalRevenue, 0);
  const totalOrders = customers.reduce((sum, c) => sum + c.orderCount, 0);

  const cells: SegmentCell[] = [];

  RECENCY_ORDER.forEach((r) => {
    FREQUENCY_ORDER.forEach((f) => {
      const key = `${r}|${f}` as const;
      const members = buckets.get(key) ?? [];
      const revenue = members.reduce((sum, customer) => sum + customer.totalRevenue, 0);
      const customerCount = members.length;
      const avgRevenuePerCustomer = safeDiv(revenue, customerCount);
      const avgOrdersPerCustomer = safeDiv(
        members.reduce((sum, customer) => sum + customer.orderCount, 0),
        customerCount,
      );

      const moneyBand = monetaryBand(avgRevenuePerCustomer, revenueQ33, revenueQ66);
      const revenueShare = safeDiv(revenue, totalRevenue);

      const impact = clamp(revenueShare * 148 + (moneyBand === "High" ? 22 : moneyBand === "Medium" ? 12 : 5));
      const urgency = clamp(
        (r === "Dormant" ? 82 : r === "Not Recent" ? 60 : 34) +
          (f === "High Frequency" ? 12 : f === "Medium Frequency" ? 6 : 0),
      );
      const ease = clamp(
        (r === "Recent" ? 78 : r === "Not Recent" ? 62 : 42) +
          (f === "High Frequency" ? 8 : f === "Medium Frequency" ? 5 : 0),
      );
      const upside = clamp(
        (f === "High Frequency" ? 35 : f === "Medium Frequency" ? 25 : 16) +
          (moneyBand === "High" ? 31 : moneyBand === "Medium" ? 18 : 8) +
          (r === "Recent" ? 22 : r === "Not Recent" ? 18 : 14),
      );
      const responseLikelihood = clamp(
        (r === "Recent" ? 74 : r === "Not Recent" ? 58 : 42) + (f === "High Frequency" ? 12 : 5),
      );
      const practicality = clamp(36 + Math.min(35, customerCount * 1.1));

      const priorityScore =
        impact * 0.33 + urgency * 0.2 + upside * 0.17 + responseLikelihood * 0.14 + ease * 0.1 + practicality * 0.06;

      const blueprint = SEGMENT_BLUEPRINT[key];

      const cell: SegmentCell = {
        key,
        recency: r,
        frequency: f,
        label: blueprint.label,
        interpretation: blueprint.interpretation,
        customerCount,
        revenue,
        revenueShare,
        avgRevenuePerCustomer,
        avgOrdersPerCustomer,
        monetaryBand: moneyBand,
        objective: blueprint.objective,
        action: blueprint.action,
        messagingAngle: blueprint.messagingAngle,
        sampleTactic: blueprint.sampleTactic,
        suggestedChannels: blueprint.suggestedChannels,
        suggestedKpi: blueprint.suggestedKpi,
        offerIntensity: blueprint.offerIntensity,
        timeHorizon: blueprint.timeHorizon,
        opportunityScore: clamp(upside),
        urgencyScore: clamp(urgency),
        easeScore: clamp(ease),
        businessImpactScore: clamp(impact),
        responseLikelihoodScore: clamp(responseLikelihood),
        practicalityScore: clamp(practicality),
        priorityScore,
        priorityRationale: "",
      };

      cell.priorityRationale = buildPriorityReason(cell);
      cells.push(cell);
    });
  });

  const rankedCells = [...cells].sort((a, b) => b.priorityScore - a.priorityScore);

  const priorities: PriorityItem[] = rankedCells.map((cell, index) => {
    const nextCell = rankedCells[index + 1];
    return {
      rank: index + 1,
      key: cell.key,
      label: cell.label,
      objective: cell.objective,
      priorityScore: Number(cell.priorityScore.toFixed(1)),
      reason: buildPriorityReason(cell),
      beatsNextBy: Number((cell.priorityScore - (nextCell?.priorityScore ?? cell.priorityScore)).toFixed(1)),
      confidenceNote: buildConfidenceNote(cell, quality),
      drivers: {
        revenueUpside: Number(cell.opportunityScore.toFixed(0)),
        urgency: Number(cell.urgencyScore.toFixed(0)),
        ease: Number(cell.easeScore.toFixed(0)),
        likelyResponse: Number(cell.responseLikelihoodScore.toFixed(0)),
        strategicImportance: Number(cell.businessImpactScore.toFixed(0)),
      },
    };
  });

  const riskSorted = [...cells].sort(
    (a, b) =>
      b.urgencyScore + b.revenueShare * 100 + (b.recency === "Dormant" ? 8 : 0) -
      (a.urgencyScore + a.revenueShare * 100 + (a.recency === "Dormant" ? 8 : 0)),
  );

  const upsideSorted = [...cells].sort(
    (a, b) => b.opportunityScore + b.businessImpactScore - (a.opportunityScore + a.businessImpactScore),
  );

  const fastestWin = [...cells].sort(
    (a, b) =>
      b.easeScore + b.responseLikelihoodScore + b.businessImpactScore * 0.35 -
      (a.easeScore + a.responseLikelihoodScore + a.businessImpactScore * 0.35),
  )[0];

  const highestRisk = riskSorted[0] ?? cells[0];
  const highestUpside = upsideSorted[0] ?? cells[0];

  const byKey = new Map(cells.map((cell) => [cell.key, cell]));
  const campaignPlays = buildCampaignPlays(priorities, byKey, quality);

  const modelChoice = quality.mapping.revenue
    ? "Applied practical RFM: Recency × Frequency grid with Monetary as an intensity overlay."
    : "Applied RF model (RFM variation) because monetary data was unavailable; monetary influence was reduced.";

  quality.assumptions = [modelChoice, ...quality.assumptions];

  const topMoveStrings = campaignPlays.map(
    (play) => `${play.targetSegment}: ${play.objective} via ${play.channels.join(" + ")} (${play.timeHorizon})`,
  );

  const narrative = `Where to focus now: prioritize ${campaignPlays[0]?.targetSegment ?? "top-ranked segment"} first. Biggest upside is ${highestUpside.label}; biggest risk is ${highestRisk.label}. Start with this week’s top 3 plays and track ${campaignPlays[0]?.suggestedKpi ?? "response rate"}.`;

  return {
    businessContext,
    generatedAt: new Date().toISOString(),
    quality,
    summary: {
      totalCustomers: customers.length,
      totalOrders,
      totalRevenue,
      highestRiskKey: highestRisk.key,
      highestUpsideKey: highestUpside.key,
      fastestWinKey: fastestWin?.key ?? priorities[0]?.key ?? "Recent|High Frequency",
      weeklyKpi: campaignPlays[0]?.suggestedKpi ?? "Weekly segment response rate",
      topMoves: topMoveStrings,
      narrative,
    },
    cells,
    priorities,
    campaignPlays,
    actionPlan: buildActionPlan(campaignPlays),
  };
}

export const formatCurrency = (value: number) =>
  new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 0 }).format(value);

export const formatPct = (value: number) => fmtPercent(value);

export const objectiveTone = (objective: SegmentCell["objective"]) => {
  switch (objective) {
    case "retain":
      return "text-cyan-100 bg-cyan-400/12 border border-cyan-400/20";
    case "reactivate":
      return "text-fuchsia-100 bg-fuchsia-400/12 border border-fuchsia-400/20";
    case "upsell":
      return "text-emerald-100 bg-emerald-400/12 border border-emerald-400/20";
    case "defend margin":
      return "text-amber-100 bg-amber-400/12 border border-amber-400/20";
    default:
      return "text-slate-200 bg-white/8 border border-white/10";
  }
};
