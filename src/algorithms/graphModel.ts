import type { CourseSection, SemesterHalf, TimeSlot } from '../types/schedule';
import { getSectionLecturers, getSharedLecturerHalves } from '../utils/constants';
import { slotsOverlap } from '../utils/ipsQuota';

export type MasterConflictReason =
  | 'SAME_SEMESTER_MANDATORY'
  | 'SAME_RMK_ELECTIVE'
  | 'SAME_LECTURER'
  | 'SAME_ROOM';

export type StudentConflictReason =
  | 'TIME_OVERLAP'
  | 'DUPLICATE_COURSE'
  | 'AGAMA_MUTUAL_EXCLUSION';

export type ConflictReason = MasterConflictReason | StudentConflictReason;

export const CONFLICT_REASON_LABEL: Record<ConflictReason, string> = {
  SAME_SEMESTER_MANDATORY: 'Wajib Semester Sama',
  SAME_RMK_ELECTIVE: 'Pilihan RMK Sama',
  SAME_LECTURER: 'Dosen Sama (Paruh Sama)',
  SAME_ROOM: 'Ruang Sama',
  TIME_OVERLAP: 'Bentrok Waktu',
  DUPLICATE_COURSE: 'Kode MK Sama',
  AGAMA_MUTUAL_EXCLUSION: 'MK Agama (Pilih 1)',
};

export interface GraphNode {
  id: string;
  label: string;
  shortLabel: string;
  group: number; // e.g., semester
  meta?: Record<string, string | number | boolean | undefined>;
}

export interface GraphEdge<R extends string = ConflictReason> {
  id: string;
  source: string;
  target: string;
  reasons: R[];
  isCrossProgram?: boolean;
  /** Cakupan paruh 8-minggu saat terjadi konflik SAME_LECTURER. */
  lecturerOverlapScope?: SemesterHalf;
}

export interface ConflictGraph<R extends string = ConflictReason> {
  nodes: GraphNode[];
  nodeMap: Map<string, GraphNode>;
  edges: GraphEdge<R>[];
  adjacency: Map<string, GraphEdge<R>[]>;
}

function isMandatoryForCohort(section: CourseSection): boolean {
  return (
    section.category === 'Wajib' ||
    section.category === 'Wajib Universitas' ||
    section.category === 'Agama'
  );
}

function isSameParallelTrack(a: CourseSection, b: CourseSection): boolean {
  if (a.classLabel === b.classLabel) return true;
  // Single-track / guidance / Agama courses should not collide with either Kelas A or Kelas B of the same semester
  const aIsSingle =
    a.classLabel === 'Kelas Tunggal' || a.classLabel === 'Bimbingan' || a.category === 'Agama';
  const bIsSingle =
    b.classLabel === 'Kelas Tunggal' || b.classLabel === 'Bimbingan' || b.category === 'Agama';
  return aIsSingle || bIsSingle;
}

export function createGraphFromNodes<R extends string>(nodes: GraphNode[]): ConflictGraph<R> {
  const nodeMap = new Map<string, GraphNode>();
  const adjacency = new Map<string, GraphEdge<R>[]>();
  for (const node of nodes) {
    nodeMap.set(node.id, node);
    adjacency.set(node.id, []);
  }
  return { nodes, nodeMap, edges: [], adjacency };
}

export function addUndirectedEdge<R extends string>(
  graph: ConflictGraph<R>,
  u: string,
  v: string,
  reasons: R[],
  isCrossProgram = false,
  lecturerOverlapScope?: SemesterHalf
): void {
  if (u === v || reasons.length === 0) return;
  const [source, target] = u < v ? [u, v] : [v, u];
  const edge: GraphEdge<R> = {
    id: `${source}__${target}`,
    source,
    target,
    reasons,
    isCrossProgram,
    ...(lecturerOverlapScope ? { lecturerOverlapScope } : {}),
  };
  graph.edges.push(edge);
  graph.adjacency.get(source)?.push(edge);
  graph.adjacency.get(target)?.push(edge);
}

export function getNeighborId<R extends string>(edge: GraphEdge<R>, nodeId: string): string {
  return edge.source === nodeId ? edge.target : edge.source;
}

export function getNeighbors<R extends string>(
  graph: ConflictGraph<R>,
  nodeId: string
): string[] {
  const list = graph.adjacency.get(nodeId) ?? [];
  return list.map((e) => getNeighborId(e, nodeId));
}

export function getDegree<R extends string>(
  graph: ConflictGraph<R>,
  nodeId: string
): number {
  return graph.adjacency.get(nodeId)?.length ?? 0;
}

/**
 * Builds the Master Conflict Graph G = (V, E) for Graph Coloring.
 * Vertices: CourseSection items.
 * Edges: labeled with conflict reasons (same cohort mandatory, same RMK elective, same lecturer, same room).
 */
export function buildMasterConflictGraph(
  courses: CourseSection[]
): ConflictGraph<MasterConflictReason> {
  const nodes: GraphNode[] = courses.map((c) => {
    const classSuffix =
      c.classLabel === 'Kelas A'
        ? 'A'
        : c.classLabel === 'Kelas B'
          ? 'B'
          : c.classLabel === 'Bimbingan'
            ? 'TA'
            : '';
    return {
      id: c.id,
      label: `${c.courseCode} ${c.name} (${c.classLabel}) [${c.program === 'SAINS_DATA' ? 'SD' : 'STAT'}]`,
      shortLabel: classSuffix ? `${c.courseCode.slice(-3)}-${classSuffix}` : c.courseCode.slice(-3),
      group: c.semester,
      meta: {
        program: c.program,
        courseCode: c.courseCode,
        name: c.name,
        semester: c.semester,
        year: c.year,
        sks: c.sks,
        classLabel: c.classLabel,
        room: c.room,
        lab: c.lab,
        lecturer: c.lecturer,
        lecturerHalf1: c.lecturerHalf1,
        lecturerHalf2: c.lecturerHalf2,
        category: c.category,
        rmk: c.rmk,
        slotId: c.slotId,
      },
    };
  });

  const graph = createGraphFromNodes<MasterConflictReason>(nodes);

  for (let i = 0; i < courses.length; i++) {
    const a = courses[i];
    for (let j = i + 1; j < courses.length; j++) {
      const b = courses[j];
      const reasons: MasterConflictReason[] = [];

      const sameProgram = a.program === b.program;
      // Ganjil (1,3,5,7) and Genap (2,4,6,8) run in separate academic terms
      const sameParity = a.semester % 2 === b.semester % 2;

      // 1. Same semester mandatory (same program & same parallel track).
      // Mutually exclusive Agama options are allowed in the same time slot if in different rooms.
      const bothAgama = a.category === 'Agama' && b.category === 'Agama';
      if (
        sameProgram &&
        a.semester === b.semester &&
        a.courseCode !== b.courseCode &&
        !bothAgama &&
        isMandatoryForCohort(a) &&
        isMandatoryForCohort(b) &&
        isSameParallelTrack(a, b)
      ) {
        reasons.push('SAME_SEMESTER_MANDATORY');
      }

      // 2. Same RMK electives offered in the same semester & program
      if (
        sameProgram &&
        a.category === 'Pilihan' &&
        b.category === 'Pilihan' &&
        a.semester === b.semester &&
        a.courseCode !== b.courseCode &&
        a.rmk &&
        b.rmk &&
        a.rmk === b.rmk
      ) {
        reasons.push('SAME_RMK_ELECTIVE');
      }

      // 3. Same lecturer in the same term parity AND overlapping 8-week half (W1–8 vs W1–8 or W9–16 vs W9–16).
      // ALWAYS enforced across Statistika & Sains Data! Non-overlapping halves (W1–8 vs W9–16) do NOT clash.
      let lecturerOverlapScope: SemesterHalf | undefined;
      if (sameParity) {
        const shared = getSharedLecturerHalves(a, b);
        if (shared.conflict) {
          reasons.push('SAME_LECTURER');
          lecturerOverlapScope = shared.overlapScope ?? undefined;
        }
      }

      // 4. Same specific room in the same term parity (ALWAYS enforced across both programs!)
      if (
        sameParity &&
        a.room.trim().length > 0 &&
        a.room.trim().toLowerCase() === b.room.trim().toLowerCase() &&
        a.room.trim().toLowerCase() !== 'fleksibel'
      ) {
        reasons.push('SAME_ROOM');
      }

      if (reasons.length > 0) {
        addUndirectedEdge(graph, a.id, b.id, reasons, !sameProgram, lecturerOverlapScope);
      }
    }
  }

  return graph;
}

/**
 * Counts how many active master conflicts currently occur with assigned slotIds (overlapping times).
 */
export function countMasterScheduleConflicts(
  courses: CourseSection[],
  slots: TimeSlot[]
): { count: number; conflictingEdges: GraphEdge<MasterConflictReason>[] } {
  const graph = buildMasterConflictGraph(courses);
  const courseMap = new Map(courses.map((c) => [c.id, c]));
  const slotMap = new Map(slots.map((s) => [s.id, s]));
  const conflictingEdges: GraphEdge<MasterConflictReason>[] = [];

  for (const edge of graph.edges) {
    const a = courseMap.get(edge.source);
    const b = courseMap.get(edge.target);
    if (!a || !b) continue;
    if (slotsOverlap(slotMap.get(a.slotId), slotMap.get(b.slotId))) {
      conflictingEdges.push(edge);
    }
  }

  return { count: conflictingEdges.length, conflictingEdges };
}

/**
 * Counts active cross-program conflicts (Statistika vs Sains Data) sharing a lecturer or room
 * in overlapping time slots.
 */
export function countCrossProgramConflicts(
  courses: CourseSection[],
  slots: TimeSlot[]
): {
  total: number;
  lecturerConflicts: number;
  roomConflicts: number;
  edges: GraphEdge<MasterConflictReason>[];
} {
  const { conflictingEdges } = countMasterScheduleConflicts(courses, slots);
  const cross = conflictingEdges.filter((e) => e.isCrossProgram);
  let lecturerConflicts = 0;
  let roomConflicts = 0;
  for (const e of cross) {
    if (e.reasons.includes('SAME_LECTURER')) lecturerConflicts++;
    if (e.reasons.includes('SAME_ROOM')) roomConflicts++;
  }
  return { total: cross.length, lecturerConflicts, roomConflicts, edges: cross };
}

/**
 * Builds forbidden slot-color indices for `targetCourses` based on fixed `lockedCourses`
 * (e.g., the other study program) so single-program re-coloring preserves 0 cross-program
 * lecturer and room conflicts (Pre-Coloring Extension / List Coloring).
 */
export function buildForbiddenColorsFromLocked(
  targetCourses: CourseSection[],
  lockedCourses: CourseSection[],
  coloringSlots: TimeSlot[]
): Record<string, Set<number>> {
  const slotById = new Map(coloringSlots.map((s) => [s.id, s]));
  const forbidden: Record<string, Set<number>> = {};

  for (const target of targetCourses) {
    const tRoom = target.room.trim().toLowerCase();

    for (const locked of lockedCourses) {
      if (locked.id === target.id) continue;
      if (target.semester % 2 !== locked.semester % 2) continue;
      const sameLecturer = getSharedLecturerHalves(target, locked).conflict;
      const sameRoom =
        tRoom.length > 0 && tRoom !== 'fleksibel' && tRoom === locked.room.trim().toLowerCase();
      if (!sameLecturer && !sameRoom) continue;

      const lockedSlot = slotById.get(locked.slotId);
      if (!lockedSlot) continue;

      for (let colorIdx = 0; colorIdx < coloringSlots.length; colorIdx++) {
        if (slotsOverlap(coloringSlots[colorIdx], lockedSlot)) {
          if (!forbidden[target.id]) forbidden[target.id] = new Set<number>();
          forbidden[target.id].add(colorIdx);
        }
      }
    }
  }

  return forbidden;
}

/**
 * Returns lecturer names that teach at least one course (W1–8 or W9–16) in BOTH Statistika and Sains Data.
 */
export function getSharedCrossProgramLecturers(courses: CourseSection[]): string[] {
  const byLecturer = new Map<string, { display: string; programs: Set<string> }>();
  for (const c of courses) {
    const { half1, half2, isTeamTeaching } = getSectionLecturers(c);
    const names = isTeamTeaching ? [half1, half2] : [half1];
    for (const name of names) {
      const key = name.trim().toLowerCase();
      if (!key) continue;
      const entry = byLecturer.get(key) ?? { display: name.trim(), programs: new Set() };
      entry.programs.add(c.program);
      byLecturer.set(key, entry);
    }
  }
  return Array.from(byLecturer.values())
    .filter((e) => e.programs.size >= 2)
    .map((e) => e.display)
    .sort();
}

export interface ResourceClashDetail {
  section: CourseSection;
  sameLecturer: boolean;
  lecturerOverlapScope: SemesterHalf | null;
  sharedLecturers: string[];
  sameRoom: boolean;
  isCrossProgram: boolean;
}

/**
 * Checks whether a single candidate section (when adding/editing) collides in lecturer
 * (same 8-week half) or room with any other existing course across both programs.
 */
export function findResourceClashesForSection(
  candidate: {
    id?: string;
    lecturer: string;
    lecturerHalf1?: string;
    lecturerHalf2?: string;
    room: string;
    slotId: string;
    semester: number;
    program: string;
  },
  allCourses: CourseSection[],
  slots: TimeSlot[]
): ResourceClashDetail[] {
  const slotMap = new Map(slots.map((s) => [s.id, s]));
  const candSlot = slotMap.get(candidate.slotId);
  if (!candSlot) return [];
  const cRoom = candidate.room.trim().toLowerCase();
  const candParity = candidate.semester % 2;

  const clashes: ResourceClashDetail[] = [];
  for (const other of allCourses) {
    if (candidate.id && other.id === candidate.id) continue;
    if (other.semester % 2 !== candParity) continue;
    if (!slotsOverlap(candSlot, slotMap.get(other.slotId))) continue;
    const shared = getSharedLecturerHalves(candidate, other);
    const sameRoom = cRoom.length > 0 && cRoom !== 'fleksibel' && cRoom === other.room.trim().toLowerCase();
    if (shared.conflict || sameRoom) {
      clashes.push({
        section: other,
        sameLecturer: shared.conflict,
        lecturerOverlapScope: shared.overlapScope,
        sharedLecturers: shared.lecturerNames,
        sameRoom,
        isCrossProgram: other.program !== candidate.program,
      });
    }
  }
  return clashes;
}

/**
 * Builds the Student Conflict Graph for candidate/assigned sections.
 * Edge exists if time slots overlap, same courseCode, or both are Agama.
 */
export function buildStudentConflictGraph(
  sections: CourseSection[],
  slots: TimeSlot[]
): ConflictGraph<StudentConflictReason> {
  const slotMap = new Map(slots.map((s) => [s.id, s]));

  const nodes: GraphNode[] = sections.map((c) => {
    const slot = slotMap.get(c.slotId);
    const classSuffix =
      c.classLabel === 'Kelas A' ? 'A' : c.classLabel === 'Kelas B' ? 'B' : '';
    return {
      id: c.id,
      label: `${c.courseCode} ${c.name} (${c.classLabel})`,
      shortLabel: classSuffix ? `${c.courseCode.slice(-3)}-${classSuffix}` : c.courseCode.slice(-3),
      group: c.semester,
      meta: {
        courseCode: c.courseCode,
        name: c.name,
        semester: c.semester,
        sks: c.sks,
        classLabel: c.classLabel,
        room: c.room,
        slotLabel: slot ? `${slot.day} ${slot.label}` : c.slotId,
        category: c.category,
      },
    };
  });

  const graph = createGraphFromNodes<StudentConflictReason>(nodes);

  for (let i = 0; i < sections.length; i++) {
    const a = sections[i];
    const slotA = slotMap.get(a.slotId);
    for (let j = i + 1; j < sections.length; j++) {
      const b = sections[j];
      const slotB = slotMap.get(b.slotId);
      const reasons: StudentConflictReason[] = [];

      if (slotsOverlap(slotA, slotB)) {
        reasons.push('TIME_OVERLAP');
      }
      if (a.courseCode === b.courseCode) {
        reasons.push('DUPLICATE_COURSE');
      }
      if (a.category === 'Agama' && b.category === 'Agama') {
        reasons.push('AGAMA_MUTUAL_EXCLUSION');
      }

      if (reasons.length > 0) {
        addUndirectedEdge(graph, a.id, b.id, reasons);
      }
    }
  }

  return graph;
}
