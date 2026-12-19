import { describe, expect, it } from 'vitest';
import type { CourseSection, StudentRecord, TimeSlot } from '../../types/schedule';
import { getTargetSemester } from '../../utils/constants';
import {
  canAssignCourse,
  getDeferredRetakeCourses,
  getMaxSksByIps,
  getMissingRetakeCourses,
  slotsOverlap,
} from '../../utils/ipsQuota';

const SLOTS: TimeSlot[] = [
  { id: 'SEN-1', day: 'Senin', startMinutes: 450, endMinutes: 570, label: '07:30 - 09:30' },
  { id: 'SEN-1B', day: 'Senin', startMinutes: 540, endMinutes: 660, label: '09:00 - 11:00' },
  { id: 'SEN-2', day: 'Senin', startMinutes: 570, endMinutes: 690, label: '09:30 - 11:30' },
  { id: 'SEL-1', day: 'Selasa', startMinutes: 450, endMinutes: 570, label: '07:30 - 09:30' },
];

const COURSES: CourseSection[] = [
  {
    id: 'SM234101-A',
    program: 'STATISTIKA',
    courseCode: 'SM234101',
    name: 'Kalkulus I',
    sks: 3,
    year: 1,
    semester: 1,
    category: 'Wajib',
    classLabel: 'Kelas A',
    lecturer: 'Dosen A',
    room: 'T-101',
    slotId: 'SEN-1',
  },
  {
    id: 'SM234101-B',
    program: 'STATISTIKA',
    courseCode: 'SM234101',
    name: 'Kalkulus I',
    sks: 3,
    year: 1,
    semester: 1,
    category: 'Wajib',
    classLabel: 'Kelas B',
    lecturer: 'Dosen A',
    room: 'T-102',
    slotId: 'SEL-1',
  },
  {
    id: 'SS234308-A',
    program: 'STATISTIKA',
    courseCode: 'SS234308',
    name: 'Analisis Regresi',
    sks: 3,
    year: 2,
    semester: 3,
    category: 'Wajib',
    classLabel: 'Kelas A',
    lecturer: 'Dosen B',
    room: 'T-103',
    slotId: 'SEN-2',
  },
  {
    id: 'SS234311-A',
    program: 'STATISTIKA',
    courseCode: 'SS234311',
    name: 'Statistika Matematika',
    sks: 5,
    year: 2,
    semester: 3,
    category: 'Wajib',
    classLabel: 'Kelas A',
    lecturer: 'Dosen C',
    room: 'T-104',
    slotId: 'SEN-1B', // overlaps SEN-1
  },
  {
    id: 'UG234901-T',
    program: 'STATISTIKA',
    courseCode: 'UG234901',
    name: 'Agama Islam',
    sks: 2,
    year: 4,
    semester: 7,
    category: 'Agama',
    classLabel: 'Kelas Tunggal',
    lecturer: 'Dosen Agama 1',
    room: 'TW-201',
    slotId: 'SEN-2',
  },
  {
    id: 'UG234902-T',
    program: 'STATISTIKA',
    courseCode: 'UG234902',
    name: 'Agama Kristen',
    sks: 2,
    year: 4,
    semester: 7,
    category: 'Agama',
    classLabel: 'Kelas Tunggal',
    lecturer: 'Dosen Agama 2',
    room: 'TW-202',
    slotId: 'SEL-1',
  },
  {
    id: 'SS234862-B',
    program: 'STATISTIKA',
    courseCode: 'SS234862',
    name: 'Final Project',
    sks: 6,
    year: 4,
    semester: 8,
    category: 'Wajib',
    isThesis: true,
    classLabel: 'Bimbingan',
    lecturer: 'Tim TA',
    room: 'Ruang Sidang',
    slotId: 'SEL-1',
  },
];

function makeStudent(overrides: Partial<StudentRecord> = {}): StudentRecord {
  const currentSemester = overrides.currentSemester ?? 0;
  const targetSemester = overrides.targetSemester ?? getTargetSemester(currentSemester);
  return {
    id: 's1',
    program: 'STATISTIKA',
    name: 'Tester',
    nrp: '5003261001',
    ips: 3.0,
    currentSemester,
    targetSemester,
    year: Math.ceil(targetSemester / 2) as 1 | 2 | 3 | 4,
    retakeCourseCodes: [],
    assignedSectionIds: [],
    updatedAt: '2026-12-19T00:00:00Z',
    ...overrides,
  };
}

describe('ipsQuota & Academic Rules', () => {
  it('computes IPS SKS limits accurately at boundaries', () => {
    expect(getMaxSksByIps(0)).toBe(20);
    expect(getMaxSksByIps(2.99)).toBe(20);
    expect(getMaxSksByIps(3.0)).toBe(22);
    expect(getMaxSksByIps(3.49)).toBe(22);
    expect(getMaxSksByIps(3.5)).toBe(24);
    expect(getMaxSksByIps(4.0)).toBe(24);
  });

  it('detects overlapping intervals vs adjacent slots and different days', () => {
    expect(slotsOverlap(SLOTS[0], SLOTS[1])).toBe(true); // 07:30-09:30 vs 09:00-11:00
    expect(slotsOverlap(SLOTS[0], SLOTS[2])).toBe(false); // 07:30-09:30 vs 09:30-11:30 (touching only)
    expect(slotsOverlap(SLOTS[0], SLOTS[3])).toBe(false); // Senin vs Selasa
  });

  it('blocks semester 1 and 2 target students from taking upper semester courses and blocks wrong parity', () => {
    const masukSem1 = makeStudent({ currentSemester: 0 }); // target Sem 1 (Ganjil)
    expect(masukSem1.targetSemester).toBe(1);
    const res1 = canAssignCourse(masukSem1, COURSES[2], COURSES, SLOTS); // Sem 3 (Ganjil)
    expect(res1.allowed).toBe(false);
    expect(res1.reason).toBe('UPPER_SEMESTER_LOCKED');

    const masukSem2 = makeStudent({ currentSemester: 1 }); // target Sem 2 (Genap)
    expect(masukSem2.targetSemester).toBe(2);
    const wrongParity = canAssignCourse(masukSem2, COURSES[2], COURSES, SLOTS); // Sem 3 (Ganjil)
    expect(wrongParity.allowed).toBe(false);
    expect(wrongParity.reason).toBe('WRONG_SEMESTER_PARITY');

    const upperGenap = canAssignCourse(masukSem2, COURSES[6], COURSES, SLOTS); // Sem 8 (Genap)
    expect(upperGenap.allowed).toBe(false);
    expect(upperGenap.reason).toBe('UPPER_SEMESTER_LOCKED');
  });

  it('allows target semester 3+ students to take upper semester courses only in matching parity', () => {
    const masukSem3 = makeStudent({ currentSemester: 2, ips: 3.5 }); // target Sem 3 (Ganjil)
    const okGanjil = canAssignCourse(masukSem3, COURSES[4], COURSES, SLOTS); // Sem 7 Agama (Ganjil)
    expect(okGanjil.allowed).toBe(true);
    expect(okGanjil.isUpperSemester).toBe(true);

    const wrongGenap = canAssignCourse(masukSem3, COURSES[6], COURSES, SLOTS); // Sem 8 FP (Genap)
    expect(wrongGenap.allowed).toBe(false);
    expect(wrongGenap.reason).toBe('WRONG_SEMESTER_PARITY');
  });

  it('enforces mutual exclusion on Agama (2 SKS) and duplicate courseCode', () => {
    const masukSem7 = makeStudent({
      currentSemester: 6, // target Sem 7 (Ganjil)
      ips: 3.6,
      assignedSectionIds: ['UG234901-T', 'SM234101-A'],
    });
    const agama2 = canAssignCourse(masukSem7, COURSES[5], COURSES, SLOTS);
    expect(agama2.allowed).toBe(false);
    expect(agama2.reason).toBe('AGAMA_LIMIT');

    const dup = canAssignCourse(masukSem7, COURSES[1], COURSES, SLOTS);
    expect(dup.allowed).toBe(false);
    expect(dup.reason).toBe('DUPLICATE_COURSE');
  });

  it('detects time overlap conflicts, active retakes, and defers opposite-parity retakes', () => {
    const sem2Course: CourseSection = {
      id: 'SM234201-A',
      program: 'STATISTIKA',
      courseCode: 'SM234201',
      name: 'Kalkulus II',
      sks: 3,
      year: 1,
      semester: 2,
      category: 'Wajib',
      classLabel: 'Kelas A',
      lecturer: 'Dosen X',
      room: 'T-105',
      slotId: 'SEL-1',
    };
    const allCourses = [...COURSES, sem2Course];
    const masukSem3 = makeStudent({
      currentSemester: 2, // target Sem 3 (Ganjil)
      ips: 3.25,
      retakeCourseCodes: ['SM234101', 'SM234201'], // Sem 1 (Ganjil) active, Sem 2 (Genap) deferred
      assignedSectionIds: ['SS234311-A'], // SEN-1B (09:00-11:00)
    });

    expect(getMissingRetakeCourses(masukSem3, allCourses).map((c) => c.courseCode)).toEqual([
      'SM234101',
    ]);
    expect(getDeferredRetakeCourses(masukSem3, allCourses).map((c) => c.courseCode)).toEqual([
      'SM234201',
    ]);

    const conflict = canAssignCourse(masukSem3, COURSES[0], allCourses, SLOTS); // SM234101-A (SEN-1)
    expect(conflict.allowed).toBe(false);
    expect(conflict.reason).toBe('TIME_CONFLICT');
    expect(conflict.isRetake).toBe(true);
    expect(conflict.conflictingSection?.id).toBe('SS234311-A');

    const ok = canAssignCourse(masukSem3, COURSES[1], allCourses, SLOTS); // SM234101-B (SEL-1)
    expect(ok.allowed).toBe(true);
    expect(ok.isRetake).toBe(true);
  });

  it('rejects course assignment when projected SKS exceeds IPS quota', () => {
    const filler: CourseSection[] = [1, 2, 3, 4, 5, 6].map((i) => ({
      id: `F-${i}`,
      program: 'STATISTIKA',
      courseCode: `F${i}`,
      name: `Filler ${i}`,
      sks: 3,
      year: 1,
      semester: 1,
      category: 'Wajib',
      classLabel: 'Kelas A',
      lecturer: `D${i}`,
      room: `R${i}`,
      slotId: `S-${i}`,
    }));
    const slots: TimeSlot[] = [1, 2, 3, 4, 5, 6, 7].map((i) => ({
      id: `S-${i}`,
      day: 'Senin',
      startMinutes: i * 100,
      endMinutes: i * 100 + 60,
      label: `${i}`,
    }));
    const extra: CourseSection = { ...filler[0], id: 'F-7', courseCode: 'F7', sks: 3, slotId: 'S-7' };
    const all = [...filler, extra];
    const student = makeStudent({
      ips: 2.9, // max 20, currently 18 SKS
      assignedSectionIds: filler.map((f) => f.id),
    });

    const res = canAssignCourse(student, extra, all, slots);
    expect(res.allowed).toBe(false);
    expect(res.reason).toBe('SKS_EXCEEDED');
    expect(res.projectedSks).toBe(21);
    expect(res.maxSks).toBe(20);
  });
});
