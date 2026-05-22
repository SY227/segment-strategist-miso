import type { DataQuality } from "@/types/segmentation";

export const runtime = "nodejs";

const GEMINI_TIMEOUT_MS = 12_000;

interface DataAnalystRequest {
  businessContext?: string;
  quality?: DataQuality;
  sampleRows?: Array<Record<string, unknown>>;
}

interface AnalystInterpretation {
  modelApproach?: string;
  assumptions?: string[];
  limitations?: string[];
  recommendations?: string[];
}

const cleanList = (value: unknown, max = 5): string[] => {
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

const compact = (payload: DataAnalystRequest) => ({
  businessContext: payload.businessContext ?? "",
  quality: {
    confidenceScore: payload.quality?.confidenceScore,
    detectedColumns: payload.quality?.detectedColumns,
    mapping: payload.quality?.mapping,
    rowCount: payload.quality?.rowCount,
    validDateRate: payload.quality?.validDateRate,
    validRevenueRate: payload.quality?.validRevenueRate,
  },
  sampleRows: (payload.sampleRows ?? []).slice(0, 6),
});

const promptFor = (payload: DataAnalystRequest) => {
  const input = compact(payload);
  return `You are a data analyst agent in a customer segmentation product.
Interpret this dataset and recommend the practical model approach.

Requirements:
- Work with available fields only.
- If key fields are missing, suggest pragmatic fallbacks.
- Keep output concise and operator-friendly.
- Include limitations and concrete user recommendations.
- Return STRICT JSON only with this exact shape:
{
  "modelApproach": string,
  "assumptions": string[],
  "limitations": string[],
  "recommendations": string[]
}

Dataset context:
${JSON.stringify(input)}
`;
};

async function callGemini(prompt: string, model: string, apiKey: string): Promise<string> {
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
          temperature: 0.2,
          topP: 0.9,
          maxOutputTokens: 1200,
          responseMimeType: "application/json",
        },
      }),
    });

    if (!response.ok) {
      const body = await response.text();
      throw new Error(`Gemini analyst request failed (${response.status}): ${body.slice(0, 240)}`);
    }

    const data = (await response.json()) as {
      candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
    };

    return data.candidates?.[0]?.content?.parts?.map((part) => part.text ?? "").join("\n") ?? "";
  } catch (error) {
    if (didTimeout) {
      throw new Error(`Gemini analyst request timed out after ${Math.round(GEMINI_TIMEOUT_MS / 1000)} seconds.`);
    }
    throw error;
  } finally {
    clearTimeout(timerId);
  }
}

export async function POST(request: Request) {
  try {
    const body = (await request.json()) as DataAnalystRequest;

    const model = process.env.GEMINI_MODEL ?? "gemini-2.5-flash-lite";
    const apiKey = process.env.GEMINI_API_KEY;

    if (!apiKey) {
      return Response.json({
        ok: true,
        fallback: true,
        model,
        message: "GEMINI_API_KEY not set. Using deterministic analyst interpretation.",
      });
    }

    const prompt = promptFor(body);
    const raw = await callGemini(prompt, model, apiKey);
    const parsed = parseJsonLoose(raw);

    if (!parsed) {
      return Response.json({
        ok: true,
        fallback: true,
        model,
        message: "Gemini analyst parse failed. Using deterministic analyst interpretation.",
      });
    }

    const interpretation: AnalystInterpretation = {
      modelApproach:
        typeof parsed.modelApproach === "string" ? parsed.modelApproach.trim().slice(0, 220) : undefined,
      assumptions: cleanList(parsed.assumptions),
      limitations: cleanList(parsed.limitations),
      recommendations: cleanList(parsed.recommendations),
    };

    return Response.json({
      ok: true,
      fallback: false,
      model,
      interpretation,
    });
  } catch (error) {
    return Response.json(
      {
        ok: false,
        fallback: true,
        error: error instanceof Error ? error.message : "Unknown analyst API error.",
      },
      { status: 500 },
    );
  }
}
