import type { TimeSlot } from '../types/schedule';
import { getDegree, getNeighbors, type ConflictGraph } from './graphModel';

export type ColoringAlgorithm = 'GREEDY' | 'WELSH_POWELL' | 'DSATUR';

export interface ColoringStep {
  stepIndex: number;
  nodeId: string;
  assignedColor: number;
  neighborColors: number[];
  degree: number;
  saturation?: number;
  reason: string;
}

export interface ColoringOptions {
  /** Pre-coloring / external locked constraints (e.g., locked lecturer/room slots from the other program). */
  forbiddenColors?: Record<string, Set<number>>;
}

export interface ColoringResult {
  algorithm: ColoringAlgorithm;
  label: string;
  colorMap: Record<string, number>;
  slotAssignment: Record<string, string>;
  colorsUsed: number;
  conflicts: number;
  exceedsSlotCount: number;
  durationMs: number;
  steps: ColoringStep[];
}

export function countConflicts<R extends string>(
  graph: ConflictGraph<R>,
  colorMap: Record<string, number>
): number {
  let conflicts = 0;
  for (const edge of graph.edges) {
    const cu = colorMap[edge.source];
    const cv = colorMap[edge.target];
    if (cu !== undefined && cv !== undefined && cu === cv) {
      conflicts++;
    }
  }
  return conflicts;
}

function smallestAvailableColor(usedColors: Set<number>): number {
  let color = 0;
  while (usedColors.has(color)) {
    color++;
  }
  return color;
}

function buildResult<R extends string>(
  algorithm: ColoringAlgorithm,
  label: string,
  graph: ConflictGraph<R>,
  slots: TimeSlot[],
  colorMap: Record<string, number>,
  steps: ColoringStep[],
  durationMs: number
): ColoringResult {
  const uniqueColors = new Set<number>();
  const slotAssignment: Record<string, string> = {};
  let exceedsSlotCount = 0;

  for (const node of graph.nodes) {
    const c = colorMap[node.id];
    if (c === undefined) continue;
    uniqueColors.add(c);
    if (slots.length > 0 && c < slots.length) {
      slotAssignment[node.id] = slots[c].id;
    } else if (slots.length > 0) {
      exceedsSlotCount++;
      slotAssignment[node.id] = slots[c % slots.length].id;
    }
  }

  return {
    algorithm,
    label,
    colorMap,
    slotAssignment,
    colorsUsed: uniqueColors.size,
    conflicts: countConflicts(graph, colorMap),
    exceedsSlotCount,
    durationMs: Number(durationMs.toFixed(3)),
    steps,
  };
}

/**
 * 1. Sequential Greedy Coloring
 * Iterates vertices in input order and picks the smallest unused neighbor color
 * (also respecting any external `forbiddenColors` constraints).
 */
export function runGreedyColoring<R extends string>(
  graph: ConflictGraph<R>,
  slots: TimeSlot[],
  options: ColoringOptions = {}
): ColoringResult {
  const start = performance.now();
  const colorMap: Record<string, number> = {};
  const steps: ColoringStep[] = [];
  const forbiddenMap = options.forbiddenColors ?? {};

  for (let i = 0; i < graph.nodes.length; i++) {
    const node = graph.nodes[i];
    const neighbors = getNeighbors(graph, node.id);
    const used = new Set<number>(forbiddenMap[node.id] ?? []);
    const lockedCount = used.size;
    for (const nb of neighbors) {
      if (colorMap[nb] !== undefined) {
        used.add(colorMap[nb]);
      }
    }
    const color = smallestAvailableColor(used);
    colorMap[node.id] = color;
    const neighborColors = Array.from(used).sort((a, b) => a - b);
    const slotText = slots[color] ? `${slots[color].day} ${slots[color].label}` : `Warna #${color + 1}`;
    const lockNote = lockedCount > 0 ? ` (${lockedCount} slot terkunci lintas prodi)` : '';
    steps.push({
      stepIndex: i + 1,
      nodeId: node.id,
      assignedColor: color,
      neighborColors,
      degree: neighbors.length,
      reason: `Urutan input #${i + 1} (deg=${neighbors.length})${lockNote}. Warna terkecil tersedia → C${color + 1} (${slotText}).`,
    });
  }

  return buildResult(
    'GREEDY',
    'Sequential Greedy',
    graph,
    slots,
    colorMap,
    steps,
    performance.now() - start
  );
}

/**
 * 2. Welsh-Powell Algorithm
 * Sorts vertices by descending degree, then assigns each color to a maximal independent set
 * (respecting any external `forbiddenColors` constraints).
 */
export function runWelshPowellColoring<R extends string>(
  graph: ConflictGraph<R>,
  slots: TimeSlot[],
  options: ColoringOptions = {}
): ColoringResult {
  const start = performance.now();
  const colorMap: Record<string, number> = {};
  const steps: ColoringStep[] = [];
  const forbiddenMap = options.forbiddenColors ?? {};

  const sortedNodes = [...graph.nodes].sort((a, b) => {
    const diff = getDegree(graph, b.id) - getDegree(graph, a.id);
    return diff !== 0 ? diff : a.id.localeCompare(b.id);
  });

  let currentColor = 0;
  let coloredCount = 0;

  while (coloredCount < sortedNodes.length) {
    for (const node of sortedNodes) {
      if (colorMap[node.id] !== undefined) continue;
      const forbidden = forbiddenMap[node.id];
      if (forbidden?.has(currentColor)) continue;

      const neighbors = getNeighbors(graph, node.id);
      const used = new Set<number>(forbidden ?? []);
      let hasCurrentColor = false;
      for (const nb of neighbors) {
        const nbColor = colorMap[nb];
        if (nbColor !== undefined) {
          used.add(nbColor);
          if (nbColor === currentColor) {
            hasCurrentColor = true;
          }
        }
      }
      if (!hasCurrentColor) {
        colorMap[node.id] = currentColor;
        coloredCount++;
        const slotText = slots[currentColor]
          ? `${slots[currentColor].day} ${slots[currentColor].label}`
          : `Warna #${currentColor + 1}`;
        const lockNote = forbidden && forbidden.size > 0 ? ` (${forbidden.size} slot terkunci lintas prodi)` : '';
        steps.push({
          stepIndex: coloredCount,
          nodeId: node.id,
          assignedColor: currentColor,
          neighborColors: Array.from(used).sort((a, b) => a - b),
          degree: neighbors.length,
          reason: `Sapuan warna C${currentColor + 1} (${slotText}) pada simpul terurut derajat (deg=${neighbors.length})${lockNote}: bebas konflik.`,
        });
      }
    }
    currentColor++;
  }

  return buildResult(
    'WELSH_POWELL',
    'Welsh-Powell',
    graph,
    slots,
    colorMap,
    steps,
    performance.now() - start
  );
}

/**
 * 3. DSATUR (Degree of Saturation)
 * Dynamically chooses the uncolored vertex with the highest number of distinct colors among its neighbors
 * (seeded with external `forbiddenColors` constraints). Tie-breaker: highest degree, then ID.
 */
export function runDsaturColoring<R extends string>(
  graph: ConflictGraph<R>,
  slots: TimeSlot[],
  options: ColoringOptions = {}
): ColoringResult {
  const start = performance.now();
  const colorMap: Record<string, number> = {};
  const steps: ColoringStep[] = [];
  const forbiddenMap = options.forbiddenColors ?? {};
  const uncolored = new Set(graph.nodes.map((n) => n.id));
  const degreeMap = new Map<string, number>();
  const neighborColorSets = new Map<string, Set<number>>();

  for (const node of graph.nodes) {
    degreeMap.set(node.id, getDegree(graph, node.id));
    neighborColorSets.set(node.id, new Set<number>(forbiddenMap[node.id] ?? []));
  }

  let stepNum = 0;
  while (uncolored.size > 0) {
    let chosenId: string | null = null;
    let bestSat = -1;
    let bestDeg = -1;

    for (const id of uncolored) {
      const sat = neighborColorSets.get(id)!.size;
      const deg = degreeMap.get(id)!;
      if (
        sat > bestSat ||
        (sat === bestSat && deg > bestDeg) ||
        (sat === bestSat && deg === bestDeg && chosenId !== null && id < chosenId)
      ) {
        bestSat = sat;
        bestDeg = deg;
        chosenId = id;
      }
    }

    if (!chosenId) break;
    const used = neighborColorSets.get(chosenId)!;
    const color = smallestAvailableColor(used);
    colorMap[chosenId] = color;
    uncolored.delete(chosenId);

    for (const nb of getNeighbors(graph, chosenId)) {
      if (uncolored.has(nb)) {
        neighborColorSets.get(nb)!.add(color);
      }
    }

    stepNum++;
    const slotText = slots[color] ? `${slots[color].day} ${slots[color].label}` : `Warna #${color + 1}`;
    const lockedCount = forbiddenMap[chosenId]?.size ?? 0;
    const lockNote = lockedCount > 0 ? `, ${lockedCount} terkunci lintas prodi` : '';
    steps.push({
      stepIndex: stepNum,
      nodeId: chosenId,
      assignedColor: color,
      neighborColors: Array.from(used).sort((a, b) => a - b),
      degree: bestDeg,
      saturation: bestSat,
      reason: `Saturasi tertinggi sat=${bestSat} (tie-break deg=${bestDeg}${lockNote}). Dipilih warna terkecil tersedia → C${color + 1} (${slotText}).`,
    });
  }

  return buildResult(
    'DSATUR',
    'DSATUR',
    graph,
    slots,
    colorMap,
    steps,
    performance.now() - start
  );
}
