import type { CourseSection, TimeSlot } from '../types/schedule';
import { slotsOverlap } from '../utils/ipsQuota';
import { getNeighbors, type ConflictGraph } from './graphModel';

export interface ConflictComponent {
  id: number;
  nodeIds: string[];
  edgeCount: number;
  layers: string[][];
  distances: Record<string, number>;
  traversalOrder: string[];
}

export interface BipartiteCheckResult {
  isBipartite: boolean;
  partitionA: string[];
  partitionB: string[];
  colorMap: Record<string, 0 | 1>;
  oddCycle: string[];
}

export interface SectionSwapDetail {
  courseCode: string;
  courseName: string;
  fromSection?: CourseSection;
  toSection: CourseSection;
  isAddition: boolean;
}

export interface BfsSwapResult {
  found: boolean;
  swapsRequired: number;
  resultingSections: CourseSection[];
  swaps: SectionSwapDetail[];
  exploredStates: number;
  message: string;
}

/**
 * 1. Finds all connected components via Breadth-First Search (BFS),
 * preserving distance layers and hop-by-hop traversal order.
 */
export function findConflictComponentsBFS<R extends string>(
  graph: ConflictGraph<R>
): ConflictComponent[] {
  const visited = new Set<string>();
  const components: ConflictComponent[] = [];
  let compId = 1;

  for (const startNode of graph.nodes) {
    if (visited.has(startNode.id)) continue;

    const queue: string[] = [startNode.id];
    visited.add(startNode.id);
    const distances: Record<string, number> = { [startNode.id]: 0 };
    const layers: string[][] = [];
    const traversalOrder: string[] = [];
    const compSet = new Set<string>();

    let head = 0;
    while (head < queue.length) {
      const current = queue[head++];
      const dist = distances[current];
      traversalOrder.push(current);
      compSet.add(current);

      if (!layers[dist]) layers[dist] = [];
      layers[dist].push(current);

      for (const nb of getNeighbors(graph, current)) {
        if (!visited.has(nb)) {
          visited.add(nb);
          distances[nb] = dist + 1;
          queue.push(nb);
        }
      }
    }

    let edgeCount = 0;
    for (const edge of graph.edges) {
      if (compSet.has(edge.source) && compSet.has(edge.target)) {
        edgeCount++;
      }
    }

    components.push({
      id: compId++,
      nodeIds: traversalOrder,
      edgeCount,
      layers,
      distances,
      traversalOrder,
    });
  }

  return components.sort((a, b) => b.nodeIds.length - a.nodeIds.length || a.id - b.id);
}

function reconstructOddCycle(
  u: string,
  v: string,
  parent: Map<string, string | null>
): string[] {
  const pathU: string[] = [];
  let cur: string | null | undefined = u;
  while (cur) {
    pathU.push(cur);
    cur = parent.get(cur);
  }
  const indexInU = new Map<string, number>();
  pathU.forEach((id, idx) => indexInU.set(id, idx));

  const pathV: string[] = [];
  cur = v;
  while (cur && !indexInU.has(cur)) {
    pathV.push(cur);
    cur = parent.get(cur);
  }
  const lca = cur;
  if (!lca) return [u, v, u];

  const lcaIdx = indexInU.get(lca)!;
  const cycle = [...pathU.slice(0, lcaIdx + 1).reverse(), ...pathV, ...[pathU[lcaIdx]]];
  // Remove trailing duplicate only if malformed; keep [start, ..., start] closed cycle
  return cycle.length >= 4 ? cycle : [u, v, u];
}

/**
 * 2. Checks if a conflict graph is bipartite (2-colorable) using BFS.
 * If not bipartite, returns one witness odd cycle.
 */
export function checkBipartiteBFS<R extends string>(
  graph: ConflictGraph<R>
): BipartiteCheckResult {
  const colorMap: Record<string, 0 | 1> = {};
  const parent = new Map<string, string | null>();
  let oddCycle: string[] = [];
  let isBipartite = true;

  for (const startNode of graph.nodes) {
    if (colorMap[startNode.id] !== undefined) continue;

    colorMap[startNode.id] = 0;
    parent.set(startNode.id, null);
    const queue: string[] = [startNode.id];
    let head = 0;

    while (head < queue.length) {
      const current = queue[head++];
      const nextColor: 0 | 1 = colorMap[current] === 0 ? 1 : 0;

      for (const nb of getNeighbors(graph, current)) {
        if (colorMap[nb] === undefined) {
          colorMap[nb] = nextColor;
          parent.set(nb, current);
          queue.push(nb);
        } else if (colorMap[nb] === colorMap[current] && isBipartite) {
          isBipartite = false;
          oddCycle = reconstructOddCycle(current, nb, parent);
        }
      }
    }
  }

  const partitionA: string[] = [];
  const partitionB: string[] = [];
  for (const node of graph.nodes) {
    if (colorMap[node.id] === 0) partitionA.push(node.id);
    else if (colorMap[node.id] === 1) partitionB.push(node.id);
  }

  return {
    isBipartite,
    partitionA,
    partitionB,
    colorMap,
    oddCycle,
  };
}

function isConflictFreeSelection(
  sections: CourseSection[],
  slotMap: Map<string, TimeSlot>
): boolean {
  let agamaCount = 0;
  for (let i = 0; i < sections.length; i++) {
    const a = sections[i];
    if (a.category === 'Agama') {
      agamaCount++;
      if (agamaCount > 1) return false;
    }
    const slotA = slotMap.get(a.slotId);
    for (let j = i + 1; j < sections.length; j++) {
      const b = sections[j];
      if (a.courseCode === b.courseCode) return false;
      if (slotsOverlap(slotA, slotMap.get(b.slotId))) return false;
    }
  }
  return true;
}

/**
 * 3. BFS Minimum-Swap Solver
 * Explores the parallel-section swap graph to accommodate `conflictingCourseCode`
 * (or resolve a conflict involving it) with the minimum number of changes to existing classes.
 */
export function findAlternativeSectionBFS(
  selectedSections: CourseSection[],
  conflictingCourseCode: string,
  allSections: CourseSection[],
  slots: TimeSlot[],
  maxStates = 6000
): BfsSwapResult {
  const slotMap = new Map(slots.map((s) => [s.id, s]));

  // Deduplicate existing sections by courseCode (keeping first occurrence)
  const existingByCode = new Map<string, CourseSection>();
  for (const s of selectedSections) {
    if (!existingByCode.has(s.courseCode)) {
      existingByCode.set(s.courseCode, s);
    }
  }

  const targetOptions = allSections.filter((s) => s.courseCode === conflictingCourseCode);
  if (targetOptions.length === 0) {
    return {
      found: false,
      swapsRequired: -1,
      resultingSections: selectedSections,
      swaps: [],
      exploredStates: 0,
      message: `Mata kuliah ${conflictingCourseCode} tidak ditemukan di katalog.`,
    };
  }

  const isTargetAgama = targetOptions[0].category === 'Agama';
  const existingAgama = Array.from(existingByCode.values()).find(
    (s) => s.category === 'Agama' && s.courseCode !== conflictingCourseCode
  );
  if (isTargetAgama && existingAgama) {
    return {
      found: false,
      swapsRequired: -1,
      resultingSections: selectedSections,
      swaps: [],
      exploredStates: 0,
      message: `Tidak dapat menambah ${conflictingCourseCode} karena mahasiswa sudah mengambil ${existingAgama.name}.`,
    };
  }

  const alreadySelected = existingByCode.has(conflictingCourseCode);
  const baseCodes = Array.from(existingByCode.keys()).filter((c) => c !== conflictingCourseCode);
  const orderedCodes = [conflictingCourseCode, ...baseCodes];

  // Map each courseCode to its parallel options
  const optionsByCode = new Map<string, CourseSection[]>();
  for (const code of orderedCodes) {
    const opts = allSections.filter((s) => s.courseCode === code);
    optionsByCode.set(code, opts);
  }

  const initialBaseIds = baseCodes.map((code) => existingByCode.get(code)!.id);
  const sectionById = new Map<string, CourseSection>();
  for (const s of allSections) sectionById.set(s.id, s);
  for (const s of selectedSections) sectionById.set(s.id, s);

  interface QueueNode {
    sectionIds: string[]; // aligned with orderedCodes
    swaps: number;
  }

  const visited = new Set<string>();
  const queue: QueueNode[] = [];

  if (alreadySelected) {
    const startIds = [existingByCode.get(conflictingCourseCode)!.id, ...initialBaseIds];
    const key = startIds.join('|');
    visited.add(key);
    queue.push({ sectionIds: startIds, swaps: 0 });
  } else {
    // Any parallel section of the newly added course starts at swap depth 0
    for (const opt of targetOptions) {
      const startIds = [opt.id, ...initialBaseIds];
      const key = startIds.join('|');
      if (!visited.has(key)) {
        visited.add(key);
        queue.push({ sectionIds: startIds, swaps: 0 });
      }
    }
  }

  let exploredStates = 0;
  let head = 0;

  while (head < queue.length && exploredStates < maxStates) {
    const current = queue[head++];
    exploredStates++;

    const currentSections = current.sectionIds
      .map((id) => sectionById.get(id))
      .filter((s): s is CourseSection => Boolean(s));

    if (
      currentSections.length === orderedCodes.length &&
      isConflictFreeSelection(currentSections, slotMap)
    ) {
      const swaps: SectionSwapDetail[] = [];
      for (let i = 0; i < orderedCodes.length; i++) {
        const code = orderedCodes[i];
        const chosen = sectionById.get(current.sectionIds[i])!;
        const prev = existingByCode.get(code);
        if (!prev) {
          swaps.push({
            courseCode: code,
            courseName: chosen.name,
            toSection: chosen,
            isAddition: true,
          });
        } else if (prev.id !== chosen.id) {
          swaps.push({
            courseCode: code,
            courseName: chosen.name,
            fromSection: prev,
            toSection: chosen,
            isAddition: false,
          });
        }
      }

      const swapCount = swaps.filter((s) => !s.isAddition).length;
      const msg =
        swapCount === 0
          ? `Solusi ditemukan! ${conflictingCourseCode} bisa langsung masuk ke ${currentSections[0].classLabel} tanpa memindah kelas lain.`
          : `Solusi BFS ditemukan dengan ${swapCount} pergantian kelas paralel (minimum swap).`;

      return {
        found: true,
        swapsRequired: swapCount,
        resultingSections: currentSections,
        swaps,
        exploredStates,
        message: msg,
      };
    }

    // Expand neighbors: swap one course to an alternative parallel section
    for (let i = 0; i < orderedCodes.length; i++) {
      const code = orderedCodes[i];
      const options = optionsByCode.get(code) ?? [];
      if (options.length <= 1) continue;

      for (const alt of options) {
        if (alt.id === current.sectionIds[i]) continue;
        const nextIds = [...current.sectionIds];
        nextIds[i] = alt.id;
        const key = nextIds.join('|');
        if (!visited.has(key)) {
          visited.add(key);
          queue.push({ sectionIds: nextIds, swaps: current.swaps + 1 });
        }
      }
    }
  }

  return {
    found: false,
    swapsRequired: -1,
    resultingSections: selectedSections,
    swaps: [],
    exploredStates,
    message: `Tidak ada kombinasi kelas paralel bebas bentrok untuk menambahkan ${conflictingCourseCode} (diperiksa ${exploredStates} state).`,
  };
}
