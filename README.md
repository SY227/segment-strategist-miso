# Segment Strategist (Prototype)

A polished, agentic customer segmentation prototype built with **Next.js + TypeScript + Tailwind CSS**.

This product demonstrates a full operator workflow:

1. **Analysis Agent** — Understands data, infers schema, scores confidence, and sets assumptions.
2. **Grid Agent** — Builds a full **Recency × Frequency** 9-grid and overlays **Monetary intensity**.
3. **Strategy Agent** — Prioritizes all 9 segment actions and generates a practical action plan (Gemini-enhanced when configured).

## Product Positioning

Segment Strategist is not a generic analytics dashboard. It is an AI-native decision support interface focused on:

- fast ingestion (business context + file)
- clear segmentation
- explicit priority ranking
- practical weekly/monthly execution moves

## Tech Stack

- Next.js 16 (App Router)
- TypeScript
- Tailwind CSS
- PapaParse (CSV parsing)
- read-excel-file (XLSX parsing)
- xlsx (XLS compatibility parsing)
- Lucide icons
- Gemini 2.5 Flash-Lite API (server-side Route Handler integration)

## Key Features

- Premium landing/app shell with Goldman Sachs-inspired deep navy + slate palette
- Business context input + CSV/XLSX/XLS upload
- **Prominent “Try Demo Case”** button with bundled realistic dataset
- Agentic progress UI with sequential status states
- Executive "Where to focus now" board (biggest upside, biggest risk, fastest win, weekly KPI)
- Top-3 move cards with objective, reason, primary channel, urgency, and KPI
- Data understanding + assumptions + caveats
- Clickable 9-grid segmentation matrix
- Segment detail cards with action, channels, KPI, offer intensity, and time horizon
- 1→9 priority ranking with lightweight explainability (driver chips + confidence notes)
- Campaign-ready play cards for immediate execution
- Repeat-use layer via localStorage baseline + “Since last run” movement summary
- Strategic action plan (this week / this month / channels / offers / experiments)
- Gemini-backed strategy refinement with deterministic fallback when API key is unavailable

## Gemini Data Analyst Layer

In addition to the strategy agent, the app includes a Gemini-powered dataset interpretation route:

- `src/app/api/data-analyst/route.ts`

It enriches assumptions, limitations, and recommendations based on available columns and sample rows.
If Gemini is unavailable, deterministic logic is still used so the app remains reliable.

## Gemini Integration (2.5 Flash-Lite)

The Strategy Agent calls Gemini from a server route:

- `src/app/api/agent-strategy/route.ts`

Model defaults to:

- `gemini-2.5-flash-lite`

Set your API key in `.env.local`:

```bash
GEMINI_API_KEY=your_key_here
GEMINI_MODEL=gemini-2.5-flash-lite
```

If no API key is set, the app still works end-to-end using deterministic strategy output.

## Demo Dataset

Bundled at:

- `public/demo/demo_customer_transactions.csv`

This is a realistic generated transaction dataset (1,099 rows) with fields like:

- `customer_id`
- `order_id`
- `order_date`
- `revenue`
- `channel`, `region`, `product_category`

## Supported Upload Columns (Flexible)

The parser infers common variants of:

- customer identifier (e.g., `customer_id`, `client_id`, `email`)
- order identifier (e.g., `order_id`, `transaction_id`)
- order date (e.g., `order_date`, `purchase_date`)
- revenue (e.g., `revenue`, `amount`, `total_spent`)
- order count (e.g., `order_count`, `frequency`)

If columns are missing, the app still runs with transparent assumptions and confidence adjustments.
The parser is intentionally permissive: recommended columns are shown, but any tabular dataset is accepted and interpreted with best-effort fallbacks.

## Architecture (High-level)

- `src/lib/dataParser.ts`
  - CSV/XLSX parsing
  - schema inference
  - confidence/caveat generation
- `src/lib/segmentation.ts`
  - aggregation + quantile bucketing
  - 9-grid cell generation
  - priority scoring + explainability drivers
  - campaign-ready action play generation
- `src/components/AgentProgress.tsx`
  - productized 3-agent workflow state
- `src/components/SegmentationMatrix.tsx`
  - clickable 3x3 matrix UI
- `src/app/page.tsx`
  - full app flow + orchestration

## Deployment

Deployment-ready for Vercel as-is.

## Notes

- For production, pin/monitor dependency updates and apply your org’s security policy.

## Local Run and Stress Test

Development:

```bash
npm run dev
```

Open <http://localhost:3000>.

Production preview:

```bash
npm run build
npm run start -- --port 3002
```

Open <http://127.0.0.1:3002>.

Stress demo against preview:

```bash
BASE_URL=http://127.0.0.1:3002 npm run stress:demo
```

The stress harness also accepts a `BASE_URL` override if you want to target a different local port.

