import React, { useMemo, useRef, useState } from 'react';
import { Maximize2, ZoomIn, ZoomOut } from 'lucide-react';
import {
  CONFLICT_REASON_LABEL,
  getNeighborId,
  type ConflictGraph,
  type ConflictReason,
  type GraphEdge,
  type GraphNode,
} from '../../algorithms/graphModel';
import { getGraphColor } from '../../utils/constants';

interface GraphVisualizerProps<R extends ConflictReason = ConflictReason> {
  graph: ConflictGraph<R>;
  colorMap: Record<string, number>;
  activeNodeId?: string | null;
  highlightNodeIds?: Set<string>;
  visibleNodeIds?: Set<string>;
  slotLabelsByColor?: Record<number, string>;
  customNodeColor?: (nodeId: string, colorIndex: number | undefined) => string;
  height?: number;
  groupPrefix?: string;
  emptyMessage?: string;
}

interface PositionedNode {
  node: GraphNode;
  x: number;
  y: number;
}

interface GroupLabel {
  group: number;
  x: number;
  y: number;
  radius: number;
  count: number;
}

const VIEW_W = 920;
const VIEW_H = 540;

function computeClusterLayout(
  nodes: GraphNode[]
): { positions: Map<string, PositionedNode>; labels: GroupLabel[] } {
  const positions = new Map<string, PositionedNode>();
  const labels: GroupLabel[] = [];
  if (nodes.length === 0) return { positions, labels };

  const groupsMap = new Map<number, GraphNode[]>();
  for (const node of nodes) {
    const list = groupsMap.get(node.group) ?? [];
    list.push(node);
    groupsMap.set(node.group, list);
  }
  const sortedGroups = Array.from(groupsMap.entries()).sort((a, b) => a[0] - b[0]);
  const gCount = sortedGroups.length;

  const placeInRing = (items: GraphNode[], cx: number, cy: number, maxR: number) => {
    if (items.length === 1) {
      positions.set(items[0].id, { node: items[0], x: cx, y: cy });
      return 36;
    }
    if (items.length <= 16) {
      const r = Math.min(maxR, Math.max(46, items.length * 10.5));
      items.forEach((n, idx) => {
        const angle = (2 * Math.PI * idx) / items.length - Math.PI / 2;
        positions.set(n.id, {
          node: n,
          x: cx + r * Math.cos(angle),
          y: cy + r * Math.sin(angle),
        });
      });
      return r;
    }

    // Concentric double-ring for dense groups (e.g., Semester 7 with ~33 nodes)
    const innerCount = Math.ceil(items.length * 0.36);
    const outerItems = items.slice(0, items.length - innerCount);
    const innerItems = items.slice(items.length - innerCount);
    const outerR = maxR;
    const innerR = maxR * 0.52;

    outerItems.forEach((n, idx) => {
      const angle = (2 * Math.PI * idx) / outerItems.length - Math.PI / 2;
      positions.set(n.id, {
        node: n,
        x: cx + outerR * Math.cos(angle),
        y: cy + outerR * Math.sin(angle),
      });
    });
    innerItems.forEach((n, idx) => {
      const angle = (2 * Math.PI * idx) / innerItems.length - Math.PI / 4;
      positions.set(n.id, {
        node: n,
        x: cx + innerR * Math.cos(angle),
        y: cy + innerR * Math.sin(angle),
      });
    });
    return outerR;
  };

  if (gCount === 1) {
    const [group, items] = sortedGroups[0];
    const r = placeInRing(items, VIEW_W / 2, VIEW_H / 2 + 8, 195);
    labels.push({ group, x: VIEW_W / 2, y: VIEW_H / 2 - r - 28, radius: r, count: items.length });
    return { positions, labels };
  }

  const cols = gCount === 2 ? 2 : gCount <= 4 ? 2 : gCount <= 6 ? 3 : 4;
  const rows = Math.ceil(gCount / cols);
  const cellW = (VIEW_W - 60) / cols;
  const cellH = (VIEW_H - 50) / rows;
  const maxR = Math.min(cellW, cellH) * 0.36;

  sortedGroups.forEach(([group, items], idx) => {
    const col = idx % cols;
    const row = Math.floor(idx / cols);
    const cx = 30 + cellW * (col + 0.5);
    const cy = 36 + cellH * (row + 0.5);
    const usedR = placeInRing(items, cx, cy, maxR);
    labels.push({
      group,
      x: cx,
      y: Math.max(20, cy - usedR - 22),
      radius: usedR,
      count: items.length,
    });
  });

  return { positions, labels };
}

function getEdgeStyle<R extends ConflictReason>(edge: GraphEdge<R>, emphasized: boolean) {
  const reasons = edge.reasons;
  if (reasons.includes('TIME_OVERLAP' as R)) {
    return { stroke: '#ef4444', dash: undefined, width: emphasized ? 2.8 : 1.4 };
  }
  if (reasons.includes('SAME_SEMESTER_MANDATORY' as R)) {
    return {
      stroke: emphasized ? 'var(--graph-edge-emph)' : 'var(--graph-edge-default)',
      dash: undefined,
      width: emphasized ? 2.5 : 1,
    };
  }
  if (reasons.includes('SAME_LECTURER' as R)) {
    return { stroke: emphasized ? '#fb923c' : '#ff891f', dash: undefined, width: emphasized ? 2.4 : 0.9 };
  }
  if (reasons.includes('SAME_RMK_ELECTIVE' as R)) {
    return {
      stroke: emphasized ? 'var(--graph-edge-rmk-emph)' : 'var(--graph-edge-rmk)',
      dash: '5 3',
      width: emphasized ? 2.2 : 0.85,
    };
  }
  if (reasons.includes('SAME_ROOM' as R)) {
    return {
      stroke: emphasized ? 'var(--graph-edge-emph)' : 'var(--graph-edge-room)',
      dash: '2 3',
      width: emphasized ? 2.1 : 0.8,
    };
  }
  return {
    stroke: emphasized ? 'var(--graph-edge-emph)' : 'var(--graph-edge-room)',
    dash: undefined,
    width: emphasized ? 2.2 : 0.9,
  };
}

export function GraphVisualizer<R extends ConflictReason = ConflictReason>({
  graph,
  colorMap,
  activeNodeId,
  highlightNodeIds,
  visibleNodeIds,
  slotLabelsByColor,
  customNodeColor,
  height = 460,
  groupPrefix = 'SEM',
  emptyMessage = 'Belum ada simpul untuk divisualisasikan.',
}: GraphVisualizerProps<R>) {
  const [hoveredId, setHoveredId] = useState<string | null>(null);
  const [pinnedId, setPinnedId] = useState<string | null>(null);
  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const dragRef = useRef<{ active: boolean; startX: number; startY: number; origX: number; origY: number }>({
    active: false,
    startX: 0,
    startY: 0,
    origX: 0,
    origY: 0,
  });

  const focusId = hoveredId ?? pinnedId;

  const visibleNodes = useMemo(() => {
    if (!visibleNodeIds) return graph.nodes;
    return graph.nodes.filter((n) => visibleNodeIds.has(n.id));
  }, [graph.nodes, visibleNodeIds]);

  const visibleSet = useMemo(() => new Set(visibleNodes.map((n) => n.id)), [visibleNodes]);

  const visibleEdges = useMemo(
    () => graph.edges.filter((e) => visibleSet.has(e.source) && visibleSet.has(e.target)),
    [graph.edges, visibleSet]
  );

  const { positions, labels } = useMemo(() => computeClusterLayout(visibleNodes), [visibleNodes]);

  const focusNeighborSet = useMemo(() => {
    if (!focusId) return new Set<string>();
    const set = new Set<string>([focusId]);
    for (const e of graph.adjacency.get(focusId) ?? []) {
      set.add(getNeighborId(e, focusId));
    }
    return set;
  }, [focusId, graph.adjacency]);

  const focusNode = focusId ? graph.nodeMap.get(focusId) : undefined;
  const focusEdges = focusId ? (graph.adjacency.get(focusId) ?? []) : [];

  const nodeRadius = visibleNodes.length > 85 ? 11 : visibleNodes.length > 45 ? 13 : visibleNodes.length > 20 ? 16 : 20;

  const handlePointerDown = (e: React.PointerEvent<SVGSVGElement>) => {
    if ((e.target as HTMLElement).dataset?.node === 'true') return;
    dragRef.current = {
      active: true,
      startX: e.clientX,
      startY: e.clientY,
      origX: pan.x,
      origY: pan.y,
    };
  };

  const handlePointerMove = (e: React.PointerEvent<SVGSVGElement>) => {
    if (!dragRef.current.active) return;
    setPan({
      x: dragRef.current.origX + (e.clientX - dragRef.current.startX),
      y: dragRef.current.origY + (e.clientY - dragRef.current.startY),
    });
  };

  const handlePointerUp = () => {
    dragRef.current.active = false;
  };

  if (visibleNodes.length === 0) {
    return (
      <div
        style={{ height }}
        className="bg-surface-subtle border-2 border-dashed border-ink rounded-2xl flex items-center justify-center p-6 text-center text-sm text-fg-muted font-serif"
      >
        {emptyMessage}
      </div>
    );
  }

  return (
    <div className="relative bg-surface-subtle border-2 border-ink rounded-2xl overflow-hidden shadow-brutal-sm">
      {/* Zoom controls */}
      <div className="absolute top-3 right-3 z-10 flex items-center gap-1.5">
        <button
          type="button"
          onClick={() => setZoom((z) => Math.min(2.6, Number((z + 0.25).toFixed(2))))}
          aria-label="Perbesar graf"
          className="bg-white text-ink border-2 border-ink rounded-lg p-1.5 shadow-brutal-sm hover:bg-neutral-100 cursor-pointer"
        >
          <ZoomIn className="w-3.5 h-3.5" />
        </button>
        <button
          type="button"
          onClick={() => setZoom((z) => Math.max(0.55, Number((z - 0.25).toFixed(2))))}
          aria-label="Perkecil graf"
          className="bg-white text-ink border-2 border-ink rounded-lg p-1.5 shadow-brutal-sm hover:bg-neutral-100 cursor-pointer"
        >
          <ZoomOut className="w-3.5 h-3.5" />
        </button>
        <button
          type="button"
          onClick={() => {
            setZoom(1);
            setPan({ x: 0, y: 0 });
            setPinnedId(null);
          }}
          aria-label="Reset tampilan graf"
          className="bg-white text-ink border-2 border-ink rounded-lg p-1.5 shadow-brutal-sm hover:bg-neutral-100 cursor-pointer"
          title="Reset zoom & pan"
        >
          <Maximize2 className="w-3.5 h-3.5" />
        </button>
      </div>

      {/* Graph stats badge */}
      <div className="absolute top-3 left-3 z-10 bg-surface/95 text-fg border-2 border-ink rounded-xl px-2.5 py-1 shadow-brutal-sm font-mono text-[11px] font-bold">
        |V| = {visibleNodes.length} • |E| = {visibleEdges.length}
      </div>

      <svg
        viewBox={`0 0 ${VIEW_W} ${VIEW_H}`}
        style={{ height, width: '100%' }}
        className="block cursor-grab active:cursor-grabbing select-none"
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerLeave={handlePointerUp}
        onClick={(e) => {
          if ((e.target as HTMLElement).dataset?.node !== 'true') {
            setPinnedId(null);
          }
        }}
      >
        <g transform={`translate(${pan.x + VIEW_W / 2}, ${pan.y + VIEW_H / 2}) scale(${zoom}) translate(${-VIEW_W / 2}, ${-VIEW_H / 2})`}>
          {/* Cluster labels */}
          {labels.map((lbl) => (
            <g key={`grp-${lbl.group}`} opacity={focusId ? 0.35 : 0.95}>
              <rect
                x={lbl.x - 48}
                y={lbl.y - 11}
                width={96}
                height={18}
                rx={9}
                fill="#111111"
              />
              <text
                x={lbl.x}
                y={lbl.y + 1.5}
                textAnchor="middle"
                fill="#ffffff"
                fontSize={9}
                fontWeight={700}
                fontFamily="IBM Plex Mono, monospace"
              >
                {groupPrefix} {lbl.group} ({lbl.count})
              </text>
            </g>
          ))}

          {/* Edges */}
          {visibleEdges.map((edge) => {
            const p1 = positions.get(edge.source);
            const p2 = positions.get(edge.target);
            if (!p1 || !p2) return null;

            const isIncident = focusId ? edge.source === focusId || edge.target === focusId : false;
            const isHighlightEdge =
              highlightNodeIds &&
              highlightNodeIds.has(edge.source) &&
              highlightNodeIds.has(edge.target);
            const isActiveIncident =
              activeNodeId ? edge.source === activeNodeId || edge.target === activeNodeId : false;

            const style = getEdgeStyle(edge, isIncident || Boolean(isHighlightEdge));
            const opacity = focusId
              ? isIncident
                ? 0.95
                : 0.06
              : isHighlightEdge
                ? 0.95
                : activeNodeId
                  ? isActiveIncident
                    ? 0.85
                    : 0.14
                  : visibleEdges.length > 350
                    ? 0.22
                    : 0.42;

            return (
              <line
                key={edge.id}
                x1={p1.x}
                y1={p1.y}
                x2={p2.x}
                y2={p2.y}
                stroke={isHighlightEdge ? '#ca0021' : style.stroke}
                strokeWidth={isHighlightEdge ? 3 : style.width}
                strokeDasharray={style.dash}
                opacity={opacity}
              />
            );
          })}

          {/* Nodes */}
          {visibleNodes.map((node) => {
            const pos = positions.get(node.id);
            if (!pos) return null;

            const colorIdx = colorMap[node.id];
            const isColored = colorIdx !== undefined;
            const fill = customNodeColor
              ? customNodeColor(node.id, colorIdx)
              : isColored
                ? getGraphColor(colorIdx)
                : '#ffffff';

            const isActive = activeNodeId === node.id;
            const isFocused = focusId === node.id;
            const isHighlighted = highlightNodeIds?.has(node.id) ?? false;
            const dimmed = Boolean(focusId && !focusNeighborSet.has(node.id));

            return (
              <g
                key={node.id}
                transform={`translate(${pos.x}, ${pos.y})`}
                opacity={dimmed ? 0.2 : 1}
                className="cursor-pointer"
                data-node="true"
                onMouseEnter={() => setHoveredId(node.id)}
                onMouseLeave={() => setHoveredId(null)}
                onClick={(e) => {
                  e.stopPropagation();
                  setPinnedId((prev) => (prev === node.id ? null : node.id));
                }}
              >
                {/* Halo for currently active playback node or highlighted odd cycle */}
                {(isActive || isHighlighted || isFocused) && (
                  <circle
                    r={nodeRadius + 6}
                    fill="none"
                    stroke={isActive || isHighlighted ? '#ca0021' : '#0c21a4'}
                    strokeWidth={3}
                    strokeDasharray={isActive ? '4 2' : undefined}
                    data-node="true"
                  />
                )}
                {/* Hard neo-brutalist offset shadow */}
                <circle cx={2.2} cy={2.2} r={nodeRadius} fill="#111111" data-node="true" />
                {/* Node body */}
                <circle
                  r={nodeRadius}
                  fill={fill}
                  stroke="#111111"
                  strokeWidth={isActive || isFocused ? 2.6 : 1.9}
                  strokeDasharray={isColored || customNodeColor ? undefined : '3 2'}
                  data-node="true"
                />
                {/* Short label */}
                <text
                  textAnchor="middle"
                  dy="0.33em"
                  fontSize={nodeRadius <= 11 ? 6 : nodeRadius <= 13 ? 7 : 8}
                  fontWeight={800}
                  fontFamily="IBM Plex Mono, monospace"
                  fill="#111111"
                  pointerEvents="none"
                >
                  {node.shortLabel}
                </text>
              </g>
            );
          })}
        </g>
      </svg>

      {/* Hover/Pinned Inspector Card */}
      {focusNode && (
        <div className="absolute bottom-3 left-3 right-3 sm:right-auto sm:max-w-sm z-10 bg-surface text-fg border-2 border-ink rounded-xl p-3 shadow-brutal text-xs pointer-events-none">
          <div className="flex items-start justify-between gap-2">
            <span className="font-sans font-extrabold leading-tight">{focusNode.label}</span>
            <span className="font-mono text-[10px] font-bold bg-ink text-white px-1.5 py-0.5 rounded shrink-0">
              deg={focusEdges.length}
            </span>
          </div>
          <div className="mt-1 font-mono text-[11px] text-fg-muted flex flex-wrap gap-x-2">
            {focusNode.meta?.room && <span>Ruang: {String(focusNode.meta.room)}</span>}
            {focusNode.meta?.sks && <span>• {String(focusNode.meta.sks)} SKS</span>}
            {colorMap[focusNode.id] !== undefined && (
              <span className="font-bold text-fg">
                • C{colorMap[focusNode.id] + 1}
                {slotLabelsByColor?.[colorMap[focusNode.id]]
                  ? ` (${slotLabelsByColor[colorMap[focusNode.id]]})`
                  : ''}
              </span>
            )}
          </div>
          {(focusNode.meta?.lecturerHalf1 || focusNode.meta?.lecturer) && (
            <div className="mt-0.5 text-[10.5px] font-semibold text-fg/90 space-y-0.5">
              {focusNode.meta?.lecturerHalf2 ? (
                <>
                  <div>
                    <span className="font-mono text-[9px] bg-blue-haze text-accent-fg border border-ink px-1 rounded mr-1">
                      W1–8
                    </span>
                    {String(focusNode.meta.lecturerHalf1 ?? focusNode.meta.lecturer)}
                  </div>
                  <div>
                    <span className="font-mono text-[9px] bg-sage-mist text-accent-fg border border-ink px-1 rounded mr-1">
                      W9–16
                    </span>
                    {String(focusNode.meta.lecturerHalf2)}
                  </div>
                </>
              ) : (
                <div>Dosen: {String(focusNode.meta.lecturerHalf1 ?? focusNode.meta.lecturer)}</div>
              )}
            </div>
          )}
          {focusNode.meta?.lab && (
            <div className="text-[10px] font-semibold text-cool-indigo dark:text-sky-300">
              {String(focusNode.meta.lab)}
            </div>
          )}
          {focusEdges.length > 0 && (
            <div className="mt-1.5 pt-1.5 border-t border-neutral-200 dark:border-white/15 flex flex-wrap gap-1">
              {Array.from(new Set(focusEdges.flatMap((e) => e.reasons))).map((reason) => (
                <span
                  key={reason}
                  className="font-mono text-[9px] font-bold bg-surface-subtle text-fg border border-ink px-1.5 py-0.5 rounded"
                >
                  {CONFLICT_REASON_LABEL[reason]}
                </span>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Subtle hint */}
      {!focusNode && (
        <div className="absolute bottom-2.5 right-3 font-mono text-[10px] font-semibold text-fg-muted bg-surface/90 px-2 py-0.5 rounded border border-ink/40">
          Hover/klik simpul untuk inspeksi • Drag untuk geser
        </div>
      )}
    </div>
  );
}
