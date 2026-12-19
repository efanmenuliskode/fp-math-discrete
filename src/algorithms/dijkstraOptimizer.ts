import type { CourseSection, DayOfWeek, TimeSlot } from '../types/schedule';
import { DAYS_OF_WEEK } from '../utils/constants';
import { slotsOverlap } from '../utils/ipsQuota';

export interface OptimizationPreferences {
  minimizeGaps: boolean;
  avoidEarlyMorning: boolean;
  balanceDailyLoad: boolean;
  preferCompactDays: boolean;
}

export const DEFAULT_PREFERENCES: OptimizationPreferences = {
  minimizeGaps: true,
  avoidEarlyMorning: true,
  balanceDailyLoad: true,
  preferCompactDays: false,
};

export interface ScheduleQualityMetrics {
  totalCost: number;
  totalGapMinutes: number;
  earlyMorningCount: number;
  activeDaysCount: number;
  overloadedDayPenaltyCount: number; // total excess classes above 3/day
  dailyCounts: Partial<Record<DayOfWeek, number>>;
}

export interface DijkstraDistanceEntry {
  nodeKey: string;
  layer: number;
  actionLabel: string;
  edgeWeight: number;
  cumulativeDistance: number;
}

export interface DailyTransitionEdge {
  day: DayOfWeek;
  fromLabel: string;
  toLabel: string;
  gapMinutes: number;
  weight: number;
}

export interface DijkstraOptimizationResult {
  found: boolean;
  optimalSections: CourseSection[];
  optimalSectionIds: string[];
  originalMetrics: ScheduleQualityMetrics;
  optimalMetrics: ScheduleQualityMetrics;
  savedGapMinutes: number;
  savedCost: number;
  changedCourses: Array<{
    courseCode: string;
    courseName: string;
    from: CourseSection;
    to: CourseSection;
  }>;
  visitedNodes: number;
  edgesEvaluated: number;
  distanceTable: DijkstraDistanceEntry[];
  dailyTransitions: DailyTransitionEdge[];
  durationMs: number;
  message: string;
}

const EARLY_MORNING_CUTOFF_MINUTES = 540; // before 09:00 (e.g., 07:30)
const EARLY_MORNING_WEIGHT = 4;
const NEW_DAY_WEIGHT = 3;
const OVERLOAD_PER_EXTRA_WEIGHT = 6;
const GAP_MINUTES_PER_UNIT = 30;

export function evaluateScheduleMetrics(
  sections: CourseSection[],
  slotMap: Map<string, TimeSlot>,
  prefs: OptimizationPreferences
): ScheduleQualityMetrics {
  const byDay = new Map<DayOfWeek, TimeSlot[]>();
  let earlyMorningCount = 0;

  for (const section of sections) {
    const slot = slotMap.get(section.slotId);
    if (!slot) continue;
    if (slot.startMinutes < EARLY_MORNING_CUTOFF_MINUTES) {
      earlyMorningCount++;
    }
    const list = byDay.get(slot.day) ?? [];
    list.push(slot);
    byDay.set(slot.day, list);
  }

  let totalGapMinutes = 0;
  let overloadedDayPenaltyCount = 0;
  const dailyCounts: Partial<Record<DayOfWeek, number>> = {};

  for (const day of DAYS_OF_WEEK) {
    const daySlots = byDay.get(day);
    if (!daySlots || daySlots.length === 0) continue;
    dailyCounts[day] = daySlots.length;
    if (daySlots.length > 3) {
      overloadedDayPenaltyCount += daySlots.length - 3;
    }
    if (daySlots.length >= 2) {
      const sorted = [...daySlots].sort((a, b) => a.startMinutes - b.startMinutes);
      for (let i = 1; i < sorted.length; i++) {
        const gap = Math.max(0, sorted[i].startMinutes - sorted[i - 1].endMinutes);
        totalGapMinutes += gap;
      }
    }
  }

  const activeDaysCount = byDay.size;
  let totalCost = 0;
  if (prefs.minimizeGaps) totalCost += totalGapMinutes / GAP_MINUTES_PER_UNIT;
  if (prefs.avoidEarlyMorning) totalCost += earlyMorningCount * EARLY_MORNING_WEIGHT;
  if (prefs.balanceDailyLoad) totalCost += overloadedDayPenaltyCount * OVERLOAD_PER_EXTRA_WEIGHT;
  if (prefs.preferCompactDays) totalCost += activeDaysCount * NEW_DAY_WEIGHT;

  return {
    totalCost: Number(totalCost.toFixed(2)),
    totalGapMinutes,
    earlyMorningCount,
    activeDaysCount,
    overloadedDayPenaltyCount,
    dailyCounts,
  };
}

function buildDailyTransitions(
  sections: CourseSection[],
  slotMap: Map<string, TimeSlot>
): DailyTransitionEdge[] {
  const byDay = new Map<DayOfWeek, Array<{ section: CourseSection; slot: TimeSlot }>>();
  for (const section of sections) {
    const slot = slotMap.get(section.slotId);
    if (!slot) continue;
    const list = byDay.get(slot.day) ?? [];
    list.push({ section, slot });
    byDay.set(slot.day, list);
  }

  const transitions: DailyTransitionEdge[] = [];
  for (const day of DAYS_OF_WEEK) {
    const items = byDay.get(day);
    if (!items || items.length < 2) continue;
    items.sort((a, b) => a.slot.startMinutes - b.slot.startMinutes);
    for (let i = 1; i < items.length; i++) {
      const prev = items[i - 1];
      const curr = items[i];
      const gapMinutes = Math.max(0, curr.slot.startMinutes - prev.slot.endMinutes);
      transitions.push({
        day,
        fromLabel: `${prev.section.courseCode} (${prev.slot.label})`,
        toLabel: `${curr.section.courseCode} (${curr.slot.label})`,
        gapMinutes,
        weight: Number((gapMinutes / GAP_MINUTES_PER_UNIT).toFixed(2)),
      });
    }
  }
  return transitions;
}

class MinHeap<T> {
  private data: Array<{ priority: number; value: T }> = [];

  get size(): number {
    return this.data.length;
  }

  push(priority: number, value: T): void {
    this.data.push({ priority, value });
    this.bubbleUp(this.data.length - 1);
  }

  pop(): { priority: number; value: T } | undefined {
    if (this.data.length === 0) return undefined;
    const top = this.data[0];
    const last = this.data.pop()!;
    if (this.data.length > 0) {
      this.data[0] = last;
      this.sinkDown(0);
    }
    return top;
  }

  private bubbleUp(idx: number): void {
    while (idx > 0) {
      const parent = Math.floor((idx - 1) / 2);
      if (this.data[parent].priority <= this.data[idx].priority) break;
      [this.data[parent], this.data[idx]] = [this.data[idx], this.data[parent]];
      idx = parent;
    }
  }

  private sinkDown(idx: number): void {
    const len = this.data.length;
    while (true) {
      const left = 2 * idx + 1;
      const right = 2 * idx + 2;
      let smallest = idx;
      if (left < len && this.data[left].priority < this.data[smallest].priority) smallest = left;
      if (right < len && this.data[right].priority < this.data[smallest].priority) smallest = right;
      if (smallest === idx) break;
      [this.data[smallest], this.data[idx]] = [this.data[idx], this.data[smallest]];
      idx = smallest;
    }
  }
}

/**
 * Optimizes a student's selected courses using Dijkstra's Shortest Path algorithm
 * over a Layered Weighted DAG with strictly non-negative edge weights:
 *   START -> Layer 1 (course 1 choices) -> ... -> Layer k (course k choices) -> END.
 *
 * Monotonic incremental penalties (early morning, new day, >3/day overload) live on
 * layer-to-layer transitions, while the exact non-negative daily idle-gap penalty lives
 * on the final Layer k -> END transition so every edge satisfies w(u, v) >= 0 and
 * Dijkstra guarantees the global minimum total schedule cost.
 */
export function optimizeScheduleDijkstra(
  selectedSections: CourseSection[],
  allSections: CourseSection[],
  slots: TimeSlot[],
  prefs: OptimizationPreferences = DEFAULT_PREFERENCES,
  maxExpanded = 15000
): DijkstraOptimizationResult {
  const start = performance.now();
  const slotMap = new Map(slots.map((s) => [s.id, s]));

  // Deduplicate selected courses by courseCode
  const uniqueSelected: CourseSection[] = [];
  const seenCodes = new Set<string>();
  for (const s of selectedSections) {
    if (!seenCodes.has(s.courseCode)) {
      seenCodes.add(s.courseCode);
      uniqueSelected.push(s);
    }
  }

  const originalMetrics = evaluateScheduleMetrics(uniqueSelected, slotMap, prefs);

  if (uniqueSelected.length === 0) {
    return {
      found: false,
      optimalSections: [],
      optimalSectionIds: [],
      originalMetrics,
      optimalMetrics: originalMetrics,
      savedGapMinutes: 0,
      savedCost: 0,
      changedCourses: [],
      visitedNodes: 0,
      edgesEvaluated: 0,
      distanceTable: [],
      dailyTransitions: [],
      durationMs: 0,
      message: 'Belum ada mata kuliah yang dipilih untuk dioptimasi.',
    };
  }

  // Gather parallel options per course; order single-option courses first to prune conflicts early
  const layers = uniqueSelected
    .map((orig) => {
      const opts = allSections.filter((s) => s.courseCode === orig.courseCode);
      // Put original section first for deterministic tie-breaking (prefer minimal churn on equal cost)
      const sortedOpts = opts.length > 0 ? [...opts] : [orig];
      sortedOpts.sort((a, b) => (a.id === orig.id ? -1 : b.id === orig.id ? 1 : a.id.localeCompare(b.id)));
      return { courseCode: orig.courseCode, original: orig, options: sortedOpts };
    })
    .sort((a, b) => a.options.length - b.options.length || a.courseCode.localeCompare(b.courseCode));

  const totalLayers = layers.length;

  interface DagState {
    key: string;
    layer: number; // 0 = START, 1..totalLayers, totalLayers+1 = END
    chosen: CourseSection[];
    actionLabel: string;
    edgeWeight: number;
  }

  const START_KEY = 'START';
  const END_KEY = 'END';

  const dist = new Map<string, number>();
  const bestEndSections = new Map<string, CourseSection[]>();
  const heap = new MinHeap<DagState>();

  dist.set(START_KEY, 0);
  heap.push(0, {
    key: START_KEY,
    layer: 0,
    chosen: [],
    actionLabel: 'START (Jadwal Kosong)',
    edgeWeight: 0,
  });

  const settled = new Set<string>();
  const distanceTable: DijkstraDistanceEntry[] = [];
  let visitedNodes = 0;
  let edgesEvaluated = 0;
  let foundOptimal: CourseSection[] | null = null;

  while (heap.size > 0 && visitedNodes < maxExpanded) {
    const popped = heap.pop()!;
    const currentDist = popped.priority;
    const state = popped.value;

    if (settled.has(state.key)) continue;
    settled.add(state.key);
    visitedNodes++;

    if (distanceTable.length < 28 || state.key === END_KEY) {
      distanceTable.push({
        nodeKey: state.key === START_KEY || state.key === END_KEY ? state.key : `L${state.layer}:${visitedNodes}`,
        layer: state.layer,
        actionLabel: state.actionLabel,
        edgeWeight: Number(state.edgeWeight.toFixed(2)),
        cumulativeDistance: Number(currentDist.toFixed(2)),
      });
    }

    if (state.key === END_KEY) {
      foundOptimal = bestEndSections.get(END_KEY) ?? state.chosen;
      break;
    }

    if (state.layer === totalLayers) {
      // Transition to END with exact non-negative idle gap penalty
      const metrics = evaluateScheduleMetrics(state.chosen, slotMap, prefs);
      const gapWeight = prefs.minimizeGaps ? metrics.totalGapMinutes / GAP_MINUTES_PER_UNIT : 0;
      const nextDist = currentDist + gapWeight;
      edgesEvaluated++;

      const prevBest = dist.get(END_KEY);
      if (prevBest === undefined || nextDist < prevBest) {
        dist.set(END_KEY, nextDist);
        bestEndSections.set(END_KEY, state.chosen);
        heap.push(nextDist, {
          key: END_KEY,
          layer: totalLayers + 1,
          chosen: state.chosen,
          actionLabel: `END (+penalti jeda ${metrics.totalGapMinutes} mnt)`,
          edgeWeight: gapWeight,
        });
      }
      continue;
    }

    // Expand next course layer
    const nextLayer = layers[state.layer];
    const dayCounts = new Map<DayOfWeek, number>();
    const chosenSlots: TimeSlot[] = [];
    for (const c of state.chosen) {
      const s = slotMap.get(c.slotId);
      if (s) {
        chosenSlots.push(s);
        dayCounts.set(s.day, (dayCounts.get(s.day) ?? 0) + 1);
      }
    }

    for (const option of nextLayer.options) {
      const optSlot = slotMap.get(option.slotId);
      if (!optSlot) continue;

      // Only connect conflict-free edges
      const overlaps = chosenSlots.some((existing) => slotsOverlap(existing, optSlot));
      if (overlaps) continue;

      // Strictly non-negative incremental edge weight
      let edgeWeight = 0;
      if (prefs.avoidEarlyMorning && optSlot.startMinutes < EARLY_MORNING_CUTOFF_MINUTES) {
        edgeWeight += EARLY_MORNING_WEIGHT;
      }
      const prevDayCount = dayCounts.get(optSlot.day) ?? 0;
      if (prefs.preferCompactDays && prevDayCount === 0) {
        edgeWeight += NEW_DAY_WEIGHT;
      }
      if (prefs.balanceDailyLoad && prevDayCount + 1 > 3) {
        edgeWeight += OVERLOAD_PER_EXTRA_WEIGHT;
      }
      // Tiny tie-breaker (0.0001) to prefer keeping the original class when cost is identical
      if (option.id !== nextLayer.original.id) {
        edgeWeight += 0.0001;
      }

      const nextChosen = [...state.chosen, option];
      // Canonical state key by layer + sorted occupied slotIds (collapses identical time profiles)
      const slotSignature = nextChosen
        .map((c) => c.slotId)
        .sort()
        .join(',');
      const nextKey = `${state.layer + 1}|${slotSignature}`;
      const nextDist = currentDist + edgeWeight;
      edgesEvaluated++;

      if (!settled.has(nextKey)) {
        const prevDist = dist.get(nextKey);
        if (prevDist === undefined || nextDist < prevDist) {
          dist.set(nextKey, nextDist);
          heap.push(nextDist, {
            key: nextKey,
            layer: state.layer + 1,
            chosen: nextChosen,
            actionLabel: `${option.courseCode} ${option.classLabel} (${optSlot.day} ${optSlot.label})`,
            edgeWeight,
          });
        }
      }
    }
  }

  const durationMs = Number((performance.now() - start).toFixed(3));

  if (!foundOptimal) {
    return {
      found: false,
      optimalSections: uniqueSelected,
      optimalSectionIds: uniqueSelected.map((s) => s.id),
      originalMetrics,
      optimalMetrics: originalMetrics,
      savedGapMinutes: 0,
      savedCost: 0,
      changedCourses: [],
      visitedNodes,
      edgesEvaluated,
      distanceTable,
      dailyTransitions: buildDailyTransitions(uniqueSelected, slotMap),
      durationMs,
      message:
        'Tidak ditemukan jalur bebas bentrok pada kombinasi kelas paralel mata kuliah terpilih.',
    };
  }

  // Restore original order of courses
  const optimalByCode = new Map(foundOptimal.map((s) => [s.courseCode, s]));
  const orderedOptimal = uniqueSelected.map((orig) => optimalByCode.get(orig.courseCode) ?? orig);
  const optimalMetrics = evaluateScheduleMetrics(orderedOptimal, slotMap, prefs);

  const changedCourses = uniqueSelected
    .map((orig) => {
      const next = optimalByCode.get(orig.courseCode);
      if (next && next.id !== orig.id) {
        return {
          courseCode: orig.courseCode,
          courseName: orig.name,
          from: orig,
          to: next,
        };
      }
      return null;
    })
    .filter((item): item is NonNullable<typeof item> => Boolean(item));

  const savedGapMinutes = originalMetrics.totalGapMinutes - optimalMetrics.totalGapMinutes;
  const savedCost = Number((originalMetrics.totalCost - optimalMetrics.totalCost).toFixed(2));

  const message =
    changedCourses.length === 0
      ? 'Jadwal saat ini sudah optimal (cost terendah) sesuai preferensi yang dipilih.'
      : `Dijkstra menemukan jadwal optimal dengan mengubah ${changedCourses.length} kelas paralel (hemat cost ${savedCost}${savedGapMinutes > 0 ? `, jeda ${savedGapMinutes} mnt` : ''}).`;

  return {
    found: true,
    optimalSections: orderedOptimal,
    optimalSectionIds: orderedOptimal.map((s) => s.id),
    originalMetrics,
    optimalMetrics,
    savedGapMinutes,
    savedCost,
    changedCourses,
    visitedNodes,
    edgesEvaluated,
    distanceTable,
    dailyTransitions: buildDailyTransitions(orderedOptimal, slotMap),
    durationMs,
    message,
  };
}
