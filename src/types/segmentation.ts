export type RecencyBand = "Recent" | "Not Recent" | "Dormant";
export type FrequencyBand = "High Frequency" | "Medium Frequency" | "Low Frequency";
export type MonetaryBand = "High" | "Medium" | "Low";
export type Objective = "retain" | "reactivate" | "upsell" | "deprioritize" | "defend margin";

export interface NormalizedRecord {
  customerId: string;
  orderId: string;
  orderDate: Date | null;
  revenue: number;
  orderCountContribution: number;
  raw: Record<string, unknown>;
}

export interface DataMapping {
  customerId?: string;
  orderId?: string;
  orderDate?: string;
  revenue?: string;
  orderCount?: string;
}

export interface DataQuality {
  confidenceScore: number;
  assumptions: string[];
  caveats: string[];
  recommendations: string[];
  detectedColumns: string[];
  mapping: DataMapping;
  rowCount: number;
  validDateRate: number;
  validRevenueRate: number;
}

export interface CustomerAggregate {
  customerId: string;
  orderCount: number;
  totalRevenue: number;
  lastOrderDate: Date | null;
  daysSinceLastOrder: number;
}

export interface SegmentCell {
  key: string;
  recency: RecencyBand;
  frequency: FrequencyBand;
  label: string;
  interpretation: string;
  customerCount: number;
  revenue: number;
  revenueShare: number;
  avgRevenuePerCustomer: number;
  avgOrdersPerCustomer: number;
  monetaryBand: MonetaryBand;
  objective: Objective;
  action: string;
  messagingAngle: string;
  sampleTactic: string;
  suggestedChannels: string[];
  suggestedKpi: string;
  offerIntensity: string;
  timeHorizon: string;
  opportunityScore: number;
  urgencyScore: number;
  easeScore: number;
  businessImpactScore: number;
  responseLikelihoodScore: number;
  practicalityScore: number;
  priorityScore: number;
  priorityRationale: string;
}

export interface PriorityItem {
  rank: number;
  key: string;
  label: string;
  objective: Objective;
  priorityScore: number;
  reason: string;
  beatsNextBy: number;
  confidenceNote: string;
  drivers: {
    revenueUpside: number;
    urgency: number;
    ease: number;
    likelyResponse: number;
    strategicImportance: number;
  };
}

export interface ActionPlay {
  rank: number;
  key: string;
  targetSegment: string;
  objective: Objective;
  whyNow: string;
  channels: string[];
  offerIntensity: string;
  sampleTactic: string;
  suggestedKpi: string;
  timeHorizon: string;
  difficulty: "Low" | "Medium" | "High";
  urgency: "High" | "Medium" | "Low";
  businessRationale: string;
}

export interface ExecutiveSummary {
  totalCustomers: number;
  totalOrders: number;
  totalRevenue: number;
  highestRiskKey: string;
  highestUpsideKey: string;
  fastestWinKey: string;
  weeklyKpi: string;
  topMoves: string[];
  narrative: string;
}

export interface ActionPlan {
  thisWeek: string[];
  thisMonth: string[];
  channels: string[];
  offerIntensity: string[];
  experiments: string[];
}

export interface SegmentationResult {
  businessContext: string;
  generatedAt: string;
  quality: DataQuality;
  summary: ExecutiveSummary;
  cells: SegmentCell[];
  priorities: PriorityItem[];
  campaignPlays: ActionPlay[];
  actionPlan: ActionPlan;
  strategyEngine?: string;
}
