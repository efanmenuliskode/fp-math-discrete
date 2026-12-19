import type { CourseSection, TimeSlot } from '../types/schedule';
import { slotsOverlap } from '../utils/ipsQuota';

export interface IndependentSetResult {
  selectedSections: CourseSection[];
  selectedSectionIds: string[];
  totalSks: number;
  maxSks: number;
  placedMandatoryCodes: string[];
  unplacedMandatoryCodes: string[];
  exploredBranches: number;
  message: string;
}

interface CourseGroup {
  groupKey: string;
  sks: number;
  isMandatory: boolean;
  isAgama: boolean;
  options: CourseSection[];
}

/**
 * Solves Maximum Weight Independent Set on the student conflict graph with a strict SKS knapsack limit.
 *
 * Mandatory courses (`mandatoryCourseCodes`, e.g., D-grade retakes) receive strictly dominant
 * lexicographical priority (weight = 1_000_000 * pinnedCount + 100 * totalSks) so they are
 * placed before optional/regular courses fill the remaining IPS SKS quota.
 */
export function solveMaxSksConflictFree(
  candidates: CourseSection[],
  slots: TimeSlot[],
  maxSks: number,
  mandatoryCourseCodes: string[] = [],
  maxBranches = 40000
): IndependentSetResult {
  const slotMap = new Map(slots.map((s) => [s.id, s]));
  const mandatorySet = new Set(mandatoryCourseCodes);

  // Deduplicate candidates by id
  const uniqueCandidates = Array.from(new Map(candidates.map((c) => [c.id, c])).values());

  // Group parallel sections by courseCode, and group all Agama courses together (mutual exclusion)
  const groupMap = new Map<string, CourseGroup>();
  for (const section of uniqueCandidates) {
    const isAgama = section.category === 'Agama';
    const groupKey = isAgama ? '__AGAMA__' : section.courseCode;
    const isMandatory = mandatorySet.has(section.courseCode);
    const existing = groupMap.get(groupKey);
    if (existing) {
      existing.options.push(section);
      existing.sks = Math.max(existing.sks, section.sks);
      if (isMandatory) existing.isMandatory = true;
    } else {
      groupMap.set(groupKey, {
        groupKey,
        sks: section.sks,
        isMandatory,
        isAgama,
        options: [section],
      });
    }
  }

  // Order: mandatory first, then descending SKS, then fewer options first (tight pruning)
  const groups = Array.from(groupMap.values()).sort((a, b) => {
    if (a.isMandatory !== b.isMandatory) return a.isMandatory ? -1 : 1;
    if (b.sks !== a.sks) return b.sks - a.sks;
    return a.options.length - b.options.length;
  });

  // Sort Agama options so mandatory Agama (if any) appears first
  for (const g of groups) {
    if (g.isAgama) {
      g.options.sort((a, b) => {
        const am = mandatorySet.has(a.courseCode) ? 1 : 0;
        const bm = mandatorySet.has(b.courseCode) ? 1 : 0;
        return bm - am || a.id.localeCompare(b.id);
      });
    }
  }

  // Suffix upper bounds for branch-and-bound pruning
  const suffixMandatory = new Array<number>(groups.length + 1).fill(0);
  const suffixSks = new Array<number>(groups.length + 1).fill(0);
  for (let i = groups.length - 1; i >= 0; i--) {
    suffixMandatory[i] = suffixMandatory[i + 1] + (groups[i].isMandatory ? 1 : 0);
    suffixSks[i] = suffixSks[i + 1] + groups[i].sks;
  }

  let bestPinned = -1;
  let bestSks = -1;
  let bestSelection: CourseSection[] = [];
  let exploredBranches = 0;

  const current: CourseSection[] = [];
  const currentSlots: TimeSlot[] = [];

  function isBetter(pinned: number, sks: number): boolean {
    if (pinned !== bestPinned) return pinned > bestPinned;
    return sks > bestSks;
  }

  function dfs(idx: number, pinned: number, sks: number): void {
    exploredBranches++;
    if (exploredBranches > maxBranches) return;

    if (isBetter(pinned, sks)) {
      bestPinned = pinned;
      bestSks = sks;
      bestSelection = [...current];
    }

    if (idx >= groups.length) return;

    // Upper-bound prune
    const maxPossiblePinned = pinned + suffixMandatory[idx];
    const maxPossibleSks = Math.min(maxSks, sks + suffixSks[idx]);
    if (maxPossiblePinned < bestPinned) return;
    if (maxPossiblePinned === bestPinned && maxPossibleSks <= bestSks) return;

    const group = groups[idx];

    // Branch 1: try picking one compatible section from this group
    for (const option of group.options) {
      if (sks + option.sks > maxSks) continue;
      const optSlot = slotMap.get(option.slotId);
      if (!optSlot) continue;

      let conflicts = false;
      for (const s of currentSlots) {
        if (slotsOverlap(s, optSlot)) {
          conflicts = true;
          break;
        }
      }
      if (conflicts) continue;

      current.push(option);
      currentSlots.push(optSlot);
      const optionIsMandatory = mandatorySet.has(option.courseCode) ? 1 : 0;
      dfs(idx + 1, pinned + optionIsMandatory, sks + option.sks);
      current.pop();
      currentSlots.pop();
    }

    // Branch 2: skip this group
    dfs(idx + 1, pinned, sks);
  }

  dfs(0, 0, 0);

  const selectedCodes = new Set(bestSelection.map((s) => s.courseCode));
  const placedMandatoryCodes = mandatoryCourseCodes.filter((code) => selectedCodes.has(code));
  const unplacedMandatoryCodes = mandatoryCourseCodes.filter((code) => !selectedCodes.has(code));
  const totalSks = bestSelection.reduce((sum, s) => sum + s.sks, 0);

  let message = `Terpilih ${bestSelection.length} mata kuliah (${totalSks} / ${maxSks} SKS) bebas bentrok.`;
  if (unplacedMandatoryCodes.length > 0) {
    message += ` Catatan: ${unplacedMandatoryCodes.join(', ')} (wajib ulang D) tidak muat akibat bentrok slot atau kuota SKS.`;
  } else if (placedMandatoryCodes.length > 0) {
    message += ` Seluruh ${placedMandatoryCodes.length} matkul wajib ulang (D) berhasil diprioritaskan.`;
  }

  return {
    selectedSections: bestSelection,
    selectedSectionIds: bestSelection.map((s) => s.id),
    totalSks,
    maxSks,
    placedMandatoryCodes,
    unplacedMandatoryCodes,
    exploredBranches,
    message,
  };
}
