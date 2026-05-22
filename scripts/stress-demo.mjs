import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { performance } from "node:perf_hooks";
import Papa from "papaparse";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const rootDir = path.resolve(__dirname, "..");

const args = new Map(
  process.argv.slice(2).map((arg) => {
    const [key, value = "true"] = arg.replace(/^--/, "").split("=");
    return [key, value];
  }),
);

const BASE_URL = args.get("baseUrl") || process.env.BASE_URL || "http://127.0.0.1:3002";
const ITERATIONS = Number(args.get("iterations") || process.env.STRESS_ITERATIONS || 40);
const CONCURRENCY = Number(args.get("concurrency") || process.env.STRESS_CONCURRENCY || 6);
const REQUEST_TIMEOUT_MS = Number(args.get("timeoutMs") || process.env.STRESS_TIMEOUT_MS || 8000);
const DEMO_CONTEXT =
  "Mid-sized DTC skincare brand focused on retention, reactivation of lapsed buyers, and upsell efficiency.";

function assert(condition, message) {
  if (!condition) throw new Error(message);
}

function percentile(values, ratio) {
  if (!values.length) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const index = Math.min(sorted.length - 1, Math.max(0, Math.ceil(sorted.length * ratio) - 1));
  return sorted[index];
}

function round(value) {
  return Math.round(value * 100) / 100;
}

function inferMapping(columns) {
  const normalized = columns.map((column) => ({
    raw: column,
    normalized: String(column).toLowerCase().replace(/\s+/g, "_").replace(/[^a-z0-9_]/g, ""),
  }));

  const findMatch = (...aliases) => {
    const exact = normalized.find((item) => aliases.includes(item.normalized));
    if (exact) return exact.raw;
    const partial = normalized.find((item) => aliases.some((alias) => item.normalized.includes(alias)));
    return partial?.raw;
  };

  return {
    customerId: findMatch("customer_id", "customerid", "client_id", "userid", "email"),
    orderId: findMatch("order_id", "orderid", "transaction_id", "invoice_id"),
    orderDate: findMatch("order_date", "orderdate", "purchase_date", "transaction_date", "date"),
    revenue: findMatch("revenue", "amount", "total", "gmv", "sales"),
    orderCount: findMatch("order_count", "ordercount", "purchase_count", "frequency", "orders"),
  };
}

async function loadDemoRows() {
  const csvPath = path.join(rootDir, "public", "demo", "demo_customer_transactions.csv");
  const csv = await fs.readFile(csvPath, "utf8");
  const parsed = Papa.parse(csv, { header: true, skipEmptyLines: true });

  if (parsed.errors.length) {
    throw new Error(`Failed to parse demo CSV for stress test: ${parsed.errors[0]?.message || "unknown error"}`);
  }

  const columns = parsed.meta.fields || [];
  const rows = parsed.data;
  assert(columns.length > 0, "Demo CSV has no columns.");
  assert(rows.length > 0, "Demo CSV has no data rows.");

  return { columns, rows };
}

function buildAnalystPayload(columns, rows) {
  return {
    businessContext: DEMO_CONTEXT,
    quality: {
      confidenceScore: 93,
      assumptions: ["Bundled demo dataset used for stress validation."],
      caveats: [],
      recommendations: [],
      detectedColumns: columns,
      mapping: inferMapping(columns),
      rowCount: rows.length,
      validDateRate: 1,
      validRevenueRate: 1,
    },
    sampleRows: rows.slice(0, 6),
  };
}

function buildStrategyPayload() {
  const segmentKeys = [
    ["Recent|High Frequency", "Champions", "defend margin", 0.19],
    ["Recent|Medium Frequency", "Loyal Core", "upsell", 0.16],
    ["Recent|Low Frequency", "New Momentum", "retain", 0.1],
    ["Not Recent|High Frequency", "At-Risk VIPs", "retain", 0.14],
    ["Not Recent|Medium Frequency", "Warming Up", "retain", 0.1],
    ["Not Recent|Low Frequency", "Drifting Occasionals", "reactivate", 0.07],
    ["Dormant|High Frequency", "Sleeping Giants", "reactivate", 0.13],
    ["Dormant|Medium Frequency", "Cold Repeaters", "reactivate", 0.07],
    ["Dormant|Low Frequency", "Long-tail Dormant", "deprioritize", 0.04],
  ];

  const cells = segmentKeys.map(([key, label, objective, revenueShare], index) => {
    const [recency, frequency] = key.split("|");
    return {
      key,
      label,
      recency,
      frequency,
      objective,
      customerCount: 45 + index * 12,
      revenueShare,
      action: `Action plan for ${label}`,
    };
  });

  const priorities = segmentKeys.slice(0, 5).map(([key, label, objective], index) => ({
    rank: index + 1,
    key,
    label,
    objective,
    priorityScore: 90 - index * 6,
    reason: `${label} should be prioritized for the next sprint.`,
    beatsNextBy: Math.max(2, 8 - index),
    confidenceNote: "Deterministic baseline",
    drivers: {
      revenueUpside: 85 - index * 5,
      urgency: 80 - index * 4,
      ease: 60 + index * 3,
      likelyResponse: 70 - index * 2,
      strategicImportance: 88 - index * 4,
    },
  }));

  const campaignPlays = priorities.slice(0, 3).map((item, index) => ({
    rank: index + 1,
    key: item.key,
    targetSegment: item.label,
    objective: item.objective,
    whyNow: `${item.label} shows immediate leverage.`,
    channels: index === 0 ? ["Email", "SMS", "Paid retargeting"] : ["Email", "Onsite personalization"],
    offerIntensity: index === 0 ? "Medium-high" : "Medium",
    sampleTactic: `Test sequence ${index + 1}`,
    suggestedKpi: index === 0 ? "Reactivation rate" : "Repeat purchase rate",
    timeHorizon: "7-14 days",
    difficulty: index === 0 ? "Medium" : "Low",
    urgency: index === 0 ? "High" : "Medium",
    businessRationale: `${item.label} combines upside with practical execution.`,
  }));

  return {
    result: {
      businessContext: DEMO_CONTEXT,
      summary: {
        totalCustomers: 480,
        totalOrders: 1099,
        totalRevenue: 125430,
        highestRiskKey: "Dormant|High Frequency",
        highestUpsideKey: "Not Recent|High Frequency",
        fastestWinKey: "Recent|Low Frequency",
        weeklyKpi: "Weekly segment response rate",
        topMoves: [
          "Reactivate Sleeping Giants with staged incentives.",
          "Save At-Risk VIPs with personalized outreach.",
          "Convert New Momentum into repeat buyers faster.",
        ],
        narrative: "Representative segmentation payload used for route stress testing.",
      },
      quality: {
        confidenceScore: 93,
        assumptions: ["Representative payload for route stress testing."],
        caveats: [],
      },
      cells,
      priorities,
      campaignPlays,
      actionPlan: {
        thisWeek: ["Launch win-back flow", "Refresh VIP save play", "Push second-order trigger"],
        thisMonth: ["Tune segment thresholds", "Expand cross-sell offers", "Review response by channel"],
        channels: ["Email", "SMS", "Paid retargeting"],
        offerIntensity: ["Medium-high", "Medium", "Low"],
        experiments: ["Offer depth test", "Send-time test", "Creative angle test"],
      },
    },
  };
}

async function fetchJsonWithTimeout(url, body) {
  const controller = new AbortController();
  const timerId = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
  const startedAt = performance.now();

  try {
    const response = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
      signal: controller.signal,
    });
    const elapsedMs = performance.now() - startedAt;
    const json = await response.json().catch(() => undefined);
    return { ok: response.ok, status: response.status, json, elapsedMs };
  } catch (error) {
    const elapsedMs = performance.now() - startedAt;
    const message = error?.name === "AbortError" ? `timeout after ${REQUEST_TIMEOUT_MS}ms` : String(error?.message || error);
    return { ok: false, status: 0, json: null, elapsedMs, error: message };
  } finally {
    clearTimeout(timerId);
  }
}

async function runWorkflowIteration(analystPayload, strategyPayload, iteration) {
  const totalStartedAt = performance.now();

  const analyst = await fetchJsonWithTimeout(`${BASE_URL}/api/data-analyst`, analystPayload);
  if (!analyst.ok) {
    return {
      iteration,
      ok: false,
      stage: "analyst",
      analyst,
      totalMs: performance.now() - totalStartedAt,
    };
  }

  const strategy = await fetchJsonWithTimeout(`${BASE_URL}/api/agent-strategy`, strategyPayload);
  if (!strategy.ok) {
    return {
      iteration,
      ok: false,
      stage: "strategy",
      analyst,
      strategy,
      totalMs: performance.now() - totalStartedAt,
    };
  }

  const analystAccepted = analyst.json?.ok === true;
  const strategyAccepted = strategy.json?.ok === true;

  return {
    iteration,
    ok: analystAccepted && strategyAccepted,
    stage: analystAccepted && strategyAccepted ? "complete" : "payload",
    analyst,
    strategy,
    totalMs: performance.now() - totalStartedAt,
  };
}

async function runConcurrent(count, concurrency, worker) {
  const results = [];
  let next = 0;

  async function runner() {
    while (true) {
      const current = next;
      next += 1;
      if (current >= count) return;
      results[current] = await worker(current);
    }
  }

  await Promise.all(Array.from({ length: Math.min(concurrency, count) }, () => runner()));
  return results;
}

async function runGuardrailChecks() {
  const invalidStrategy = await fetchJsonWithTimeout(`${BASE_URL}/api/agent-strategy`, {});
  if (invalidStrategy.status === 0) {
    throw new Error(`Unable to reach ${BASE_URL}. Start the app server before running stress tests.`);
  }
  assert(invalidStrategy.status === 400, `Expected invalid strategy payload to return 400, got ${invalidStrategy.status}`);
}

function printSummary(label, values) {
  console.log(
    `${label}: count=${values.length} p50=${round(percentile(values, 0.5))}ms p95=${round(percentile(values, 0.95))}ms max=${round(Math.max(...values))}ms avg=${round(values.reduce((sum, value) => sum + value, 0) / values.length)}ms`,
  );
}

async function main() {
  console.log(`Stress testing demo workflow at ${BASE_URL}`);
  console.log(`iterations=${ITERATIONS} concurrency=${CONCURRENCY} timeoutMs=${REQUEST_TIMEOUT_MS}`);

  const { columns, rows } = await loadDemoRows();
  const analystPayload = buildAnalystPayload(columns, rows);
  const strategyPayload = buildStrategyPayload();

  await runGuardrailChecks();

  const startedAt = performance.now();
  const results = await runConcurrent(ITERATIONS, CONCURRENCY, (iteration) =>
    runWorkflowIteration(analystPayload, strategyPayload, iteration + 1),
  );
  const totalElapsed = performance.now() - startedAt;

  const failures = results.filter((result) => !result.ok);
  const successes = results.filter((result) => result.ok);

  console.log(`\nCompleted ${results.length} workflow runs in ${round(totalElapsed)}ms`);
  console.log(`success=${successes.length} failure=${failures.length}`);

  if (successes.length) {
    printSummary(
      "analyst",
      successes.map((result) => result.analyst.elapsedMs),
    );
    printSummary(
      "strategy",
      successes.map((result) => result.strategy.elapsedMs),
    );
    printSummary(
      "workflow",
      successes.map((result) => result.totalMs),
    );
  }

  if (failures.length) {
    console.log("\nFailures:");
    failures.slice(0, 10).forEach((failure) => {
      console.log(
        `- iteration ${failure.iteration} stage=${failure.stage} analystStatus=${failure.analyst?.status ?? "n/a"} strategyStatus=${failure.strategy?.status ?? "n/a"} analystError=${failure.analyst?.error ?? ""} strategyError=${failure.strategy?.error ?? ""}`,
      );
    });
    process.exitCode = 1;
    return;
  }

  console.log("\nAll stress checks passed.");
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
