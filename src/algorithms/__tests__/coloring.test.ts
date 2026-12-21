import { describe, expect, it } from 'vitest';
import {
  createDefaultCourses,
  createDefaultStudents,
  DEFAULT_ACADEMIC_TERMS,
  DEFAULT_TIME_SLOTS,
  getBalancedColoringSlots,
} from '../../data/defaultCourses';
import {
  ADJUNCT_LECTURERS,
  canonicalizeLecturerName,
  getEligibleLecturersForCourse,
  LABORATORIUM_LIST,
  PERMANENT_LECTURERS,
} from '../../data/lecturers';
import { DATA_STATISTICS_QUOTES, getNextDataQuote } from '../../data/quotes';
import type { CourseSection } from '../../types/schedule';
import {
  getSectionLecturers,
  getSemesterWeekInfoForTerm,
  getSharedLecturerHalves,
  getTermEndDate,
  SEMESTER_TOTAL_WEEKS,
} from '../../utils/constants';
import {
  countConflicts,
  runDsaturColoring,
  runGreedyColoring,
  runWelshPowellColoring,
} from '../coloring';
import {
  buildForbiddenColorsFromLocked,
  buildMasterConflictGraph,
  countCrossProgramConflicts,
  countMasterScheduleConflicts,
  getSharedCrossProgramLecturers,
} from '../graphModel';

describe('Graph Coloring, Cross-Program Constraints & Datasets', () => {
  const courses = createDefaultCourses(DEFAULT_TIME_SLOTS);
  const statCourses = courses.filter((c) => c.program === 'STATISTIKA');
  const sdCourses = courses.filter((c) => c.program === 'SAINS_DATA');
  const graph = buildMasterConflictGraph(courses);
  const slots = getBalancedColoringSlots(DEFAULT_TIME_SLOTS);

  it('imports 78 Statistika MK, 60 Sains Data MK (Sem I–VIII), 35 permanent lecturers, 2 adjuncts, and 5 labs', () => {
    expect(new Set(courses.map((c) => c.id)).size).toBe(courses.length); // no duplicate section IDs
    expect(new Set(statCourses.map((c) => c.courseCode)).size).toBe(78);
    expect(new Set(sdCourses.map((c) => c.courseCode)).size).toBe(60);

    // Sains Data now spans all 4 academic years & semesters 1–8
    expect(new Set(sdCourses.map((c) => c.year))).toEqual(new Set([1, 2, 3, 4]));
    expect(new Set(sdCourses.map((c) => c.semester))).toEqual(new Set([1, 2, 3, 4, 5, 6, 7, 8]));

    const agama = statCourses.filter((c) => c.category === 'Agama');
    expect(agama.length).toBe(6);
    expect(agama.every((a) => a.sks === 2)).toBe(true);

    const sdAgama = sdCourses.filter((c) => c.category === 'Agama');
    expect(sdAgama.length).toBe(6);
    expect(sdAgama.every((a) => a.sks === 2)).toBe(true);

    const sdPilihan = sdCourses.filter((c) => c.category === 'Pilihan');
    expect(sdPilihan.length).toBe(11);

    const fp = statCourses.find((c) => c.courseCode === 'SS234862');
    expect(fp?.sks).toBe(6);
    expect(fp?.isThesis).toBe(true);

    const sdTa = sdCourses.find((c) => c.courseCode === 'SD234801');
    expect(sdTa?.sks).toBe(6);
    expect(sdTa?.isThesis).toBe(true);

    const sdKp = sdCourses.find((c) => c.courseCode === 'SD234702');
    expect(sdKp?.sks).toBe(2);
    expect(sdKp?.isThesis).toBe(true);

    expect(PERMANENT_LECTURERS.length).toBe(35);
    expect(ADJUNCT_LECTURERS.length).toBe(2);
    expect(LABORATORIUM_LIST.length).toBe(5);

    const sharedLecturers = getSharedCrossProgramLecturers(courses);
    expect(sharedLecturers.length).toBeGreaterThan(5);

    const initialConflicts = countMasterScheduleConflicts(courses, DEFAULT_TIME_SLOTS);
    expect(initialConflicts.count).toBe(0);

    const cross = countCrossProgramConflicts(courses, DEFAULT_TIME_SLOTS);
    expect(cross.total).toBe(0);
    expect(cross.lecturerConflicts).toBe(0);
    expect(cross.roomConflicts).toBe(0);
  });

  it('assigns real 2-lecturer team-teaching pairs (W1-8 & W9-16) from matkul_dan_dosen JSON and canonicalizes names', () => {
    // Canonicalizes spelling/title variants and includes the 4 newly synced permanent lecturers
    expect(canonicalizeLecturerName('Dr. Ir. Setiawan, M.S.')).toBe('Prof. Dr. Ir. Setiawan, M.S.');
    expect(canonicalizeLecturerName('Widhianingsih Tintrim Dwi Ary, S.Si, M.Stat, Ph.D.')).toBe(
      'Tintrim Dwi Ary Widhianingsih, S.Si., M.Stat., Ph.D.'
    );
    expect(PERMANENT_LECTURERS.some((l) => l.nama.includes('Vita Ratnasari'))).toBe(true);
    expect(PERMANENT_LECTURERS.some((l) => l.nama.includes('Erma Oktania Permatasari'))).toBe(true);
    expect(PERMANENT_LECTURERS.some((l) => l.nama.includes('Hasri Wiji Aqsari'))).toBe(true);
    expect(PERMANENT_LECTURERS.some((l) => l.nama.includes('Naufal Luthfan Tasbihi'))).toBe(true);

    // Typo alias in curriculum JSON ("Epidemologi" -> "Epidemiologi") still resolves 3 official lecturers
    const bioPool = getEligibleLecturersForCourse(
      'STATISTIKA',
      'Pengantar Biostatistika dan Epidemologi'
    );
    expect(bioPool.length).toBe(3);

    // Multi-lecturer course gets 2 distinct lecturers per class from its official pool
    const matdisA = sdCourses.find((c) => c.id === 'SD234301-A')!;
    const matdisB = sdCourses.find((c) => c.id === 'SD234301-B')!;
    const matdisPool = getEligibleLecturersForCourse('SAINS_DATA', 'Matematika Diskrit');
    expect(matdisPool.length).toBe(2);
    const lecA = getSectionLecturers(matdisA);
    const lecB = getSectionLecturers(matdisB);
    expect(lecA.isTeamTeaching).toBe(true);
    expect(lecB.isTeamTeaching).toBe(true);
    expect(matdisPool).toContain(lecA.half1);
    expect(matdisPool).toContain(lecA.half2);
    expect(lecA.half1).not.toBe(lecA.half2);
    // Swapped halves across A & B when pool size is 2
    expect(lecA.half1).not.toBe(lecB.half1);
    expect(lecA.half2).not.toBe(lecB.half2);

    // Single-lecturer course uses 1 lecturer for full 16 weeks
    const dwA = sdCourses.find((c) => c.id === 'SD234303-A')!;
    const dwB = sdCourses.find((c) => c.id === 'SD234303-B')!;
    expect(getSectionLecturers(dwA).isTeamTeaching).toBe(false);
    expect(dwA.slotId).not.toBe(dwB.slotId);

    // Every section with an official non-empty pool draws exclusively from that pool
    for (const c of courses) {
      if (c.isThesis) continue;
      const pool = getEligibleLecturersForCourse(c.program, c.name);
      if (pool.length === 0) continue;
      const lec = getSectionLecturers(c);
      expect(pool).toContain(lec.half1);
      expect(pool).toContain(lec.half2);
      if (pool.length >= 2) {
        expect(lec.isTeamTeaching).toBe(true);
        expect(lec.half1).not.toBe(lec.half2);
      }
    }
  });

  it('only flags SAME_LECTURER conflict when halves (W1-8 vs W9-16) overlap', () => {
    const mk = (id: string, room: string, h1: string, h2?: string): CourseSection => ({
      id,
      program: 'STATISTIKA',
      courseCode: id,
      name: id,
      sks: 3,
      year: 3,
      semester: 7,
      category: 'Pilihan',
      classLabel: 'Kelas Tunggal',
      lecturer: h1,
      lecturerHalf1: h1,
      lecturerHalf2: h2,
      room,
      slotId: 'SEN-1',
    });

    const c1 = mk('C1', 'T-101', 'Dosen A', 'Dosen B');
    const c2 = mk('C2', 'T-102', 'Dosen C', 'Dosen A'); // Dosen A in W9-16 vs W1-8 -> NO clash!
    const c3 = mk('C3', 'T-103', 'Dosen A', 'Dosen D'); // Dosen A in W1-8 vs W1-8 -> CLASH!
    const c4 = mk('C4', 'T-104', 'Dosen B'); // full W1-16 -> clashes with c1 on W9-16

    expect(getSharedLecturerHalves(c1, c2).conflict).toBe(false);
    expect(getSharedLecturerHalves(c1, c3).overlapScope).toBe('W1_W8');
    expect(getSharedLecturerHalves(c1, c4).overlapScope).toBe('W9_W16');

    const g = buildMasterConflictGraph([c1, c2, c3, c4]);
    expect(g.edges.some((e) => e.id === 'C1__C2')).toBe(false);
    expect(g.edges.find((e) => e.id === 'C1__C3')?.lecturerOverlapScope).toBe('W1_W8');
    expect(g.edges.find((e) => e.id === 'C1__C4')?.lecturerOverlapScope).toBe('W9_W16');
  });

  it('bounds each academic term strictly to 16 weeks (W1-8 Paruh 1, W9-16 Paruh 2) and seeds both Ganjil & Genap students', () => {
    const ganjil = DEFAULT_ACADEMIC_TERMS.GANJIL;
    expect(ganjil.totalWeeks).toBe(SEMESTER_TOTAL_WEEKS);
    expect(getTermEndDate(ganjil)).toBe('2026-12-20');

    expect(getSemesterWeekInfoForTerm('2026-08-30', 'GANJIL', ganjil)).toBeNull();
    const w1 = getSemesterWeekInfoForTerm('2026-08-31', 'GANJIL', ganjil);
    expect(w1?.weekNumber).toBe(1);
    expect(w1?.half).toBe('W1_W8');

    const w8 = getSemesterWeekInfoForTerm('2026-10-21', 'GANJIL', ganjil);
    expect(w8?.weekNumber).toBe(8);
    expect(w8?.isUtsWeek).toBe(true);
    expect(w8?.half).toBe('W1_W8');

    const w9 = getSemesterWeekInfoForTerm('2026-10-26', 'GANJIL', ganjil);
    expect(w9?.weekNumber).toBe(9);
    expect(w9?.half).toBe('W9_W16');

    const w16 = getSemesterWeekInfoForTerm('2026-12-20', 'GANJIL', ganjil);
    expect(w16?.weekNumber).toBe(16);
    expect(w16?.isUasWeek).toBe(true);

    expect(getSemesterWeekInfoForTerm('2026-12-21', 'GANJIL', ganjil)).toBeNull();

    const students = createDefaultStudents(courses, DEFAULT_TIME_SLOTS);
    expect(students.some((s) => s.targetSemester % 2 === 1)).toBe(true);
    expect(students.some((s) => s.targetSemester % 2 === 0)).toBe(true);
  });

  it('produces 0 conflicts for Greedy, Welsh-Powell, and DSATUR on combined 2-program graph', () => {
    const greedy = runGreedyColoring(graph, slots);
    const wp = runWelshPowellColoring(graph, slots);
    const dsatur = runDsaturColoring(graph, slots);

    for (const res of [greedy, wp, dsatur]) {
      expect(res.conflicts).toBe(0);
      expect(countConflicts(graph, res.colorMap)).toBe(0);
      expect(Object.keys(res.colorMap).length).toBe(graph.nodes.length);
      expect(res.steps.length).toBe(graph.nodes.length);
      expect(res.exceedsSlotCount).toBe(0);
      expect(res.colorsUsed).toBeLessThanOrEqual(slots.length);

      for (const edge of graph.edges) {
        expect(res.colorMap[edge.source]).not.toBe(res.colorMap[edge.target]);
      }
    }
  });

  it('keeps 0 cross-program lecturer & room conflicts when re-coloring Sains Data with Statistika locked', () => {
    const sdGraph = buildMasterConflictGraph(sdCourses);
    const forbiddenColors = buildForbiddenColorsFromLocked(sdCourses, statCourses, slots);
    expect(Object.keys(forbiddenColors).length).toBeGreaterThan(0);

    for (const runner of [runGreedyColoring, runWelshPowellColoring, runDsaturColoring]) {
      const res = runner(sdGraph, slots, { forbiddenColors });
      expect(res.conflicts).toBe(0);
      expect(res.exceedsSlotCount).toBe(0);

      const merged = [
        ...statCourses,
        ...sdCourses.map((c) => ({ ...c, slotId: res.slotAssignment[c.id] ?? c.slotId })),
      ];
      const cross = countCrossProgramConflicts(merged, DEFAULT_TIME_SLOTS);
      expect(cross.total).toBe(0);
      expect(cross.lecturerConflicts).toBe(0);
      expect(cross.roomConflicts).toBe(0);
    }
  });

  it('keeps 0 cross-program conflicts globally when re-coloring only Ganjil Sains Data (no false Ganjil-vs-Genap clashes)', () => {
    const sdGanjil = sdCourses.filter((c) => c.semester % 2 === 1);
    const statGanjil = statCourses.filter((c) => c.semester % 2 === 1);
    const forbidden = buildForbiddenColorsFromLocked(sdGanjil, statGanjil, slots);
    const res = runDsaturColoring(buildMasterConflictGraph(sdGanjil), slots, {
      forbiddenColors: forbidden,
    });
    expect(res.conflicts).toBe(0);

    const mergedAll = courses.map((c) =>
      res.slotAssignment[c.id] ? { ...c, slotId: res.slotAssignment[c.id] } : c
    );
    expect(countCrossProgramConflicts(mergedAll, DEFAULT_TIME_SLOTS).total).toBe(0);
    expect(countMasterScheduleConflicts(mergedAll, DEFAULT_TIME_SLOTS).count).toBe(0);
  });

  it('provides >= 30 unique famous quotes and never returns the same quote back-to-back', () => {
    expect(DATA_STATISTICS_QUOTES.length).toBeGreaterThanOrEqual(30);
    let prev = getNextDataQuote();
    for (let i = 0; i < 40; i++) {
      const next = getNextDataQuote(prev);
      expect(next).not.toBe(prev);
      expect(next).toContain('—');
      prev = next;
    }
  });
});
