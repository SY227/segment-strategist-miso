"use client";

import { type DragEvent as ReactDragEvent, useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowRight,
  ArrowUpRight,
  CheckCircle2,
  FileSpreadsheet,
  Loader2,
  PauseCircle,
  PlayCircle,
  Radar,
  Sparkles,
  Upload,
} from "lucide-react";
import Papa from "papaparse";
import readXlsxFile from "read-excel-file/browser";
import { AgentProgress, type AgentStep } from "@/components/AgentProgress";
import { GuidedDemoOverlay } from "@/components/GuidedDemoOverlay";
import { LivingSegmentMap } from "@/components/LivingSegmentMap";
import { SegmentationMatrix } from "@/components/SegmentationMatrix";
import { ViewModeToggle } from "@/components/ViewModeToggle";
import { createSegmentMapDataset, SEGMENT_MAP_STATUS_META } from "@/lib/segmentMapMockData";
import { parseDataset } from "@/lib/dataParser";
import { analyzeSegmentation, formatCurrency, formatPct, objectiveTone } from "@/lib/segmentation";
import type { PriorityItem, SegmentationResult } from "@/types/segmentation";

const DEMO_BUSINESS_CONTEXT =
  "Mid-sized DTC skincare brand focused on retention, reactivation of lapsed buyers, and upsell efficiency.";

interface DemoPreview {
  columns: string[];
  rows: Array<Record<string, string>>;
}

const INITIAL_STEPS: AgentStep[] = [
  {
    id: "analyst",
    title: "Analysis Agent",
    subtitle: "Understands the dataset and business context",
    status: "pending",
    detail: "Waiting for a file or demo case.",
  },
  {
    id: "grid",
    title: "Grid Agent",
    subtitle: "Builds the Recency × Frequency segmentation lattice",
    status: "pending",
    detail: "Will score recency and frequency, then overlay value intensity.",
  },
  {
    id: "strategy",
    title: "Strategy Agent",
    subtitle: "Ranks priorities and writes the execution moves",
    status: "pending",
    detail: "Will translate segment truth into practical next actions.",
  },
];

const GUIDED_DEMO_STEPS = [
  {
    id: "load-demo",
    targetId: "command-input",
    title: "Load demo customer activity",
    message: "A realistic transaction dataset is staged so the story starts with raw customer behavior, not polished outputs.",
  },
  {
    id: "run-analysis",
    targetId: "workflow",
    title: "Run segmentation analysis",
    message: "The proof engine interprets columns, computes the R × F grid, and prepares strategy output without changing your core logic.",
  },
  {
    id: "living-map",
    targetId: "living-map",
    title: "Bring the Living RFM Map online",
    message: "Now the map returns to one living pond, but every school still carries RFM meaning: position reflects recency and frequency, size reflects money, and arrows show how segments grow or decay.",
  },
  {
    id: "inspect-segment",
    targetId: "segment-preview",
    title: "Inspect the pressure segment",
    message: "The demo locks onto a high-value segment so the viewer immediately sees why it matters and what to do next.",
  },
  {
    id: "matrix",
    targetId: "matrix",
    title: "Ground it in the 9-grid",
    message: "The Living Map is not decorative, it ties back to the actual Recency × Frequency matrix the system uses to make decisions.",
  },
  {
    id: "top-moves",
    targetId: "top-moves",
    title: "Surface the top moves",
    message: "The system narrows the noise into the three moves most worth shipping right now.",
  },
  {
    id: "action-plan",
    targetId: "action-plan",
    title: "End on execution",
    message: "The story finishes on an action plan so the product feels like decision support, not passive analytics.",
  },
] as const;

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
const ANALYST_REQUEST_TIMEOUT_MS = 12_000;
const STRATEGY_REQUEST_TIMEOUT_MS = 15_000;

async function fetchJsonWithTimeout<T>(input: string, init: RequestInit, timeoutMs: number): Promise<{ response: Response; data?: T }> {
  const controller = new AbortController();
  let didTimeout = false;
  const timerId = window.setTimeout(() => {
    didTimeout = true;
    controller.abort();
  }, timeoutMs);

  try {
    const response = await fetch(input, { ...init, signal: controller.signal });
    const data = (await response.json().catch(() => undefined)) as T | undefined;
    return { response, data };
  } catch (error) {
    if (didTimeout) {
      throw new Error(`Request to ${input} timed out after ${Math.round(timeoutMs / 1000)} seconds.`);
    }
    throw error;
  } finally {
    window.clearTimeout(timerId);
  }
}

interface StrategyEnhancement {
  executiveNarrative?: string;
  topMoves?: string[];
  priorityReasons?: Array<{ key: string; reason: string }>;
  weekActions?: string[];
  monthActions?: string[];
  channels?: string[];
  offerIntensity?: string[];
  experiments?: string[];
}

interface StrategyApiResponse {
  ok: boolean;
  fallback?: boolean;
  model?: string;
  message?: string;
  enhancement?: StrategyEnhancement;
}

interface DataAnalystApiResponse {
  ok: boolean;
  fallback?: boolean;
  message?: string;
  model?: string;
  interpretation?: {
    modelApproach?: string;
    assumptions?: string[];
    limitations?: string[];
    recommendations?: string[];
  };
}

const uniqueStrings = (items: string[], limit = 8) =>
  Array.from(new Set(items.map((item) => item.trim()).filter(Boolean))).slice(0, limit);

function mergeStrategyEnhancement(
  base: SegmentationResult,
  enhancement: StrategyEnhancement,
  modelLabel: string,
): SegmentationResult {
  const reasonMap = new Map((enhancement.priorityReasons ?? []).map((item) => [item.key, item.reason]));

  const priorities = base.priorities.map((priority) => ({
    ...priority,
    reason: reasonMap.get(priority.key) ?? priority.reason,
  }));

  const cells = base.cells.map((cell) => ({
    ...cell,
    priorityRationale: reasonMap.get(cell.key) ?? cell.priorityRationale,
  }));

  const campaignPlays = base.campaignPlays.map((play) => ({
    ...play,
    businessRationale: reasonMap.get(play.key) ?? play.businessRationale,
  }));

  return {
    ...base,
    strategyEngine: modelLabel,
    summary: {
      ...base.summary,
      narrative: enhancement.executiveNarrative?.trim() || base.summary.narrative,
      topMoves: enhancement.topMoves?.length ? enhancement.topMoves.slice(0, 3) : base.summary.topMoves,
    },
    priorities,
    cells,
    campaignPlays,
    actionPlan: {
      ...base.actionPlan,
      thisWeek: enhancement.weekActions?.length ? enhancement.weekActions : base.actionPlan.thisWeek,
      thisMonth: enhancement.monthActions?.length ? enhancement.monthActions : base.actionPlan.thisMonth,
      channels: enhancement.channels?.length ? enhancement.channels : base.actionPlan.channels,
      offerIntensity: enhancement.offerIntensity?.length ? enhancement.offerIntensity : base.actionPlan.offerIntensity,
      experiments: enhancement.experiments?.length ? enhancement.experiments : base.actionPlan.experiments,
    },
  };
}

function urgencyTone(level: "High" | "Medium" | "Low") {
  if (level === "High") return "bg-fuchsia-400/12 text-fuchsia-100 border border-fuchsia-400/20";
  if (level === "Medium") return "bg-amber-400/12 text-amber-100 border border-amber-400/20";
  return "bg-white/8 text-slate-200 border border-white/10";
}

function statusTone(status: keyof typeof SEGMENT_MAP_STATUS_META) {
  return SEGMENT_MAP_STATUS_META[status].badgeClass;
}

function scrollSectionIntoView(sectionId: string) {
  if (typeof document === "undefined") return;
  document.getElementById(sectionId)?.scrollIntoView({ behavior: "smooth", block: "center" });
}

function scrollToLivingMap() {
  if (typeof window === "undefined") return;
  window.requestAnimationFrame(() => {
    window.requestAnimationFrame(() => {
      scrollSectionIntoView("living-map");
    });
  });
}

function scrollToCommandInput() {
  scrollSectionIntoView("command-input");
}

async function loadDemoPreview(): Promise<DemoPreview> {
  const response = await fetch("/demo/demo_customer_transactions.csv");
  if (!response.ok) {
    throw new Error("Failed to load demo dataset preview.");
  }

  const csv = await response.text();
  const parsed = Papa.parse<Record<string, string>>(csv, {
    header: true,
    skipEmptyLines: true,
  });

  if (parsed.errors.length) {
    throw new Error(parsed.errors[0]?.message || "Unable to parse demo CSV preview.");
  }

  const rawColumns = parsed.meta.fields ?? [];
  const columns = rawColumns.slice(0, 6);
  const rows = parsed.data.slice(0, 6).map((row) => {
    const compact: Record<string, string> = {};
    columns.forEach((column) => {
      compact[column] = String(row[column] ?? "");
    });
    return compact;
  });

  return { columns, rows };
}

function previewFromSheetRows(sheetRows: unknown[][]): DemoPreview {
  if (!sheetRows.length) {
    return { columns: [], rows: [] };
  }

  const headerRow = sheetRows[0] ?? [];
  const headers = headerRow.slice(0, 6).map((value, index) => {
    const raw = String(value ?? "").trim();
    return raw || `column_${index + 1}`;
  });

  const previewRows = sheetRows
    .slice(1)
    .filter((row) => row.some((cell) => cell !== null && cell !== ""))
    .slice(0, 6)
    .map((row) => {
      const compact: Record<string, string> = {};
      headers.forEach((header, index) => {
        compact[header] = String(row[index] ?? "");
      });
      return compact;
    });

  return { columns: headers, rows: previewRows };
}

async function loadUploadedPreview(uploadedFile: File): Promise<DemoPreview> {
  const lower = uploadedFile.name.toLowerCase();

  if (lower.endsWith(".csv")) {
    const text = await uploadedFile.text();
    const parsed = Papa.parse<Record<string, string>>(text, {
      header: true,
      skipEmptyLines: true,
    });

    if (parsed.errors.length) {
      throw new Error(parsed.errors[0]?.message || "Unable to parse uploaded CSV.");
    }

    const rawColumns = parsed.meta.fields ?? [];
    const columns = rawColumns.slice(0, 6);
    const rows = parsed.data.slice(0, 6).map((row) => {
      const compact: Record<string, string> = {};
      columns.forEach((column) => {
        compact[column] = String(row[column] ?? "");
      });
      return compact;
    });

    return { columns, rows };
  }

  if (lower.endsWith(".xlsx")) {
    const rows = await readXlsxFile(uploadedFile);
    if (!rows.length) {
      throw new Error("Uploaded spreadsheet has no rows.");
    }

    return previewFromSheetRows(rows as unknown as unknown[][]);
  }

  if (lower.endsWith(".xls") || lower.endsWith(".numbers")) {
    const xlsxLib = await import("xlsx");
    const buffer = await uploadedFile.arrayBuffer();
    const workbook = xlsxLib.read(buffer, { type: "array", raw: false, cellDates: true });
    const firstSheet = workbook.SheetNames[0];
    if (!firstSheet) {
      throw new Error("Uploaded spreadsheet has no sheet.");
    }

    const sheetRows = xlsxLib.utils.sheet_to_json<unknown[]>(workbook.Sheets[firstSheet], {
      header: 1,
      blankrows: false,
      defval: "",
    });
    if (!sheetRows.length) {
      throw new Error("Uploaded spreadsheet has no rows.");
    }

    return previewFromSheetRows(sheetRows);
  }

  throw new Error("Unsupported format for preview. Use CSV, XLSX, XLS, or Numbers.");
}

export default function Home() {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const demoTimersRef = useRef<number[]>([]);
  const demoRunIdRef = useRef(0);
  const resultRef = useRef<SegmentationResult | null>(null);

  const [fileInputAccept, setFileInputAccept] = useState(".csv,.xlsx,.xls");
  const [businessContext, setBusinessContext] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [workflowState, setWorkflowState] = useState<"idle" | "running" | "done" | "error">("idle");
  const [workflowSource, setWorkflowSource] = useState<"demo" | "upload" | null>(null);
  const [demoPreview, setDemoPreview] = useState<DemoPreview | null>(null);
  const [previewMode, setPreviewMode] = useState<"demo" | "upload" | null>(null);
  const [previewSourceName, setPreviewSourceName] = useState("");
  const [demoPreviewLoading, setDemoPreviewLoading] = useState(false);
  const [demoPreviewError, setDemoPreviewError] = useState("");
  const [isUploadDropActive, setIsUploadDropActive] = useState(false);
  const [steps, setSteps] = useState<AgentStep[]>(INITIAL_STEPS);
  const [result, setResult] = useState<SegmentationResult | null>(null);
  const [selectedSegmentKey, setSelectedSegmentKey] = useState<string>("Not Recent|High Frequency");
  const [error, setError] = useState<string>("");
  const [focusMode, setFocusMode] = useState(true);
  const [guidedDemoStep, setGuidedDemoStep] = useState<number | null>(null);

  useEffect(() => {
    setFileInputAccept(".csv,.xlsx,.xls,.numbers");
  }, []);

  useEffect(() => {
    resultRef.current = result;
  }, [result]);

  useEffect(() => {
    const preventBrowserFileNavigation = (event: globalThis.DragEvent) => {
      const types = Array.from(event.dataTransfer?.types ?? []);
      if (types.includes("Files")) {
        event.preventDefault();
      }
    };

    window.addEventListener("dragover", preventBrowserFileNavigation);
    window.addEventListener("drop", preventBrowserFileNavigation);

    return () => {
      window.removeEventListener("dragover", preventBrowserFileNavigation);
      window.removeEventListener("drop", preventBrowserFileNavigation);
    };
  }, []);

  useEffect(() => {
    return () => {
      demoTimersRef.current.forEach((timerId) => window.clearTimeout(timerId));
      demoTimersRef.current = [];
      demoRunIdRef.current += 1;
    };
  }, []);

  const mapDataset = useMemo(() => createSegmentMapDataset(result), [result]);

  useEffect(() => {
    const availableKeys = new Set(mapDataset.nodes.map((node) => node.segmentKey).filter(Boolean));
    if (!availableKeys.has(selectedSegmentKey)) {
      setSelectedSegmentKey(mapDataset.suggestedSegmentKey);
    }
  }, [mapDataset, selectedSegmentKey]);

  const selectedSegment = useMemo(
    () => result?.cells.find((cell) => cell.key === selectedSegmentKey) ?? null,
    [result, selectedSegmentKey],
  );

  const selectedPriority = useMemo<PriorityItem | null>(
    () => result?.priorities.find((priority) => priority.key === selectedSegmentKey) ?? null,
    [result, selectedSegmentKey],
  );

  const selectedMapSegment = useMemo(
    () => mapDataset.nodes.find((node) => node.segmentKey === selectedSegmentKey) ?? null,
    [mapDataset, selectedSegmentKey],
  );

  const spotlightKey = result ? selectedSegmentKey : mapDataset.spotlightSegmentKey;
  const spotlightMapSegment = useMemo(
    () => mapDataset.nodes.find((node) => node.segmentKey === spotlightKey) ?? null,
    [mapDataset, spotlightKey],
  );

  const heroMetrics = useMemo(() => {
    if (result) {
      return [
        {
          label: "Customers analyzed",
          value: result.summary.totalCustomers.toLocaleString(),
          caption: `${result.quality.rowCount.toLocaleString()} source rows interpreted`,
        },
        {
          label: "Revenue mapped",
          value: formatCurrency(result.summary.totalRevenue),
          caption: "Monetary intensity informs node size and priority pressure",
        },
        {
          label: "Top segment",
          value: result.priorities[0]?.label ?? "Ready",
          caption: "Highest-ranked segment from the current run",
        },
        {
          label: "System confidence",
          value: `${result.quality.confidenceScore}%`,
          caption: "Combines mapping quality, dates, and usable revenue",
        },
      ];
    }

    return [
      {
        label: "Visible RFM cells",
        value: "9",
        caption: "All major segments are visible in one decision-ready map",
      },
      {
        label: "Core model",
        value: "R × F × M",
        caption: "Recency and frequency drive the grid, value adds intensity",
      },
      {
        label: "Output layer",
        value: "Priority + moves",
        caption: "From segment truth to ranked execution actions",
      },
      {
        label: "Demo posture",
        value: "Click to stage",
        caption: "The guided demo never auto-starts",
      },
    ];
  }, [result]);

  const topMoves = result?.campaignPlays.slice(0, 3) ?? [];
  const guidedDemoActive = guidedDemoStep !== null;
  const activeDemoStep = guidedDemoStep !== null ? GUIDED_DEMO_STEPS[guidedDemoStep] : null;

  const highlightedMapIds = useMemo(() => {
    if (!guidedDemoActive || !activeDemoStep) return [] as string[];

    const currentResult = resultRef.current;
    switch (activeDemoStep.id) {
      case "living-map":
        return [
          currentResult?.summary.highestUpsideKey ?? mapDataset.spotlightSegmentKey,
          currentResult?.summary.highestRiskKey ?? spotlightKey,
        ];
      case "inspect-segment":
        return [currentResult?.summary.highestRiskKey ?? currentResult?.summary.highestUpsideKey ?? spotlightKey];
      case "top-moves":
        return currentResult?.priorities.slice(0, 3).map((priority) => priority.key) ?? [spotlightKey];
      case "action-plan":
        return [currentResult?.priorities[0]?.key ?? spotlightKey, currentResult?.summary.fastestWinKey ?? spotlightKey];
      default:
        return [];
    }
  }, [activeDemoStep, guidedDemoActive, mapDataset.spotlightSegmentKey, spotlightKey]);

  const updateStep = (id: AgentStep["id"], patch: Partial<AgentStep>) => {
    setSteps((previous) => previous.map((step) => (step.id === id ? { ...step, ...patch } : step)));
  };

  const clearGuidedDemoTimers = () => {
    demoTimersRef.current.forEach((timerId) => window.clearTimeout(timerId));
    demoTimersRef.current = [];
  };

  const stopGuidedDemo = () => {
    demoRunIdRef.current += 1;
    clearGuidedDemoTimers();
    setGuidedDemoStep(null);
  };

  const waitForDemo = (ms: number, runId: number) =>
    new Promise<void>((resolve, reject) => {
      if (demoRunIdRef.current !== runId) {
        reject(new Error("Demo stopped"));
        return;
      }

      const timerId = window.setTimeout(() => {
        demoTimersRef.current = demoTimersRef.current.filter((value) => value !== timerId);
        if (demoRunIdRef.current !== runId) {
          reject(new Error("Demo stopped"));
          return;
        }
        resolve();
      }, ms);

      demoTimersRef.current.push(timerId);
    });

  const setDemoStepAndScroll = (stepIndex: number) => {
    setGuidedDemoStep(stepIndex);
    scrollSectionIntoView(GUIDED_DEMO_STEPS[stepIndex].targetId);
  };

  const activateDemoMode = async () => {
    setBusinessContext(DEMO_BUSINESS_CONTEXT);
    setPreviewMode("demo");
    setPreviewSourceName("demo_customer_transactions.csv");
    setDemoPreviewError("");

    if (previewMode === "demo" && demoPreview && !demoPreviewLoading) return;

    try {
      setDemoPreviewLoading(true);
      const preview = await loadDemoPreview();
      setDemoPreview(preview);
    } catch (err) {
      setDemoPreviewError(err instanceof Error ? err.message : "Unable to load demo snapshot.");
    } finally {
      setDemoPreviewLoading(false);
    }
  };

  const handleUploadedFileSelection = async (selectedFile: File | null) => {
    setFile(selectedFile);

    if (!selectedFile) {
      if (previewMode !== "demo") {
        setPreviewMode(null);
        setDemoPreview(null);
        setPreviewSourceName("");
      }
      return;
    }

    setPreviewMode("upload");
    setPreviewSourceName(selectedFile.name);
    setDemoPreviewError("");

    try {
      setDemoPreviewLoading(true);
      const preview = await loadUploadedPreview(selectedFile);
      setDemoPreview(preview);
      scrollSectionIntoView("command-input");
    } catch (err) {
      setDemoPreviewError(err instanceof Error ? err.message : "Unable to load uploaded data snapshot.");
      setDemoPreview(null);
    } finally {
      setDemoPreviewLoading(false);
    }
  };

  const onUploadDragOver = (event: ReactDragEvent<HTMLLabelElement>) => {
    event.preventDefault();
    event.stopPropagation();
    if (!isUploadDropActive) setIsUploadDropActive(true);
  };

  const onUploadDragLeave = (event: ReactDragEvent<HTMLLabelElement>) => {
    event.preventDefault();
    event.stopPropagation();
    setIsUploadDropActive(false);
  };

  const onUploadDrop = async (event: ReactDragEvent<HTMLLabelElement>) => {
    event.preventDefault();
    event.stopPropagation();
    setIsUploadDropActive(false);

    const droppedFile = event.dataTransfer.files?.[0] ?? null;
    if (droppedFile) {
      await handleUploadedFileSelection(droppedFile);
    }
  };

  const runWorkflow = async (source: "demo" | "upload", options?: { scrollOnSuccess?: boolean }) => {
    setWorkflowState("running");
    setWorkflowSource(source);
    setError("");
    setResult(null);
    setSteps(INITIAL_STEPS);

    try {
      updateStep("analyst", {
        status: "in_progress",
        detail:
          source === "demo"
            ? "Loading bundled demo case and inferring schema..."
            : "Parsing uploaded file and inferring schema...",
      });

      const dataset =
        source === "demo"
          ? await (async () => {
              const response = await fetch("/demo/demo_customer_transactions.csv");
              const text = await response.text();
              const demoFile = new File([text], "demo_customer_transactions.csv", { type: "text/csv" });
              return parseDataset(demoFile);
            })()
          : await parseDataset(file as File);

      await sleep(550);

      updateStep("analyst", {
        status: "complete",
        detail: `Mapped ${dataset.quality.rowCount.toLocaleString()} rows with confidence ${dataset.quality.confidenceScore}%.`,
      });

      updateStep("grid", {
        status: "in_progress",
        detail: "Computing recency/frequency thresholds and generating all 9 segment cells...",
      });

      const effectiveContext =
        source === "demo" ? DEMO_BUSINESS_CONTEXT : businessContext.trim() || "Business context not provided";

      let segmentation = analyzeSegmentation(dataset.records, dataset.quality, effectiveContext);

      try {
        const { response: analystResponse, data: analystPayload } = await fetchJsonWithTimeout<DataAnalystApiResponse>(
          "/api/data-analyst",
          {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              businessContext: effectiveContext,
              quality: dataset.quality,
              sampleRows: dataset.records.slice(0, 6).map((record) => record.raw),
            }),
          },
          ANALYST_REQUEST_TIMEOUT_MS,
        );

        if (analystResponse.ok && analystPayload?.ok && !analystPayload.fallback && analystPayload.interpretation) {
          const interpretation = analystPayload.interpretation;
          segmentation = {
            ...segmentation,
            quality: {
              ...segmentation.quality,
              assumptions: uniqueStrings([
                ...(interpretation.modelApproach ? [interpretation.modelApproach] : []),
                ...(interpretation.assumptions ?? []),
                ...segmentation.quality.assumptions,
              ]),
              caveats: uniqueStrings([...(segmentation.quality.caveats ?? []), ...(interpretation.limitations ?? [])]),
              recommendations: uniqueStrings([
                ...(segmentation.quality.recommendations ?? []),
                ...(interpretation.recommendations ?? []),
              ]),
            },
          };
        }
      } catch {
        // Keep deterministic analyst interpretation when Gemini is unavailable.
      }

      await sleep(450);

      updateStep("grid", {
        status: "complete",
        detail: "Built 3x3 matrix (Recency × Frequency) with Monetary intensity overlays.",
      });

      updateStep("strategy", {
        status: "in_progress",
        detail: "Ranking segment plays by impact, urgency, ease, response probability, and practical execution.",
      });

      await sleep(650);

      let finalResult = segmentation;
      let strategyDetail = "Strategic sequence finalized with deterministic action plan.";

      try {
        const { response: strategyResponse, data: payload } = await fetchJsonWithTimeout<StrategyApiResponse>(
          "/api/agent-strategy",
          {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ result: segmentation }),
          },
          STRATEGY_REQUEST_TIMEOUT_MS,
        );

        if (strategyResponse.ok && payload) {
          if (payload.ok && !payload.fallback && payload.enhancement) {
            const modelLabel = payload.model ?? "gemini-2.5-flash-lite";
            finalResult = mergeStrategyEnhancement(segmentation, payload.enhancement, modelLabel);
            strategyDetail = `Strategic sequence finalized with ${modelLabel} synthesis and action plan.`;
          } else {
            finalResult = { ...segmentation, strategyEngine: "deterministic" };
            strategyDetail = payload.message ?? strategyDetail;
          }
        } else {
          finalResult = { ...segmentation, strategyEngine: "deterministic" };
        }
      } catch (error) {
        finalResult = { ...segmentation, strategyEngine: "deterministic" };
        if (error instanceof Error && error.message.includes("timed out")) {
          strategyDetail = "Strategy service timed out. Continued with deterministic action plan.";
        }
      }

      updateStep("strategy", {
        status: "complete",
        detail: strategyDetail,
      });

      setResult(finalResult);
      setSelectedSegmentKey(finalResult.priorities[0]?.key ?? finalResult.summary.highestUpsideKey);
      setWorkflowState("done");

      if (options?.scrollOnSuccess !== false) {
        scrollToLivingMap();
      }
    } catch (err) {
      setWorkflowState("error");
      setError(err instanceof Error ? err.message : "Unexpected processing failure.");
      setSteps((prev) =>
        prev.map((step) =>
          step.status === "in_progress"
            ? { ...step, status: "pending", detail: "Stopped due to parsing or processing error." }
            : step,
        ),
      );
    }
  };

  const startGuidedDemo = async () => {
    if (workflowState === "running") return;

    stopGuidedDemo();
    setFocusMode(true);

    const runId = demoRunIdRef.current + 1;
    demoRunIdRef.current = runId;
    let completedGuidedDemo = false;

    try {
      setDemoStepAndScroll(0);
      await activateDemoMode();
      await waitForDemo(2400, runId);

      setDemoStepAndScroll(1);
      await Promise.all([runWorkflow("demo", { scrollOnSuccess: false }), waitForDemo(6200, runId)]);

      const currentResult = resultRef.current;
      if (currentResult?.summary.highestUpsideKey) {
        setSelectedSegmentKey(currentResult.summary.highestUpsideKey);
      }

      setDemoStepAndScroll(2);
      await waitForDemo(3600, runId);

      if (resultRef.current?.summary.highestRiskKey) {
        setSelectedSegmentKey(resultRef.current.summary.highestRiskKey);
      }
      setDemoStepAndScroll(3);
      await waitForDemo(3600, runId);

      if (resultRef.current?.priorities[0]?.key) {
        setSelectedSegmentKey(resultRef.current.priorities[0].key);
      }
      setDemoStepAndScroll(4);
      await waitForDemo(3400, runId);

      setDemoStepAndScroll(5);
      await waitForDemo(3400, runId);

      setDemoStepAndScroll(6);
      await waitForDemo(3400, runId);
      completedGuidedDemo = true;
    } catch {
      // Demo was stopped.
    } finally {
      if (demoRunIdRef.current === runId) {
        setGuidedDemoStep(null);
        clearGuidedDemoTimers();
        if (completedGuidedDemo && resultRef.current) {
          scrollToLivingMap();
        }
      }
    }
  };

  const demoTargetClass = (targetId: string) => {
    const isActive = activeDemoStep?.targetId === targetId;
    return isActive
      ? "ring-1 ring-cyan-300/70 shadow-[0_0_0_1px_rgba(125,211,252,0.18),0_28px_90px_-42px_rgba(34,211,238,0.75)]"
      : "";
  };

  return (
    <main className="min-h-screen text-slate-50">
      <div className="pointer-events-none fixed inset-0 bg-[radial-gradient(circle_at_top_left,rgba(34,211,238,0.12),transparent_26%),radial-gradient(circle_at_84%_10%,rgba(168,85,247,0.12),transparent_24%),radial-gradient(circle_at_72%_74%,rgba(16,185,129,0.1),transparent_24%)]" />

      <div className="relative mx-auto w-full max-w-[1560px] px-4 pb-20 pt-6 md:px-6 lg:px-8">
        <input
          ref={fileInputRef}
          type="file"
          className="hidden"
          accept={fileInputAccept}
          onChange={(event) => {
            void handleUploadedFileSelection(event.target.files?.[0] ?? null);
          }}
        />

        <section className="grid gap-5 xl:grid-cols-[minmax(0,520px)_minmax(0,1fr)] xl:items-stretch">
          <div className="flex flex-col gap-5">
            <div className="rounded-[32px] border border-white/10 bg-slate-950/62 p-6 shadow-[0_30px_100px_-50px_rgba(3,10,28,0.82)] backdrop-blur-xl md:p-7">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="inline-flex items-center gap-2 rounded-full border border-cyan-400/20 bg-cyan-400/8 px-3 py-1.5 text-xs font-semibold uppercase tracking-[0.16em] text-cyan-100">
                  <Sparkles className="h-3.5 w-3.5" />
                  Segment Strategist 2.0
                </div>
                <ViewModeToggle focusMode={focusMode} onChange={setFocusMode} />
              </div>

              <div className="mt-6">
                <p className="text-sm font-medium uppercase tracking-[0.24em] text-slate-400">Turn raw customer activity into action-ready segments.</p>
                <h1 className="mt-3 text-4xl font-semibold tracking-tight text-white md:text-5xl">
                  Segment Strategist
                </h1>
                <p className="mt-4 max-w-xl text-lg leading-8 text-slate-300">
                  Turn raw customer activity into action-ready segments.
                </p>
                <p className="mt-2 max-w-xl text-sm leading-7 text-slate-400">
                  From customer data to segment strategy, priority ranking, and execution moves.
                </p>
              </div>

              <div className="mt-6 flex flex-wrap gap-3">
                <button
                  onClick={() => {
                    void startGuidedDemo();
                  }}
                  disabled={workflowState === "running"}
                  className="inline-flex items-center gap-2 rounded-2xl bg-[linear-gradient(135deg,rgba(34,211,238,0.95),rgba(99,102,241,0.92),rgba(217,70,239,0.88))] px-5 py-3 text-sm font-semibold text-slate-950 transition hover:brightness-105 disabled:cursor-not-allowed disabled:opacity-60"
                >
                  {guidedDemoActive ? <PauseCircle className="h-4 w-4" /> : <PlayCircle className="h-4 w-4" />}
                  Run 30-sec Guided Demo
                </button>

                <button
                  onClick={() => {
                    setFocusMode(true);
                    scrollToCommandInput();
                  }}
                  className="inline-flex items-center gap-2 rounded-2xl border border-white/12 bg-white/6 px-5 py-3 text-sm font-semibold text-white transition hover:bg-white/10"
                >
                  <Upload className="h-4 w-4" />
                  Use My Own Data
                </button>
              </div>

              <div className="mt-5 flex flex-wrap gap-2 text-xs text-slate-400">
                <span className="rounded-full border border-white/10 bg-white/5 px-3 py-1.5">Primary path: Guided demo</span>
                <span className="rounded-full border border-white/10 bg-white/5 px-3 py-1.5">Use your own data in the command deck below</span>
                <span className="rounded-full border border-white/10 bg-white/5 px-3 py-1.5">Demo case and upload remain available lower in the flow</span>
              </div>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              {heroMetrics.map((card) => (
                <div
                  key={card.label}
                  className="rounded-[24px] border border-white/10 bg-slate-950/55 p-4 shadow-[0_18px_60px_-34px_rgba(3,10,28,0.72)] backdrop-blur-xl"
                >
                  <p className="text-[11px] font-semibold uppercase tracking-[0.22em] text-slate-500">{card.label}</p>
                  <p className="mt-2 text-2xl font-semibold text-white">{card.value}</p>
                  <p className="mt-2 text-sm leading-6 text-slate-400">{card.caption}</p>
                </div>
              ))}
            </div>
          </div>

          <div className="grid gap-5 xl:grid-rows-[minmax(0,1fr)_auto]">
            <div className="space-y-3">
              <section
                id="living-map"
                className={`relative min-h-[520px] overflow-hidden rounded-[34px] border border-white/10 bg-slate-950/40 shadow-[0_34px_120px_-56px_rgba(3,10,28,0.82)] backdrop-blur-xl ${demoTargetClass("living-map")}`}
              >
                <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_center,rgba(46,191,255,0.1),transparent_34%),radial-gradient(circle_at_bottom_left,rgba(20,184,166,0.1),transparent_32%),radial-gradient(circle_at_top_right,rgba(217,70,239,0.08),transparent_28%)]" />

                <LivingSegmentMap
                  dataset={mapDataset}
                  selectedSegmentKey={spotlightKey}
                  highlightedIds={highlightedMapIds}
                  onSelectSegment={setSelectedSegmentKey}
                />

              </section>

              <div className="rounded-2xl border border-white/8 bg-slate-950/40 px-4 py-3 backdrop-blur-sm">
                <div className="mb-2 text-[10px] uppercase tracking-[0.24em] text-slate-500/90">Glow = strategy pressure</div>
                <div className="flex flex-wrap gap-2">
                  {Object.entries(SEGMENT_MAP_STATUS_META).map(([key, meta]) => (
                    <div
                      key={key}
                      className={`rounded-full border px-3 py-1 text-[11px] font-medium tracking-[0.2em] text-white/80 ${meta.badgeClass}`}
                    >
                      {meta.label}
                    </div>
                  ))}
                </div>
              </div>
            </div>

            <section className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,320px)]">
              <div
                className={`rounded-[28px] border border-white/10 bg-slate-950/62 p-5 shadow-[0_20px_70px_-36px_rgba(3,10,28,0.82)] backdrop-blur-xl ${demoTargetClass("segment-preview")}`}
                id="segment-preview"
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <p className="text-[11px] font-semibold uppercase tracking-[0.22em] text-cyan-200/75">
                      {result ? "Selected segment" : "Preview spotlight"}
                    </p>
                    <h2 className="mt-2 text-2xl font-semibold text-white">{selectedSegment?.label ?? spotlightMapSegment?.label ?? "Segment spotlight"}</h2>
                    <p className="mt-2 max-w-2xl text-sm leading-7 text-slate-300">
                      {selectedSegment?.interpretation ??
                        spotlightMapSegment?.narrative ??
                        "Run the demo or upload a file to replace this preview with a live segment narrative."}
                    </p>
                  </div>
                  <span className={`rounded-full border px-3 py-1 text-xs font-semibold uppercase tracking-[0.18em] ${statusTone(spotlightMapSegment?.status ?? "review")}`}>
                    {SEGMENT_MAP_STATUS_META[spotlightMapSegment?.status ?? "review"].label}
                  </span>
                </div>

                <div className="mt-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
                  <MetricPill
                    label="Primary move"
                    value={selectedSegment?.action ?? selectedMapSegment?.objective ?? "Run a staged demo or analyze a file"}
                  />
                  <MetricPill
                    label="Revenue share"
                    value={selectedSegment ? formatPct(selectedSegment.revenueShare) : spotlightMapSegment?.meta.split(" • ")[0] ?? "Preview"}
                  />
                  <MetricPill
                    label="Best channel"
                    value={selectedSegment?.suggestedChannels.join(" + ") ?? "Email + SMS + paid retargeting"}
                  />
                  <MetricPill
                    label="KPI"
                    value={selectedSegment?.suggestedKpi ?? result?.summary.weeklyKpi ?? "Weekly segment response rate"}
                  />
                </div>
              </div>

              <div className="rounded-[28px] border border-white/10 bg-slate-950/62 p-5 shadow-[0_20px_70px_-36px_rgba(3,10,28,0.82)] backdrop-blur-xl">
                <p className="text-[11px] font-semibold uppercase tracking-[0.22em] text-slate-500">First-glance next step</p>
                <h3 className="mt-2 text-lg font-semibold text-white">What to click next</h3>
                <div className="mt-4 space-y-3 text-sm text-slate-300">
                  <ActionBullet
                    title="Run 30-sec Guided Demo"
                    detail="Use this for the staged story and controlled walkthrough."
                  />
                  <ActionBullet title="Try Demo Case" detail="Generate a live result immediately from the bundled dataset." />
                  <ActionBullet
                    title="Upload CSV or Excel"
                    detail="Load your own file, then analyze it in the command deck below."
                  />
                </div>
              </div>
            </section>
          </div>
        </section>

        <section className="mt-6 grid gap-5 xl:grid-cols-[minmax(0,1.15fr)_minmax(320px,0.85fr)]">
          <section
            id="command-input"
            className={`rounded-[32px] border border-white/10 bg-slate-950/62 p-6 shadow-[0_24px_90px_-44px_rgba(3,10,28,0.82)] backdrop-blur-xl ${demoTargetClass("command-input")}`}
          >
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-[0.22em] text-cyan-200/75">Command deck</p>
                <h3 className="mt-2 text-2xl font-semibold text-white">Load context and data</h3>
                <p className="mt-2 max-w-3xl text-sm leading-7 text-slate-400">
                  Keep input secondary to the story, but still one step away for real usage. Upload stays intact, demo case stays intact, and analysis logic is unchanged.
                </p>
              </div>
              {file && (
                <div className="rounded-2xl border border-emerald-400/20 bg-emerald-400/10 px-4 py-3 text-sm text-emerald-100">
                  Upload staged: <span className="font-semibold">{file.name}</span>
                </div>
              )}
            </div>

            <div className="mt-5 grid gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,0.95fr)]">
              <div>
                <label className="mb-2 block text-sm font-semibold text-slate-200">Business context</label>
                <textarea
                  value={businessContext}
                  onChange={(event) => setBusinessContext(event.target.value)}
                  className="min-h-[140px] w-full resize-y rounded-2xl border border-white/10 bg-white/5 px-4 py-3 text-sm text-slate-100 outline-none transition placeholder:text-slate-500 focus:border-cyan-400/30 focus:bg-white/7"
                  placeholder="e.g. Mid-sized DTC skincare brand focused on retention and upsell efficiency"
                />

                <div className="mt-5">
                  <label className="mb-2 block text-sm font-semibold text-slate-200">Customer dataset (CSV / XLSX / XLS / Numbers)</label>
                  <label
                    onDragEnter={onUploadDragOver}
                    onDragOver={onUploadDragOver}
                    onDragLeave={onUploadDragLeave}
                    onDrop={(event) => {
                      void onUploadDrop(event);
                    }}
                    className={`flex cursor-pointer items-center justify-between rounded-2xl border border-dashed px-4 py-4 transition ${
                      isUploadDropActive
                        ? "border-cyan-300/70 bg-cyan-400/10"
                        : "border-white/14 bg-white/5 hover:border-cyan-300/60 hover:bg-white/7"
                    }`}
                  >
                    <div className="flex items-center gap-3">
                      <div className="rounded-xl bg-white/8 p-2 text-cyan-200 shadow-sm">
                        <FileSpreadsheet className="h-5 w-5" />
                      </div>
                      <div>
                        <p className="text-sm font-semibold text-slate-100">Drop a file or click to browse</p>
                        <p className="text-xs text-slate-400">
                          Suggested columns: customer_id, order_id, order_date, revenue/amount, order_count. Any tabular dataset is still accepted.
                        </p>
                      </div>
                    </div>
                    <span className="rounded-full border border-white/10 bg-white/6 px-3 py-1 text-xs font-medium text-slate-300">
                      {file ? file.name : "No file selected"}
                    </span>
                    <input
                      type="file"
                      className="hidden"
                      accept={fileInputAccept}
                      onChange={(event) => {
                        void handleUploadedFileSelection(event.target.files?.[0] ?? null);
                      }}
                    />
                  </label>
                </div>

                <div className="mt-5 flex flex-wrap items-center gap-3">
                  <button
                    onClick={() => runWorkflow("upload")}
                    disabled={!file || workflowState === "running"}
                    className="inline-flex items-center gap-2 rounded-2xl bg-white px-5 py-3 text-sm font-semibold text-slate-950 transition hover:bg-slate-100 disabled:cursor-not-allowed disabled:bg-slate-500"
                  >
                    {workflowState === "running" && workflowSource === "upload" ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      <ArrowUpRight className="h-4 w-4" />
                    )}
                    Analyze Upload
                  </button>

                  <button
                    onClick={() => {
                      void activateDemoMode();
                      void runWorkflow("demo");
                    }}
                    disabled={workflowState === "running"}
                    className="inline-flex items-center gap-2 rounded-2xl border border-cyan-400/20 bg-cyan-400/10 px-5 py-3 text-sm font-semibold text-cyan-100 transition hover:bg-cyan-400/14 disabled:cursor-not-allowed disabled:opacity-60"
                  >
                    {workflowState === "running" && workflowSource === "demo" ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      <PlayCircle className="h-4 w-4" />
                    )}
                    Try Demo Case
                  </button>
                </div>
              </div>

              <div className="rounded-[24px] border border-white/10 bg-white/4 p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <p className="text-[11px] font-semibold uppercase tracking-[0.2em] text-slate-500">
                      {previewMode === "upload"
                        ? "Uploaded data snapshot"
                        : previewMode === "demo"
                          ? "Demo data snapshot"
                          : "Data snapshot"}
                    </p>
                    <p className="mt-1 text-xs text-slate-400">
                      {previewMode === "upload"
                        ? `Preview of ${previewSourceName || "your file"} (first 6 rows).`
                        : previewMode === "demo"
                          ? "Example shape of accepted customer activity data (first 6 rows)."
                          : "Upload a file or click Try Demo Case to populate a live preview."}
                    </p>
                  </div>
                  {previewMode === "demo" && (
                    <a
                      href="/demo/demo_customer_transactions.xls"
                      download
                      className="inline-flex items-center rounded-lg border border-white/10 bg-white/7 px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-white/10"
                    >
                      Download sample XLS
                    </a>
                  )}
                </div>

                {demoPreviewLoading && <p className="mt-3 text-xs text-slate-400">Loading data preview...</p>}
                {demoPreviewError && <p className="mt-3 text-xs text-rose-300">{demoPreviewError}</p>}

                {!!demoPreview && !demoPreviewLoading && (
                  <div className="glass-scrollbar mt-3 overflow-x-auto rounded-xl border border-white/10 bg-slate-950/80">
                    <table className="min-w-full text-left text-xs">
                      <thead className="bg-white/6 text-slate-200">
                        <tr>
                          {demoPreview.columns.map((column) => (
                            <th key={column} className="px-3 py-2 font-semibold whitespace-nowrap">
                              {column}
                            </th>
                          ))}
                        </tr>
                      </thead>
                      <tbody>
                        {demoPreview.rows.map((row, index) => (
                          <tr key={`demo-row-${index}`} className="border-t border-white/6 text-slate-300">
                            {demoPreview.columns.map((column) => (
                              <td key={`${index}-${column}`} className="px-3 py-2 whitespace-nowrap">
                                {row[column]}
                              </td>
                            ))}
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}

                {!demoPreviewLoading && !demoPreviewError && !demoPreview && (
                  <div className="mt-3 rounded-xl border border-dashed border-white/10 bg-slate-950/72 p-4 text-xs text-slate-400">
                    <p className="font-medium text-slate-200">No preview yet</p>
                    <p className="mt-1">Expected columns often include customer_id, order_id, order_date, and revenue.</p>
                  </div>
                )}
              </div>
            </div>
          </section>

          <section id="workflow" className={demoTargetClass("workflow")}>
            <AgentProgress steps={steps} fullHeight />
          </section>
        </section>

        {workflowState === "error" && (
          <div className="mt-6 rounded-2xl border border-rose-400/20 bg-rose-400/10 p-4 text-rose-100">
            <p className="font-semibold">Processing failed</p>
            <p className="text-sm text-rose-200/90">{error}</p>
          </div>
        )}

        {result && (
          <div className="mt-6 space-y-6">
            <section className="grid gap-5 xl:grid-cols-[minmax(0,1.1fr)_minmax(340px,0.9fr)]">
              <section className="rounded-[32px] border border-white/10 bg-slate-950/62 p-6 shadow-[0_24px_90px_-44px_rgba(3,10,28,0.82)] backdrop-blur-xl">
                <div className="flex flex-wrap items-start justify-between gap-4">
                  <div>
                    <p className="text-[11px] font-semibold uppercase tracking-[0.22em] text-cyan-200/75">Executive readout</p>
                    <h2 className="mt-2 text-3xl font-semibold text-white">Where to focus now</h2>
                    <p className="mt-3 max-w-3xl text-sm leading-7 text-slate-300">{result.summary.narrative}</p>
                  </div>
                  <div className="rounded-2xl border border-white/10 bg-white/6 px-4 py-3 text-right text-sm">
                    <p className="text-xs uppercase tracking-[0.18em] text-slate-500">Strategy engine</p>
                    <p className="mt-1 font-semibold text-white">{result.strategyEngine ?? "deterministic"}</p>
                    <p className="mt-1 text-xs text-slate-400">{new Date(result.generatedAt).toLocaleString()}</p>
                  </div>
                </div>

                <div className="mt-5 grid gap-3 md:grid-cols-2 xl:grid-cols-4">
                  <MetricCard label="Biggest upside" value={result.cells.find((cell) => cell.key === result.summary.highestUpsideKey)?.label ?? "—"} caption="Scale while response likelihood is still favorable." />
                  <MetricCard label="Biggest risk" value={result.cells.find((cell) => cell.key === result.summary.highestRiskKey)?.label ?? "—"} caption="Protect revenue at risk from recency decay." />
                  <MetricCard label="Fastest win" value={result.cells.find((cell) => cell.key === result.summary.fastestWinKey)?.label ?? "—"} caption="High ease and good response odds make this executable now." />
                  <MetricCard label="Weekly KPI" value={result.summary.weeklyKpi} caption="Use this as the leading indicator for this week’s execution cadence." />
                </div>
              </section>

              <section className={`rounded-[32px] border border-white/10 bg-slate-950/62 p-6 shadow-[0_24px_90px_-44px_rgba(3,10,28,0.82)] backdrop-blur-xl ${demoTargetClass("top-moves")}`} id="top-moves">
                <p className="text-[11px] font-semibold uppercase tracking-[0.22em] text-cyan-200/75">Top moves</p>
                <h3 className="mt-2 text-2xl font-semibold text-white">Priority moves to stage now</h3>
                <div className="mt-5 space-y-3">
                  {topMoves.map((play) => (
                    <div key={play.key} className="rounded-2xl border border-white/10 bg-white/5 p-4">
                      <div className="flex items-start justify-between gap-3">
                        <div>
                          <p className="text-xs font-semibold uppercase tracking-[0.18em] text-slate-500">#{play.rank}</p>
                          <h4 className="mt-1 text-lg font-semibold text-white">{play.targetSegment}</h4>
                        </div>
                        <span className={`rounded-full px-2 py-1 text-xs font-medium ${objectiveTone(play.objective)}`}>
                          {play.objective}
                        </span>
                      </div>
                      <p className="mt-3 text-sm leading-7 text-slate-300">{play.whyNow}</p>
                      <div className="mt-3 flex flex-wrap gap-2 text-xs">
                        <span className={`rounded-full px-2 py-1 font-medium ${urgencyTone(play.urgency)}`}>
                          Urgency: {play.urgency}
                        </span>
                        <span className="rounded-full border border-white/10 bg-white/6 px-2 py-1 font-medium text-slate-200">
                          Channel: {play.channels[0]}
                        </span>
                        <span className="rounded-full border border-white/10 bg-white/6 px-2 py-1 font-medium text-slate-200">
                          KPI: {play.suggestedKpi}
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              </section>
            </section>

            <section id="matrix" className={`rounded-[32px] border border-white/10 bg-slate-950/62 p-6 shadow-[0_24px_90px_-44px_rgba(3,10,28,0.82)] backdrop-blur-xl ${demoTargetClass("matrix")}`}>
              <div className="flex flex-wrap items-start justify-between gap-4">
                <div>
                  <p className="text-[11px] font-semibold uppercase tracking-[0.22em] text-cyan-200/75">Segmentation workspace</p>
                  <h3 className="mt-2 text-2xl font-semibold text-white">Living Map meets the 9-grid</h3>
                  <p className="mt-2 max-w-3xl text-sm leading-7 text-slate-400">
                    Select a segment in the matrix or map, inspect why it matters, then move straight into the execution play.
                  </p>
                </div>
              </div>

              <div className="mt-5 space-y-5">
                <SegmentationMatrix cells={result.cells} selectedKey={selectedSegmentKey} onSelect={setSelectedSegmentKey} />

                <div className="grid gap-4 xl:grid-cols-[minmax(0,1.05fr)_minmax(300px,0.95fr)]">
                  <div className="rounded-[26px] border border-cyan-400/14 bg-cyan-400/8 p-5">
                    {selectedSegment ? (
                      <>
                        <div className="flex flex-wrap items-center justify-between gap-3">
                          <div>
                            <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-cyan-100/80">Selected segment</p>
                            <h4 className="mt-1 text-3xl font-semibold text-white">{selectedSegment.label}</h4>
                          </div>
                          <span className={`rounded-full px-3 py-1 text-xs font-medium ${objectiveTone(selectedSegment.objective)}`}>
                            {selectedSegment.objective}
                          </span>
                        </div>

                        <p className="mt-3 text-sm leading-7 text-slate-200">{selectedSegment.interpretation}</p>

                        <div className="mt-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
                          <MetricPill label="Customer count" value={selectedSegment.customerCount.toLocaleString()} />
                          <MetricPill label="Revenue share" value={formatPct(selectedSegment.revenueShare)} />
                          <MetricPill label="Best channel" value={selectedSegment.suggestedChannels.join(" + ")} />
                          <MetricPill label="KPI" value={selectedSegment.suggestedKpi} />
                        </div>

                        <div className="mt-4 rounded-2xl border border-white/10 bg-slate-950/55 p-4">
                          <p className="text-xs font-semibold uppercase tracking-[0.18em] text-slate-500">Action preview</p>
                          <p className="mt-2 text-base font-semibold text-white">{selectedSegment.action}</p>
                          <p className="mt-2 text-sm text-slate-300">Messaging angle: {selectedSegment.messagingAngle}</p>
                          <p className="mt-1 text-sm text-slate-300">Sample tactic: {selectedSegment.sampleTactic}</p>
                          <p className="mt-3 text-xs text-slate-400">
                            Offer intensity: {selectedSegment.offerIntensity} · Horizon: {selectedSegment.timeHorizon}
                          </p>
                        </div>
                      </>
                    ) : (
                      <p className="text-sm text-slate-400">Select a matrix cell to inspect segment details.</p>
                    )}
                  </div>

                  <div className="space-y-2">
                    {result.cells.map((cell) => (
                      <button
                        key={cell.key}
                        onClick={() => setSelectedSegmentKey(cell.key)}
                        className={`w-full rounded-2xl border p-4 text-left transition ${
                          selectedSegmentKey === cell.key
                            ? "border-cyan-400/28 bg-cyan-400/10 shadow-[0_14px_44px_-28px_rgba(34,211,238,0.64)]"
                            : "border-white/8 bg-white/4 hover:border-cyan-400/18 hover:bg-white/6"
                        }`}
                      >
                        <div className="flex items-start justify-between gap-3">
                          <div>
                            <p className="text-sm font-semibold text-white">{cell.label}</p>
                            <p className="mt-1 text-xs text-slate-400">{cell.interpretation}</p>
                          </div>
                          <span className={`rounded-full px-2 py-1 text-[11px] font-medium ${objectiveTone(cell.objective)}`}>
                            {cell.objective}
                          </span>
                        </div>
                      </button>
                    ))}
                  </div>
                </div>

                {selectedPriority && (
                  <div className="rounded-2xl border border-white/10 bg-white/5 p-4 text-sm text-slate-300">
                    <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-slate-500">Linked priority explanation</p>
                    <p className="mt-2">
                      This segment is ranked #{selectedPriority.rank} because {selectedPriority.reason.toLowerCase()}
                    </p>
                    <p className="mt-2 text-xs text-slate-400">{selectedPriority.confidenceNote}</p>
                  </div>
                )}
              </div>
            </section>

            <section id="action-plan" className={`rounded-[32px] border border-white/10 bg-slate-950/62 p-6 shadow-[0_24px_90px_-44px_rgba(3,10,28,0.82)] backdrop-blur-xl ${demoTargetClass("action-plan")}`}>
              <div className="flex flex-wrap items-start justify-between gap-4">
                <div>
                  <p className="text-[11px] font-semibold uppercase tracking-[0.22em] text-cyan-200/75">Action plan</p>
                  <h3 className="mt-2 text-2xl font-semibold text-white">Campaign-ready execution moves</h3>
                  <p className="mt-2 max-w-3xl text-sm leading-7 text-slate-400">
                    The goal is not just to classify customers, it is to tell the operator what to do this week and what to scale this month.
                  </p>
                </div>
              </div>

              <div className="mt-5 grid gap-4 xl:grid-cols-3">
                {result.campaignPlays.map((play) => (
                  <div key={play.key} className="rounded-[24px] border border-white/10 bg-white/5 p-4">
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <p className="text-xs font-semibold uppercase tracking-[0.16em] text-slate-500">#{play.rank}</p>
                        <h4 className="mt-1 text-lg font-semibold text-white">{play.targetSegment}</h4>
                      </div>
                      <span className={`rounded-full px-2 py-1 text-xs font-medium ${objectiveTone(play.objective)}`}>
                        {play.objective}
                      </span>
                    </div>
                    <div className="mt-4 space-y-2 text-sm leading-7 text-slate-300">
                      <p><span className="font-medium text-white">Why now:</span> {play.whyNow}</p>
                      <p><span className="font-medium text-white">Channels:</span> {play.channels.join(" + ")}</p>
                      <p><span className="font-medium text-white">Offer intensity:</span> {play.offerIntensity}</p>
                      <p><span className="font-medium text-white">Tactic:</span> {play.sampleTactic}</p>
                      <p><span className="font-medium text-white">KPI:</span> {play.suggestedKpi}</p>
                      <p><span className="font-medium text-white">Horizon:</span> {play.timeHorizon}</p>
                    </div>
                    <div className="mt-3 flex flex-wrap gap-2 text-xs">
                      <span className={`rounded-full px-2 py-1 font-medium ${urgencyTone(play.urgency)}`}>
                        Urgency: {play.urgency}
                      </span>
                      <span className="rounded-full border border-white/10 bg-white/6 px-2 py-1 font-medium text-slate-200">
                        Difficulty: {play.difficulty}
                      </span>
                    </div>
                    <p className="mt-3 text-xs leading-6 text-slate-400">{play.businessRationale}</p>
                  </div>
                ))}
              </div>

              <div className="mt-5 grid gap-4 lg:grid-cols-2">
                <div className="rounded-[24px] border border-white/10 bg-white/5 p-4">
                  <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-slate-500">What to do this week</p>
                  <ul className="mt-3 space-y-2 text-sm leading-7 text-slate-300">
                    {result.actionPlan.thisWeek.map((item) => (
                      <li key={item}>• {item}</li>
                    ))}
                  </ul>
                </div>
                <div className="rounded-[24px] border border-white/10 bg-white/5 p-4">
                  <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-slate-500">What to do this month</p>
                  <ul className="mt-3 space-y-2 text-sm leading-7 text-slate-300">
                    {result.actionPlan.thisMonth.map((item) => (
                      <li key={item}>• {item}</li>
                    ))}
                  </ul>
                </div>
              </div>

              {focusMode && (
                <div className="mt-5 rounded-2xl border border-emerald-400/18 bg-emerald-400/10 p-4 text-sm text-emerald-50">
                  <div className="flex items-center gap-2 font-semibold">
                    <CheckCircle2 className="h-4 w-4" />
                    Focus Mode is on
                  </div>
                  <p className="mt-2 text-emerald-100/90">
                    Full ranking, assumptions, and deeper analysis are still available, but hidden until you switch to Full System View.
                  </p>
                </div>
              )}
            </section>

            {!focusMode && (
              <>
                <section className="rounded-[32px] border border-white/10 bg-slate-950/62 p-6 shadow-[0_24px_90px_-44px_rgba(3,10,28,0.82)] backdrop-blur-xl">
                  <h3 className="text-2xl font-semibold text-white">Priority ranking (1–9)</h3>
                  <p className="mt-2 text-sm leading-7 text-slate-400">
                    Lightweight explainability, all segments visible, with confidence notes for why each rank is trusted.
                  </p>

                  <div className="mt-5 space-y-3">
                    {result.priorities.map((priority) => (
                      <div key={priority.key} className="rounded-2xl border border-white/10 bg-white/5 p-4">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="inline-flex h-8 w-8 items-center justify-center rounded-full bg-white text-sm font-bold text-slate-950">
                            {priority.rank}
                          </span>
                          <p className="font-semibold text-white">{priority.label}</p>
                          <span className={`rounded-full px-2 py-1 text-xs font-medium ${objectiveTone(priority.objective)}`}>
                            {priority.objective}
                          </span>
                          <span className="rounded-full border border-white/10 bg-white/6 px-2 py-1 text-xs font-medium text-slate-200">
                            Score {priority.priorityScore}
                          </span>
                          <span className="rounded-full border border-white/10 bg-white/6 px-2 py-1 text-xs font-medium text-slate-200">
                            +{priority.beatsNextBy.toFixed(1)} vs next
                          </span>
                        </div>

                        <p className="mt-3 text-sm leading-7 text-slate-300">{priority.reason}</p>

                        <div className="mt-3 flex flex-wrap gap-2 text-[11px]">
                          <span className="rounded-full border border-white/10 bg-white/6 px-2 py-1 text-slate-200">
                            Upside {priority.drivers.revenueUpside}
                          </span>
                          <span className="rounded-full border border-white/10 bg-white/6 px-2 py-1 text-slate-200">
                            Urgency {priority.drivers.urgency}
                          </span>
                          <span className="rounded-full border border-white/10 bg-white/6 px-2 py-1 text-slate-200">
                            Ease {priority.drivers.ease}
                          </span>
                          <span className="rounded-full border border-white/10 bg-white/6 px-2 py-1 text-slate-200">
                            Response {priority.drivers.likelyResponse}
                          </span>
                          <span className="rounded-full border border-white/10 bg-white/6 px-2 py-1 text-slate-200">
                            Strategic {priority.drivers.strategicImportance}
                          </span>
                        </div>

                        <details className="mt-3 rounded-xl border border-white/10 bg-slate-950/72 p-3 text-xs text-slate-400">
                          <summary className="cursor-pointer font-medium text-slate-200">Why this rank is trusted</summary>
                          <p className="mt-2">{priority.confidenceNote}</p>
                          <p className="mt-1">
                            Most influential inputs: revenue upside {priority.drivers.revenueUpside}, urgency {priority.drivers.urgency}, and expected response {priority.drivers.likelyResponse}.
                          </p>
                        </details>
                      </div>
                    ))}
                  </div>
                </section>

                <section className="rounded-[32px] border border-white/10 bg-slate-950/62 p-6 shadow-[0_24px_90px_-44px_rgba(3,10,28,0.82)] backdrop-blur-xl">
                  <h3 className="text-2xl font-semibold text-white">Data understanding</h3>
                  <div className="mt-5 grid gap-4 lg:grid-cols-2">
                    <div className="rounded-[24px] border border-white/10 bg-white/5 p-4">
                      <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-slate-500">Detected columns</p>
                      <p className="mt-3 text-sm leading-7 text-slate-300">{result.quality.detectedColumns.join(", ")}</p>

                      <p className="mt-5 text-[11px] font-semibold uppercase tracking-[0.18em] text-slate-500">Inferred mapping</p>
                      <ul className="mt-3 space-y-2 text-sm text-slate-300">
                        {Object.entries(result.quality.mapping).map(([key, value]) => (
                          <li key={key}>
                            <span className="font-medium text-white">{key}</span>: {value ?? "—"}
                          </li>
                        ))}
                      </ul>
                    </div>

                    <div className="rounded-[24px] border border-white/10 bg-white/5 p-4">
                      <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-slate-500">Assumptions</p>
                      <ul className="mt-3 space-y-2 text-sm leading-7 text-slate-300">
                        {result.quality.assumptions.map((item) => (
                          <li key={item}>• {item}</li>
                        ))}
                      </ul>

                      <p className="mt-5 text-[11px] font-semibold uppercase tracking-[0.18em] text-slate-500">Caveats / limitations</p>
                      <ul className="mt-3 space-y-2 text-sm leading-7 text-slate-300">
                        {result.quality.caveats.length ? (
                          result.quality.caveats.map((item) => <li key={item}>• {item}</li>)
                        ) : (
                          <li>• No major caveats detected.</li>
                        )}
                      </ul>

                      <p className="mt-5 text-[11px] font-semibold uppercase tracking-[0.18em] text-slate-500">Recommendations</p>
                      <ul className="mt-3 space-y-2 text-sm leading-7 text-slate-300">
                        {(result.quality.recommendations ?? []).length ? (
                          (result.quality.recommendations ?? []).map((item) => <li key={item}>• {item}</li>)
                        ) : (
                          <li>• Add customer_id, order_date, and revenue fields for stronger prioritization confidence.</li>
                        )}
                      </ul>
                    </div>
                  </div>
                </section>
              </>
            )}
          </div>
        )}
      </div>

      <GuidedDemoOverlay
        active={guidedDemoActive}
        stepTitle={activeDemoStep?.title ?? "Guided demo"}
        message={activeDemoStep?.message ?? ""}
        currentStep={guidedDemoStep ?? 0}
        totalSteps={GUIDED_DEMO_STEPS.length}
        onStop={stopGuidedDemo}
      />
    </main>
  );
}

function MetricCard({ label, value, caption }: { label: string; value: string; caption: string }) {
  return (
    <div className="rounded-[24px] border border-white/10 bg-white/5 p-4">
      <p className="text-[11px] font-semibold uppercase tracking-[0.2em] text-slate-500">{label}</p>
      <p className="mt-2 text-lg font-semibold text-white">{value}</p>
      <p className="mt-2 text-sm leading-6 text-slate-400">{caption}</p>
    </div>
  );
}

function MetricPill({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-2xl border border-white/10 bg-white/6 p-3">
      <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-slate-500">{label}</p>
      <p className="mt-2 text-sm font-medium leading-6 text-white">{value}</p>
    </div>
  );
}

function ActionBullet({ title, detail }: { title: string; detail: string }) {
  return (
    <div className="flex items-start gap-3 rounded-2xl border border-white/10 bg-white/5 p-3">
      <div className="mt-0.5 rounded-full bg-cyan-400/12 p-1.5 text-cyan-200">
        <Radar className="h-3.5 w-3.5" />
      </div>
      <div>
        <div className="flex items-center gap-2 text-white">
          <span className="font-medium">{title}</span>
          <ArrowRight className="h-3.5 w-3.5 text-slate-500" />
        </div>
        <p className="mt-1 text-sm leading-6 text-slate-400">{detail}</p>
      </div>
    </div>
  );
}
