"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import type { PointerEvent as ReactPointerEvent } from "react";
import {
  SEGMENT_MAP_STATUS_META,
  type SegmentMapDataset,
  type SegmentMapNode,
} from "@/lib/segmentMapMockData";
import {
  createSimulationNodes,
  drawSimulation,
  findNodeAtPoint,
  stepSimulation,
  syncSimulationMetadata,
  type SimulationNode,
} from "@/lib/segmentMapSimulation";

interface LivingSegmentMapProps {
  dataset: SegmentMapDataset;
  selectedSegmentKey?: string;
  highlightedIds?: string[];
  onSelectSegment?: (segmentKey: string) => void;
}

interface HoverState {
  id: string;
  x: number;
  y: number;
}

function formatCurrencyCompact(value: number) {
  if (!Number.isFinite(value)) return "Preview";
  if (Math.abs(value) >= 1_000_000) return `$${(value / 1_000_000).toFixed(2)}M`;
  if (Math.abs(value) >= 1_000) return `$${(value / 1_000).toFixed(0)}K`;
  return `$${Math.round(value).toLocaleString()}`;
}

function urgencyLabel(value: number) {
  if (value >= 0.88) return "Very high";
  if (value >= 0.68) return "High";
  if (value >= 0.48) return "Medium";
  return "Low";
}

export function LivingSegmentMap({
  dataset,
  selectedSegmentKey,
  highlightedIds = [],
  onSelectSegment,
}: LivingSegmentMapProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const animationRef = useRef<number | null>(null);
  const lastFrameRef = useRef<number>(0);
  const nodesRef = useRef<SimulationNode[]>([]);
  const [hovered, setHovered] = useState<HoverState | null>(null);
  const [size, setSize] = useState({ width: 954, height: 520, dpr: 1 });

  const nodeIndex = useMemo(() => new Map(dataset.nodes.map((node) => [node.id, node])), [dataset.nodes]);
  const hoveredNode = hovered ? nodeIndex.get(hovered.id) : undefined;
  const selectedNodeId = selectedSegmentKey ?? dataset.suggestedSegmentKey;

  useEffect(() => {
    const element = containerRef.current;
    if (!element) return;

    const measure = () => {
      const rect = element.getBoundingClientRect();
      setSize({
        width: rect.width,
        height: rect.height,
        dpr: window.devicePixelRatio || 1,
      });
    };

    measure();

    const observer = new ResizeObserver(() => {
      measure();
    });

    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    try {
      if (!size.width || !size.height) return;
      nodesRef.current = createSimulationNodes(dataset, size);
      containerRef.current?.removeAttribute("data-pond-error");
    } catch (error) {
      const message = error instanceof Error ? error.message : "Failed to create pond nodes.";
      containerRef.current?.setAttribute("data-pond-error", message);
      console.error("Pond node creation error:", error);
    }
  }, [dataset, size]);

  useEffect(() => {
    if (!nodesRef.current.length) return;
    syncSimulationMetadata(nodesRef.current, dataset);
  }, [dataset]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || !size.width || !size.height) return;

    canvas.width = Math.round(size.width * size.dpr);
    canvas.height = Math.round(size.height * size.dpr);
    canvas.style.width = `${size.width}px`;
    canvas.style.height = `${size.height}px`;

    const context = canvas.getContext("2d");
    if (!context) return;

    const render = (now: number) => {
      const delta = lastFrameRef.current ? now - lastFrameRef.current : 16.666;
      lastFrameRef.current = now;

      try {
        context.setTransform(size.dpr, 0, 0, size.dpr, 0, 0);
        stepSimulation(nodesRef.current, dataset, size, delta, now);
        drawSimulation(context, nodesRef.current, dataset, size, now, selectedNodeId, hovered?.id, highlightedIds);
        containerRef.current?.removeAttribute("data-pond-error");
      } catch (error) {
        const message = error instanceof Error ? error.message : "Failed to render pond canvas.";
        containerRef.current?.setAttribute("data-pond-error", message);
        console.error("Pond render error:", error);
        return;
      }
      animationRef.current = window.requestAnimationFrame(render);
    };

    render(performance.now());

    return () => {
      if (animationRef.current) window.cancelAnimationFrame(animationRef.current);
      animationRef.current = null;
      lastFrameRef.current = 0;
    };
  }, [dataset, highlightedIds, hovered?.id, selectedNodeId, size]);

  function getPointer(event: ReactPointerEvent<HTMLDivElement>) {
    const rect = event.currentTarget.getBoundingClientRect();
    return {
      x: event.clientX - rect.left,
      y: event.clientY - rect.top,
    };
  }

  function handlePointerMove(event: ReactPointerEvent<HTMLDivElement>) {
    const point = getPointer(event);
    const hit = findNodeAtPoint(nodesRef.current, point.x, point.y);

    if (!hit) {
      setHovered(null);
      event.currentTarget.style.cursor = "default";
      return;
    }

    event.currentTarget.style.cursor = "pointer";
    setHovered((current) => {
      if (current?.id === hit.id && Math.abs(current.x - point.x) < 2 && Math.abs(current.y - point.y) < 2) {
        return current;
      }

      return {
        id: hit.id,
        x: point.x,
        y: point.y,
      };
    });
  }

  function handleClick(event: ReactPointerEvent<HTMLDivElement>) {
    const point = getPointer(event);
    const hit = findNodeAtPoint(nodesRef.current, point.x, point.y);
    if (!hit?.segmentKey || !onSelectSegment) return;
    onSelectSegment(hit.segmentKey);
  }

  return (
    <div
      ref={containerRef}
      className="relative h-[520px] w-full overflow-hidden rounded-[30px]"
      onPointerLeave={() => setHovered(null)}
      onPointerMove={handlePointerMove}
      onPointerDown={handleClick}
    >
      <canvas ref={canvasRef} className="absolute inset-0 h-full w-full" />

      <div className="pointer-events-none absolute inset-x-0 top-0 z-10 px-5 pt-4">
        <div className="flex items-center justify-between gap-3 text-[11px] uppercase tracking-[0.34em] text-slate-400/80">
          <span>{dataset.mode === "live" ? "Living RFM Map" : "Preview Living RFM Map"}</span>
          <span>One pond, real meaning</span>
        </div>
        <div className="mt-1 text-[10px] text-slate-500/95">
          X = Frequency, Y = Recency, size/body hue = Monetary, pulse = urgency, glow/badge = strategy pressure.
        </div>
      </div>

      {hoveredNode && hovered && <MapTooltip hovered={hovered} node={hoveredNode} width={size.width} />}
    </div>
  );
}

function MapTooltip({ hovered, node, width }: { hovered: HoverState; node: SegmentMapNode; width: number }) {
  return (
    <div
      className="pointer-events-none absolute z-20 max-w-[320px] rounded-2xl border border-white/10 bg-slate-950/90 px-4 py-4 text-left shadow-2xl shadow-cyan-950/30 backdrop-blur-xl"
      style={{
        left: Math.min(hovered.x + 18, Math.max(20, width - 340)),
        top: Math.max(20, hovered.y - 110),
      }}
    >
      <div className="flex items-start justify-between gap-3">
        <div>
          <div className="text-[10px] uppercase tracking-[0.28em] text-slate-500">{node.recency} × {node.frequency}</div>
          <div className="mt-1 text-sm font-semibold text-slate-100">{node.label}</div>
        </div>
        <span className={`rounded-full border px-2 py-1 text-[10px] font-semibold uppercase tracking-[0.18em] ${SEGMENT_MAP_STATUS_META[node.status].badgeClass}`}>
          {SEGMENT_MAP_STATUS_META[node.status].label}
        </span>
      </div>

      <p className="mt-3 text-xs leading-5 text-slate-300">{node.narrative}</p>

      <div className="mt-3 grid gap-2 text-xs text-slate-300 sm:grid-cols-2">
        <InfoLine label="Customers" value={node.customerCount.toLocaleString()} />
        <InfoLine label="Revenue opportunity" value={`${formatCurrencyCompact(node.revenueOpportunity)} • ${Math.round(node.revenueShare * 100)}% share`} />
        <InfoLine label="Urgency" value={urgencyLabel(node.urgency)} />
        <InfoLine label="Confidence" value={`${Math.round(node.confidence * 100)}%`} />
        <InfoLine label="Channel" value={node.channels.join(" + ")} />
        <InfoLine label="KPI" value={node.kpi} />
      </div>

      <div className="mt-3 rounded-xl border border-white/8 bg-white/5 px-3 py-2">
        <div className="text-[10px] uppercase tracking-[0.22em] text-slate-500">Recommended action</div>
        <div className="mt-1 text-xs leading-5 text-slate-200">{node.action}</div>
      </div>

      <div className="mt-3">
        <div className="text-[10px] uppercase tracking-[0.22em] text-slate-500">Migration path</div>
        <ul className="mt-1 space-y-1 text-xs leading-5 text-slate-300">
          {node.migrationPath.map((path) => (
            <li key={path}>• {path}</li>
          ))}
        </ul>
      </div>
    </div>
  );
}

function InfoLine({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <div className="text-[10px] uppercase tracking-[0.2em] text-slate-500">{label}</div>
      <div className="mt-1 text-xs leading-5 text-slate-200">{value}</div>
    </div>
  );
}
