import type { SegmentationResult } from "@/types/segmentation";

export const runtime = "nodejs";

const GEMINI_TIMEOUT_MS = 12_000;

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

const safeArray = (value: unknown, max = 6): string[] => {
  if (!Array.isArray(value)) return [];
  return value
    .map((item) => String(item ?? "").trim())
    .filter(Boolean)
    .slice(0, max);
};

const parseJsonLoose = (text: string): Record<string, unknown> | null => {
  const trimmed = text.trim();
  if (!trimmed) return null;

  try {
    return JSON.parse(trimmed);
  } catch {
    const start = trimmed.indexOf("{");
    const end = trimmed.lastIndexOf("}");
    if (start === -1 || end === -1 || end <= start) return null;
    try {
      return JSON.parse(trimmed.slice(start, end + 1));
    } catch {
      return null;
    }
  }
};

const compactInput = (result: SegmentationResult) => ({
  businessContext: result.businessContext,
  summary: result.summary,
  quality: {
    confidenceScore: result.quality.confidenceScore,
    assumptions: result.quality.assumptions,
    caveats: result.quality.caveats,
  },
  cells: result.cells.map((cell) => ({
    key: cell.key,
    label: cell.label,
    recency: cell.recency,
    frequency: cell.frequency,
    objective: cell.objective,
    customerCount: cell.customerCount,
    revenueShare: Number(cell.revenueShare.toFixed(4)),
    action: cell.action,
  })),
  priorities: result.priorities,
  campaignPlays: result.campaignPlays,
  actionPlan: result.actionPlan,
});

const buildPrompt = (result: SegmentationResult) => {
  const payload = compactInput(result);

  return `You are the Strategy Agent for a customer segmentation product used by operators.

Rewrite and tighten the strategy output for executive clarity.
Constraints:
- Practical and concise.
- No fluff.
- Keep recommendations realistic for a lean growth/CRM team.
- Preserve logic from supplied segmentation.
- Return STRICT JSON only with this exact schema:
{
  "executiveNarrative": string,
  "topMoves": string[3],
  "priorityReasons": [{"key": string, "reason": string}],
  "weekActions": string[],
  "monthActions": string[],
  "channels": string[],
  "offerIntensity": string[],
  "experiments": string[]
}

Data:
${JSON.stringify(payload)}
`;
};

async function callGemini(model: string, apiKey: string, prompt: string) {
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${apiKey}`;

  const controller = new AbortController();
  let didTimeout = false;
  const timerId = setTimeout(() => {
    didTimeout = true;
    controller.abort();
  }, GEMINI_TIMEOUT_MS);

  try {
    const response = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      signal: controller.signal,
      body: JSON.stringify({
        contents: [{ parts: [{ text: prompt }] }],
        generationConfig: {
          temperature: 0.3,
          topP: 0.9,
          maxOutputTokens: 1800,
          responseMimeType: "application/json",
        },
      }),
    });

    if (!response.ok) {
      const body = await response.text();
      throw new Error(`Gemini request failed (${response.status}): ${body.slice(0, 240)}`);
    }

    const data = (await response.json()) as {
      candidates?: Array<{
        content?: {
          parts?: Array<{ text?: string }>;
        };
      }>;
    };

    return data.candidates?.[0]?.content?.parts?.map((part) => part.text ?? "").join("\n") ?? "";
  } catch (error) {
    if (didTimeout) {
      throw new Error(`Gemini strategy request timed out after ${Math.round(GEMINI_TIMEOUT_MS / 1000)} seconds.`);
    }
    throw error;
  } finally {
    clearTimeout(timerId);
  }
}

export async function POST(request: Request) {
  try {
    const body = (await request.json()) as { result?: SegmentationResult };
    if (!body?.result) {
      return Response.json({ ok: false, error: "Missing segmentation result payload." }, { status: 400 });
    }

    const model = process.env.GEMINI_MODEL ?? "gemini-2.5-flash-lite";
    const apiKey = process.env.GEMINI_API_KEY;

    if (!apiKey) {
      return Response.json({
        ok: true,
        fallback: true,
        model,
        message: "GEMINI_API_KEY not set. Using deterministic strategy output.",
      });
    }

    const prompt = buildPrompt(body.result);
    const raw = await callGemini(model, apiKey, prompt);
    const parsed = parseJsonLoose(raw);

    if (!parsed) {
      return Response.json({
        ok: true,
        fallback: true,
        model,
        message: "Gemini response parse failed. Using deterministic strategy output.",
      });
    }

    const enhancement: StrategyEnhancement = {
      executiveNarrative:
        typeof parsed.executiveNarrative === "string" ? parsed.executiveNarrative.trim().slice(0, 500) : undefined,
      topMoves: safeArray(parsed.topMoves, 3),
      priorityReasons: Array.isArray(parsed.priorityReasons)
        ? parsed.priorityReasons
            .map((entry) => ({
              key: String((entry as { key?: string }).key ?? "").trim(),
              reason: String((entry as { reason?: string }).reason ?? "").trim(),
            }))
            .filter((entry) => entry.key && entry.reason)
        : [],
      weekActions: safeArray(parsed.weekActions, 6),
      monthActions: safeArray(parsed.monthActions, 8),
      channels: safeArray(parsed.channels, 8),
      offerIntensity: safeArray(parsed.offerIntensity, 8),
      experiments: safeArray(parsed.experiments, 8),
    };

    return Response.json({
      ok: true,
      fallback: false,
      model,
      enhancement,
    });
  } catch (error) {
    return Response.json(
      {
        ok: false,
        fallback: true,
        error: error instanceof Error ? error.message : "Unknown strategy API error.",
      },
      { status: 500 },
    );
  }
}
