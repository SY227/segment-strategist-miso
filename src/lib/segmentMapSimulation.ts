import {
  SEGMENT_MAP_STATUS_META,
  type SegmentMapCluster,
  type SegmentMapDataset,
  type SegmentMapNode,
} from "@/lib/segmentMapMockData";

export interface SimulationBounds {
  width: number;
  height: number;
}

export interface SimulationNode extends SegmentMapNode {
  x: number;
  y: number;
  vx: number;
  vy: number;
  heading: number;
  sizePx: number;
  drift: number;
  shimmer: number;
  phase: number;
  speed: number;
  anchorX: number;
  anchorY: number;
  orbitRadiusX: number;
  orbitRadiusY: number;
  particleCount: number;
}

function clamp(value: number, min: number, max: number) {
  return Math.min(max, Math.max(min, value));
}

function mulberry32(seed: number) {
  return function next() {
    let t = (seed += 0x6d2b79f5);
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function lerpAngle(from: number, to: number, alpha: number) {
  const diff = Math.atan2(Math.sin(to - from), Math.cos(to - from));
  return from + diff * alpha;
}

function sizePxFromWeight(sizeWeight: number) {
  return 12 + Math.pow(sizeWeight, 0.93) * 0.43;
}

function blendHex(from: string, to: string, alpha: number) {
  const safeAlpha = clamp(alpha, 0, 1);
  const normalize = (value: string) => {
    const hex = value.replace("#", "");
    return hex.length === 3 ? hex.split("").map((char) => char + char).join("") : hex;
  };

  const left = normalize(from);
  const right = normalize(to);
  const mix = (start: number, end: number) => Math.round(start + (end - start) * safeAlpha);
  const toHex = (value: number) => value.toString(16).padStart(2, "0");

  const red = mix(Number.parseInt(left.slice(0, 2), 16), Number.parseInt(right.slice(0, 2), 16));
  const green = mix(Number.parseInt(left.slice(2, 4), 16), Number.parseInt(right.slice(2, 4), 16));
  const blue = mix(Number.parseInt(left.slice(4, 6), 16), Number.parseInt(right.slice(4, 6), 16));

  return `#${toHex(red)}${toHex(green)}${toHex(blue)}`;
}

function monetaryColorForNode(node: SimulationNode) {
  const normalized = clamp(Math.pow(node.revenueShare / 0.2, 0.58), 0, 1);
  if (normalized < 0.33) {
    return blendHex("#67e8f9", "#34d399", normalized / 0.33);
  }
  if (normalized < 0.66) {
    return blendHex("#34d399", "#fbbf24", (normalized - 0.33) / 0.33);
  }
  return blendHex("#fbbf24", "#d946ef", (normalized - 0.66) / 0.34);
}

function clusterGeometry(cluster: SegmentMapCluster, bounds: SimulationBounds) {
  return {
    ...cluster,
    xPx: cluster.x * bounds.width,
    yPx: cluster.y * bounds.height,
    widthPx: cluster.width * bounds.width,
    heightPx: cluster.height * bounds.height,
  };
}

function toClusterMap(dataset: SegmentMapDataset, bounds: SimulationBounds) {
  return new Map(dataset.clusters.map((cluster) => [cluster.key, clusterGeometry(cluster, bounds)]));
}

export function createSimulationNodes(dataset: SegmentMapDataset, bounds: SimulationBounds): SimulationNode[] {
  const random = mulberry32(dataset.mode === "live" ? 420621 : 230521);
  const clusterMap = toClusterMap(dataset, bounds);

  return dataset.nodes.map((node) => {
    const cluster = clusterMap.get(node.cluster);
    const anchorX = cluster?.xPx ?? bounds.width * 0.5;
    const anchorY = cluster?.yPx ?? bounds.height * 0.5;
    const orbitRadiusX = Math.max(18, (cluster?.widthPx ?? bounds.width * 0.24) * (0.16 + node.urgency * 0.08));
    const orbitRadiusY = Math.max(16, (cluster?.heightPx ?? bounds.height * 0.24) * (0.14 + node.urgency * 0.07));
    const phase = random() * Math.PI * 2;
    const sizePx = sizePxFromWeight(node.sizeWeight);

    return {
      ...node,
      x: anchorX + Math.cos(phase) * orbitRadiusX * 0.62,
      y: anchorY + Math.sin(phase) * orbitRadiusY * 0.62,
      vx: 0,
      vy: 0,
      heading: phase,
      sizePx,
      drift: random() * Math.PI * 2,
      shimmer: random() * Math.PI * 2,
      phase,
      speed: 0.012 + node.urgency * 0.022,
      anchorX,
      anchorY,
      orbitRadiusX,
      orbitRadiusY,
      particleCount: node.density,
    };
  });
}

export function syncSimulationMetadata(current: SimulationNode[], latest: SegmentMapDataset) {
  const nextById = new Map(latest.nodes.map((node) => [node.id, node]));

  current.forEach((node) => {
    const fresh = nextById.get(node.id);
    if (!fresh) return;

    node.kind = fresh.kind;
    node.cluster = fresh.cluster;
    node.segmentKey = fresh.segmentKey;
    node.label = fresh.label;
    node.shortLabel = fresh.shortLabel;
    node.recency = fresh.recency;
    node.frequency = fresh.frequency;
    node.status = fresh.status;
    node.sizeWeight = fresh.sizeWeight;
    node.urgency = fresh.urgency;
    node.pulse = fresh.pulse;
    node.confidence = fresh.confidence;
    node.importance = fresh.importance;
    node.density = fresh.density;
    node.narrative = fresh.narrative;
    node.meta = fresh.meta;
    node.revenueShare = fresh.revenueShare;
    node.revenueOpportunity = fresh.revenueOpportunity;
    node.customerCount = fresh.customerCount;
    node.objective = fresh.objective;
    node.action = fresh.action;
    node.channels = fresh.channels;
    node.kpi = fresh.kpi;
    node.migrationPath = fresh.migrationPath;
    node.sizePx = sizePxFromWeight(fresh.sizeWeight);
    node.particleCount = fresh.density;
  });
}

export function stepSimulation(
  nodes: SimulationNode[],
  dataset: SegmentMapDataset,
  bounds: SimulationBounds,
  deltaMs: number,
  elapsedMs: number,
) {
  const clusterMap = toClusterMap(dataset, bounds);
  const dt = Math.min(deltaMs, 28) / 16.666;
  const margin = 28;

  nodes.forEach((node, index) => {
    const cluster = clusterMap.get(node.cluster);
    if (cluster) {
      node.anchorX = cluster.xPx;
      node.anchorY = cluster.yPx;
      node.orbitRadiusX = Math.max(18, cluster.widthPx * (0.16 + node.urgency * 0.08));
      node.orbitRadiusY = Math.max(16, cluster.heightPx * (0.14 + node.urgency * 0.07));
    }

    node.phase += node.speed * dt;

    const pondCurrentX = Math.sin(elapsedMs * 0.00042 + node.anchorY * 0.014 + node.shimmer) * (1.8 + node.urgency * 1.6);
    const pondCurrentY = Math.cos(elapsedMs * 0.00036 + node.anchorX * 0.012 + node.drift) * (1.2 + node.urgency * 1.1);
    const meanderX = Math.cos(node.phase * 0.67 + node.drift) * node.orbitRadiusX * 0.46;
    const meanderY = Math.sin(node.phase * 0.74 + node.shimmer) * node.orbitRadiusY * 0.42;

    const targetX =
      node.anchorX +
      Math.cos(node.phase + node.drift) * node.orbitRadiusX +
      meanderX +
      pondCurrentX;
    const targetY =
      node.anchorY +
      Math.sin(node.phase * 0.92 + node.drift) * node.orbitRadiusY +
      meanderY +
      pondCurrentY;

    let repelX = 0;
    let repelY = 0;

    nodes.forEach((other, otherIndex) => {
      if (index === otherIndex) return;
      const dx = node.x - other.x;
      const dy = node.y - other.y;
      const distance = Math.hypot(dx, dy) || 1;
      const minimum = node.sizePx * 0.8 + other.sizePx * 0.8;

      if (distance < minimum) {
        repelX += (dx / distance) * (minimum - distance) * 0.08;
        repelY += (dy / distance) * (minimum - distance) * 0.08;
      }
    });

    node.vx += ((targetX - node.x) * 0.019 + repelX) * dt;
    node.vy += ((targetY - node.y) * 0.019 + repelY) * dt;

    const maxSpeed = 0.7 + node.urgency * 1.1;
    const speed = Math.hypot(node.vx, node.vy) || 1;
    if (speed > maxSpeed) {
      node.vx = (node.vx / speed) * maxSpeed;
      node.vy = (node.vy / speed) * maxSpeed;
    }

    node.vx *= 0.92;
    node.vy *= 0.92;
    node.x += node.vx * dt;
    node.y += node.vy * dt;

    node.x = clamp(node.x, margin, bounds.width - margin);
    node.y = clamp(node.y, margin, bounds.height - margin);

    const nextHeading = Math.atan2(node.vy || 0.001, node.vx || 0.001);
    node.heading = lerpAngle(node.heading, nextHeading, 0.16);

    const decay = node.status === "risk" ? 0.006 : node.status === "review" ? 0.0075 : 0.01;
    node.pulse = Math.max(0.08, node.pulse - decay * dt);
    if (Math.sin(elapsedMs * 0.0012 + index * 1.37 + node.shimmer) > 0.994 - node.urgency * 0.03) {
      node.pulse = Math.min(1.15, node.pulse + 0.24 + node.urgency * 0.2);
    }
  });
}

export function findNodeAtPoint(nodes: SimulationNode[], x: number, y: number) {
  return [...nodes]
    .sort((left, right) => right.sizePx - left.sizePx)
    .find((node) => Math.hypot(node.x - x, node.y - y) <= node.sizePx + 10);
}

export function drawSimulation(
  context: CanvasRenderingContext2D,
  nodes: SimulationNode[],
  dataset: SegmentMapDataset,
  bounds: SimulationBounds,
  elapsedMs: number,
  selectedId?: string,
  hoveredId?: string,
  highlightedIds: string[] = [],
) {
  context.save();
  context.clearRect(0, 0, bounds.width, bounds.height);
  context.fillStyle = "rgba(4, 9, 22, 0.28)";
  context.fillRect(0, 0, bounds.width, bounds.height);

  drawRfmGrid(context, dataset.clusters, bounds, selectedId, highlightedIds);
  drawLinks(context, nodes, dataset, selectedId, highlightedIds);

  [...nodes]
    .sort((left, right) => left.sizePx - right.sizePx)
    .forEach((node) => drawNode(context, node, elapsedMs, node.id === selectedId, node.id === hoveredId, highlightedIds.includes(node.id)));

  context.restore();
}

function drawRfmGrid(
  context: CanvasRenderingContext2D,
  clusters: SegmentMapCluster[],
  bounds: SimulationBounds,
  selectedId?: string,
  highlightedIds: string[] = [],
) {
  const rowAccent: Record<SegmentMapCluster["recency"], string> = {
    Recent: "#2dd4bf",
    "Not Recent": "#7c83ff",
    Dormant: "#ff67d4",
  };

  context.save();
  const pondGradient = context.createRadialGradient(bounds.width * 0.5, bounds.height * 0.45, 0, bounds.width * 0.5, bounds.height * 0.5, bounds.width * 0.62);
  pondGradient.addColorStop(0, "rgba(18, 34, 64, 0.2)");
  pondGradient.addColorStop(0.55, "rgba(8, 16, 34, 0.14)");
  pondGradient.addColorStop(1, "rgba(0, 0, 0, 0)");
  context.fillStyle = pondGradient;
  context.beginPath();
  context.ellipse(bounds.width * 0.5, bounds.height * 0.5, bounds.width * 0.48, bounds.height * 0.4, 0, 0, Math.PI * 2);
  context.fill();

  const waterSheen = context.createLinearGradient(bounds.width * 0.12, bounds.height * 0.18, bounds.width * 0.82, bounds.height * 0.88);
  waterSheen.addColorStop(0, "rgba(255,255,255,0.05)");
  waterSheen.addColorStop(0.35, "rgba(255,255,255,0.015)");
  waterSheen.addColorStop(1, "rgba(255,255,255,0)");
  context.strokeStyle = waterSheen;
  context.lineWidth = 1.2;
  for (let i = 0; i < 4; i += 1) {
    const y = bounds.height * (0.24 + i * 0.16);
    context.beginPath();
    context.moveTo(bounds.width * 0.14, y);
    context.bezierCurveTo(bounds.width * 0.34, y - 20, bounds.width * 0.64, y + 14, bounds.width * 0.86, y - 8);
    context.stroke();
  }
  context.restore();

  const guideBands = [
    { x: bounds.width * 0.24, y: bounds.height * 0.5, rx: bounds.width * 0.12, ry: bounds.height * 0.36 },
    { x: bounds.width * 0.5, y: bounds.height * 0.5, rx: bounds.width * 0.11, ry: bounds.height * 0.38 },
    { x: bounds.width * 0.76, y: bounds.height * 0.5, rx: bounds.width * 0.12, ry: bounds.height * 0.36 },
    { x: bounds.width * 0.5, y: bounds.height * 0.24, rx: bounds.width * 0.38, ry: bounds.height * 0.11 },
    { x: bounds.width * 0.5, y: bounds.height * 0.5, rx: bounds.width * 0.4, ry: bounds.height * 0.11 },
    { x: bounds.width * 0.5, y: bounds.height * 0.76, rx: bounds.width * 0.38, ry: bounds.height * 0.11 },
  ];

  guideBands.forEach((band, index) => {
    const guide = context.createRadialGradient(band.x, band.y, 0, band.x, band.y, Math.max(band.rx, band.ry));
    guide.addColorStop(0, index < 3 ? "rgba(88, 230, 255, 0.045)" : "rgba(168, 139, 250, 0.038)");
    guide.addColorStop(1, "rgba(0, 0, 0, 0)");
    context.fillStyle = guide;
    context.beginPath();
    context.ellipse(band.x, band.y, band.rx, band.ry, 0, 0, Math.PI * 2);
    context.fill();
  });

  clusters.forEach((cluster) => {
    const { xPx, yPx, widthPx, heightPx } = clusterGeometry(cluster, bounds);
    const selected = selectedId === cluster.key;
    const highlighted = highlightedIds.includes(cluster.key);
    const accent = rowAccent[cluster.recency];

    const field = context.createRadialGradient(xPx, yPx, 0, xPx, yPx, Math.max(widthPx, heightPx) * (highlighted || selected ? 0.82 : 0.68));
    field.addColorStop(0, withAlpha(accent, highlighted ? 0.15 : selected ? 0.12 : 0.055));
    field.addColorStop(0.45, withAlpha(accent, highlighted || selected ? 0.055 : 0.025));
    field.addColorStop(1, "rgba(0, 0, 0, 0)");
    context.fillStyle = field;
    context.beginPath();
    context.ellipse(xPx, yPx, widthPx * 0.82, heightPx * 0.76, 0, 0, Math.PI * 2);
    context.fill();

  });

  context.save();
  context.fillStyle = "rgba(148, 163, 184, 0.92)";
  context.font = "600 11px Inter, system-ui, sans-serif";
  context.textAlign = "center";
  context.fillText("Frequency → low to high", bounds.width / 2, bounds.height - 18);
  context.fillText("Low", bounds.width * 0.2, bounds.height - 36);
  context.fillText("Medium", bounds.width * 0.5, bounds.height - 36);
  context.fillText("High", bounds.width * 0.8, bounds.height - 36);
  context.restore();

  context.save();
  context.fillStyle = "rgba(148, 163, 184, 0.92)";
  context.font = "600 11px Inter, system-ui, sans-serif";
  context.translate(20, bounds.height / 2);
  context.rotate(-Math.PI / 2);
  context.textAlign = "center";
  context.fillText("Recency → stale to recent", 0, 0);
  context.restore();

  context.save();
  context.fillStyle = "rgba(148, 163, 184, 0.76)";
  context.font = "600 10px Inter, system-ui, sans-serif";
  context.textAlign = "left";
  context.fillText("Recent", 32, bounds.height * 0.19);
  context.fillText("Cooling", 32, bounds.height * 0.5);
  context.fillText("Dormant", 32, bounds.height * 0.81);
  context.restore();
}

function drawLinks(
  context: CanvasRenderingContext2D,
  nodes: SimulationNode[],
  dataset: SegmentMapDataset,
  selectedId?: string,
  highlightedIds: string[] = [],
) {
  const nodeMap = new Map(nodes.map((node) => [node.id, node]));

  context.save();
  context.globalCompositeOperation = "lighter";

  dataset.links.forEach((link) => {
    const source = nodeMap.get(link.sourceId);
    const target = nodeMap.get(link.targetId);
    if (!source || !target) return;

    const selected = source.id === selectedId || target.id === selectedId;
    const highlighted = highlightedIds.includes(source.id) || highlightedIds.includes(target.id);
    const alpha = highlighted ? 0.28 : selected ? 0.2 : link.kind === "migration" ? 0.14 : 0.1;

    const angle = Math.atan2(target.y - source.y, target.x - source.x);
    const startX = source.x + Math.cos(angle) * (source.sizePx + 8);
    const startY = source.y + Math.sin(angle) * (source.sizePx + 8);
    const endX = target.x - Math.cos(angle) * (target.sizePx + 10);
    const endY = target.y - Math.sin(angle) * (target.sizePx + 10);

    const gradient = context.createLinearGradient(startX, startY, endX, endY);
    gradient.addColorStop(0, withAlpha(SEGMENT_MAP_STATUS_META[source.status].color, alpha));
    gradient.addColorStop(1, withAlpha(SEGMENT_MAP_STATUS_META[target.status].color, alpha * 0.92));

    context.strokeStyle = gradient;
    context.lineWidth = highlighted ? 2 : selected ? 1.6 : link.kind === "migration" ? 1.2 : 1;
    context.setLineDash(link.kind === "shared-driver" ? [5, 6] : []);
    context.beginPath();
    context.moveTo(startX, startY);
    context.lineTo(endX, endY);
    context.stroke();

    drawArrowHead(context, endX, endY, angle, highlighted ? 8 : 6, gradient as unknown as string);
  });

  context.restore();
}

function drawArrowHead(
  context: CanvasRenderingContext2D,
  x: number,
  y: number,
  angle: number,
  size: number,
  color: CanvasGradient | string,
) {
  context.save();
  context.translate(x, y);
  context.rotate(angle);
  context.fillStyle = color;
  context.beginPath();
  context.moveTo(0, 0);
  context.lineTo(-size, size * 0.45);
  context.lineTo(-size, -size * 0.45);
  context.closePath();
  context.fill();
  context.restore();
}

function drawNode(
  context: CanvasRenderingContext2D,
  node: SimulationNode,
  elapsedMs: number,
  selected: boolean,
  hovered: boolean,
  highlighted: boolean,
) {
  const meta = SEGMENT_MAP_STATUS_META[node.status];
  const glowRadius = node.sizePx * (2.05 + node.importance * 0.72 + node.confidence * 0.5 + (highlighted ? 0.35 : 0));
  const glow = context.createRadialGradient(node.x, node.y, 0, node.x, node.y, glowRadius);
  glow.addColorStop(0, withAlpha(meta.color, 0.22 + node.confidence * 0.08));
  glow.addColorStop(1, "rgba(0, 0, 0, 0)");

  context.save();
  context.globalCompositeOperation = "lighter";
  context.fillStyle = glow;
  context.beginPath();
  context.arc(node.x, node.y, glowRadius, 0, Math.PI * 2);
  context.fill();

  const monetaryColor = monetaryColorForNode(node);

  drawOrbitingParticles(context, node, elapsedMs, monetaryColor);
  drawTrail(context, node, monetaryColor);
  drawFishBody(context, node, elapsedMs, monetaryColor);
  drawNodeLabel(context, node, selected, hovered, highlighted);
  drawPulse(context, node, meta.color, selected || hovered || highlighted);

  if (selected || hovered || highlighted) {
    context.strokeStyle = withAlpha(meta.color, selected || highlighted ? 0.95 : 0.72);
    context.lineWidth = selected || highlighted ? 1.8 : 1.2;
    context.beginPath();
    context.arc(node.x, node.y, node.sizePx + 10 + node.pulse * 4, 0, Math.PI * 2);
    context.stroke();
  }

  context.restore();
}

function drawOrbitingParticles(context: CanvasRenderingContext2D, node: SimulationNode, elapsedMs: number, color: string) {
  for (let index = 0; index < node.particleCount; index += 1) {
    const angle = elapsedMs * (0.00045 + node.urgency * 0.00065) + index * ((Math.PI * 2) / node.particleCount) + node.shimmer;
    const radius = node.sizePx * 0.9 + 8 + (index % 3) * 3 + Math.sin(angle * 2 + node.drift) * 2;
    const x = node.x + Math.cos(angle) * radius;
    const y = node.y + Math.sin(angle * 1.08) * radius;
    const size = 1.3 + (index % 3) * 0.55;

    context.fillStyle = withAlpha(color, 0.28 + (index % 4) * 0.08);
    context.beginPath();
    context.arc(x, y, size, 0, Math.PI * 2);
    context.fill();
  }
}

function drawTrail(context: CanvasRenderingContext2D, node: SimulationNode, color: string) {
  const tailLength = node.sizePx * (2.6 + node.urgency * 0.8);
  const tailX = node.x - Math.cos(node.heading) * tailLength;
  const tailY = node.y - Math.sin(node.heading) * tailLength;

  const trail = context.createLinearGradient(node.x, node.y, tailX, tailY);
  trail.addColorStop(0, withAlpha(color, 0.42));
  trail.addColorStop(1, "rgba(0, 0, 0, 0)");

  context.strokeStyle = trail;
  context.lineWidth = Math.max(1.2, node.sizePx * 0.5);
  context.beginPath();
  context.moveTo(node.x, node.y);
  context.lineTo(tailX, tailY);
  context.stroke();
}

function drawFishBody(context: CanvasRenderingContext2D, node: SimulationNode, elapsedMs: number, monetaryColor: string) {
  const sway = Math.sin(elapsedMs * 0.005 + node.shimmer) * node.sizePx * 0.14;
  const bodyLength = node.sizePx * 2.25;
  const bodyWidth = node.sizePx * 0.95;

  context.save();
  context.translate(node.x, node.y);
  context.rotate(node.heading);

  const bodyGradient = context.createLinearGradient(-bodyLength * 0.9, 0, bodyLength * 0.9, 0);
  bodyGradient.addColorStop(0, withAlpha(monetaryColor, 0.2));
  bodyGradient.addColorStop(0.38, withAlpha(monetaryColor, 0.84));
  bodyGradient.addColorStop(0.82, withAlpha(blendHex(monetaryColor, "#fff7d6", 0.5), 0.96));
  bodyGradient.addColorStop(1, withAlpha("#ffffff", 0.98));

  context.fillStyle = bodyGradient;
  context.beginPath();
  context.moveTo(bodyLength * 0.95, 0);
  context.quadraticCurveTo(bodyLength * 0.1, -bodyWidth, -bodyLength * 0.82, sway);
  context.quadraticCurveTo(bodyLength * 0.08, bodyWidth, bodyLength * 0.95, 0);
  context.fill();

  context.strokeStyle = withAlpha("#ffffff", 0.24);
  context.lineWidth = 0.7;
  context.beginPath();
  context.moveTo(bodyLength * 0.06, -bodyWidth * 0.24);
  context.lineTo(bodyLength * 0.58, -bodyWidth * 0.08);
  context.stroke();

  context.fillStyle = withAlpha(blendHex(monetaryColor, "#ffffff", 0.08), 0.72);
  context.beginPath();
  context.moveTo(-bodyLength * 0.58, 0);
  context.lineTo(-bodyLength * 1.02, -bodyWidth * 0.68);
  context.lineTo(-bodyLength * 0.88, 0);
  context.lineTo(-bodyLength * 1.02, bodyWidth * 0.68);
  context.closePath();
  context.fill();

  context.fillStyle = withAlpha("#ffffff", 0.76);
  context.beginPath();
  context.arc(bodyLength * 0.54, -bodyWidth * 0.16, Math.max(0.75, node.sizePx * 0.1), 0, Math.PI * 2);
  context.fill();

  context.restore();
}

function roundedRectPath(
  context: CanvasRenderingContext2D,
  x: number,
  y: number,
  width: number,
  height: number,
  radius: number,
) {
  const r = Math.min(radius, width / 2, height / 2);
  context.beginPath();
  context.moveTo(x + r, y);
  context.lineTo(x + width - r, y);
  context.quadraticCurveTo(x + width, y, x + width, y + r);
  context.lineTo(x + width, y + height - r);
  context.quadraticCurveTo(x + width, y + height, x + width - r, y + height);
  context.lineTo(x + r, y + height);
  context.quadraticCurveTo(x, y + height, x, y + height - r);
  context.lineTo(x, y + r);
  context.quadraticCurveTo(x, y, x + r, y);
  context.closePath();
}

function drawNodeLabel(
  context: CanvasRenderingContext2D,
  node: SimulationNode,
  selected: boolean,
  hovered: boolean,
  highlighted: boolean,
) {
  const emphasized = selected || hovered || highlighted;
  const label = node.shortLabel || node.label;
  const subtitle = node.subtitle;
  const font = emphasized ? "700 12px Inter, system-ui, sans-serif" : "600 11px Inter, system-ui, sans-serif";
  const subtitleFont = emphasized ? "500 10px Inter, system-ui, sans-serif" : "500 9px Inter, system-ui, sans-serif";

  context.save();
  context.font = font;
  const textWidth = context.measureText(label).width;
  context.font = subtitleFont;
  const subtitleWidth = subtitle ? context.measureText(subtitle).width : 0;
  const paddingX = emphasized ? 10 : 8;
  const chipWidth = Math.max(textWidth, subtitleWidth) + paddingX * 2;
  const chipHeight = subtitle ? (emphasized ? 34 : 30) : emphasized ? 22 : 18;
  const textY = node.y - node.sizePx - (subtitle ? (emphasized ? 26 : 22) : emphasized ? 18 : 14);
  const chipX = node.x - chipWidth / 2;
  const chipY = textY - chipHeight / 2;

  context.fillStyle = emphasized ? "rgba(2, 6, 23, 0.78)" : "rgba(2, 6, 23, 0.58)";
  roundedRectPath(context, chipX, chipY, chipWidth, chipHeight, 999);
  context.fill();

  context.strokeStyle = emphasized ? withAlpha(SEGMENT_MAP_STATUS_META[node.status].color, 0.45) : "rgba(255,255,255,0.08)";
  context.lineWidth = 1;
  roundedRectPath(context, chipX, chipY, chipWidth, chipHeight, 999);
  context.stroke();

  context.textAlign = "center";
  context.textBaseline = "middle";
  context.font = font;
  context.fillStyle = emphasized ? "rgba(248, 250, 252, 0.98)" : "rgba(226, 232, 240, 0.9)";
  context.fillText(label, node.x, chipY + (subtitle ? chipHeight * 0.38 : chipHeight / 2) + 0.5);

  if (subtitle) {
    context.font = subtitleFont;
    context.fillStyle = emphasized ? "rgba(196, 203, 214, 0.9)" : "rgba(148, 163, 184, 0.88)";
    context.fillText(subtitle, node.x, chipY + chipHeight * 0.74);
  }
  context.restore();
}


function drawPulse(context: CanvasRenderingContext2D, node: SimulationNode, color: string, emphasized: boolean) {
  const radii = [node.sizePx + 8 + node.pulse * 12, node.sizePx + 15 + node.pulse * 18];
  radii.forEach((radius, index) => {
    context.strokeStyle = withAlpha(color, emphasized ? 0.28 - index * 0.06 : 0.18 - index * 0.05);
    context.lineWidth = emphasized ? 1.3 - index * 0.2 : 1 - index * 0.15;
    context.beginPath();
    context.arc(node.x, node.y, radius, 0, Math.PI * 2);
    context.stroke();
  });
}

function withAlpha(hexColor: string, alpha: number) {
  const safeAlpha = clamp(alpha, 0, 1);
  const hex = hexColor.replace("#", "");
  const normalized =
    hex.length === 3
      ? hex
          .split("")
          .map((char) => char + char)
          .join("")
      : hex;

  const red = Number.parseInt(normalized.slice(0, 2), 16);
  const green = Number.parseInt(normalized.slice(2, 4), 16);
  const blue = Number.parseInt(normalized.slice(4, 6), 16);

  return `rgba(${red}, ${green}, ${blue}, ${safeAlpha})`;
}
