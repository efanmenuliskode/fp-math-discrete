import type {
  AcademicYear,
  ActiveSemesterParity,
  CourseCatalogSummary,
  CourseSection,
  SemesterNumber,
  StudentRecord,
  TimeSlot,
} from '../types/schedule';
import { getSemesterParity, getSemesterParityLabel } from './constants';

export type AssignBlockReason =
  | 'ALREADY_ASSIGNED'
  | 'DUPLICATE_COURSE'
  | 'WRONG_SEMESTER_PARITY'
  | 'AGAMA_LIMIT'
  | 'UPPER_SEMESTER_LOCKED'
  | 'SKS_EXCEEDED'
  | 'TIME_CONFLICT';

export interface AssignCheckResult {
  allowed: boolean;
  reason?: AssignBlockReason;
  message?: string;
  conflictingSection?: CourseSection;
  conflictingSections: CourseSection[];
  isRetake: boolean;
  isUpperSemester: boolean;
  isWrongParity: boolean;
  targetParity: ActiveSemesterParity;
  currentSks: number;
  projectedSks: number;
  maxSks: number;
}

export function getMaxSksByIps(ips: number): number {
  const clamped = Number.isFinite(ips) ? Math.max(0, Math.min(4, ips)) : 0;
  if (clamped < 3.0) return 20;
  if (clamped < 3.5) return 22;
  return 24;
}

export function getIpsTierLabel(ips: number): string {
  const clamped = Number.isFinite(ips) ? Math.max(0, Math.min(4, ips)) : 0;
  if (clamped < 3.0) return 'IPS < 3.00 • Maks 20 SKS';
  if (clamped < 3.5) return 'IPS 3.00–3.49 • Maks 22 SKS';
  return 'IPS ≥ 3.50 • Maks 24 SKS';
}

export function getYearFromSemester(semester: SemesterNumber): AcademicYear {
  return Math.ceil(semester / 2) as AcademicYear;
}

export function isUpperSemesterAllowed(targetSemester: SemesterNumber): boolean {
  return targetSemester >= 3;
}

export function getStudentTargetParity(student: Pick<StudentRecord, 'targetSemester'>): ActiveSemesterParity {
  return getSemesterParity(student.targetSemester);
}

export function slotsOverlap(
  slotA: TimeSlot | undefined,
  slotB: TimeSlot | undefined
): boolean {
  if (!slotA || !slotB) return false;
  if (slotA.day !== slotB.day) return false;
  return slotA.startMinutes < slotB.endMinutes && slotB.startMinutes < slotA.endMinutes;
}

export function getStudentAssignedSections(
  student: StudentRecord,
  allCourses: CourseSection[]
): CourseSection[] {
  const map = new Map(allCourses.map((c) => [c.id, c]));
  return student.assignedSectionIds
    .map((id) => map.get(id))
    .filter((c): c is CourseSection => Boolean(c));
}

export function getStudentTotalSks(
  student: StudentRecord,
  allCourses: CourseSection[]
): number {
  return getStudentAssignedSections(student, allCourses).reduce(
    (sum, section) => sum + section.sks,
    0
  );
}

export function getMissingRetakeCourses(
  student: StudentRecord,
  allCourses: CourseSection[],
  onlyMatchingParity = true
): CourseCatalogSummary[] {
  const assigned = getStudentAssignedSections(student, allCourses);
  const assignedCodes = new Set(assigned.map((c) => c.courseCode));
  const targetParity = getSemesterParity(student.targetSemester);
  const missing: CourseCatalogSummary[] = [];
  const seen = new Set<string>();

  for (const code of student.retakeCourseCodes) {
    if (seen.has(code) || assignedCodes.has(code)) continue;
    seen.add(code);
    const sample = allCourses.find((c) => c.courseCode === code);
    if (sample) {
      if (onlyMatchingParity && getSemesterParity(sample.semester) !== targetParity) continue;
      missing.push({
        courseCode: sample.courseCode,
        name: sample.name,
        sks: sample.sks,
        semester: sample.semester,
        year: sample.year,
        category: sample.category,
        rmk: sample.rmk,
      });
    } else if (!onlyMatchingParity) {
      missing.push({
        courseCode: code,
        name: code,
        sks: 0,
        semester: 1,
        year: 1,
        category: 'Wajib',
      });
    }
  }

  return missing.sort((a, b) => a.semester - b.semester || a.courseCode.localeCompare(b.courseCode));
}

/**
 * Retake (nilai D) yang berasal dari periode berlawanan (mis. MK Ganjil saat target Genap),
 * sehingga ditunda sampai periode Ganjil/Genap berikutnya.
 */
export function getDeferredRetakeCourses(
  student: StudentRecord,
  allCourses: CourseSection[]
): CourseCatalogSummary[] {
  const targetParity = getSemesterParity(student.targetSemester);
  const assigned = getStudentAssignedSections(student, allCourses);
  const assignedCodes = new Set(assigned.map((c) => c.courseCode));
  const deferred: CourseCatalogSummary[] = [];
  const seen = new Set<string>();

  for (const code of student.retakeCourseCodes) {
    if (seen.has(code) || assignedCodes.has(code)) continue;
    seen.add(code);
    const sample = allCourses.find((c) => c.courseCode === code);
    if (!sample) continue;
    if (getSemesterParity(sample.semester) === targetParity) continue;
    deferred.push({
      courseCode: sample.courseCode,
      name: sample.name,
      sks: sample.sks,
      semester: sample.semester,
      year: sample.year,
      category: sample.category,
      rmk: sample.rmk,
    });
  }

  return deferred.sort((a, b) => a.semester - b.semester || a.courseCode.localeCompare(b.courseCode));
}

export function getUniqueCourseCatalog(allCourses: CourseSection[]): CourseCatalogSummary[] {
  const map = new Map<string, CourseCatalogSummary>();
  for (const c of allCourses) {
    if (!map.has(c.courseCode)) {
      map.set(c.courseCode, {
        courseCode: c.courseCode,
        name: c.name,
        sks: c.sks,
        semester: c.semester,
        year: c.year,
        category: c.category,
        rmk: c.rmk,
      });
    }
  }
  return Array.from(map.values()).sort(
    (a, b) => a.semester - b.semester || a.courseCode.localeCompare(b.courseCode)
  );
}

export function findConflictingAssignedSections(
  candidate: CourseSection,
  assignedSections: CourseSection[],
  slots: TimeSlot[]
): CourseSection[] {
  const slotMap = new Map(slots.map((s) => [s.id, s]));
  const candidateSlot = slotMap.get(candidate.slotId);
  if (!candidateSlot) return [];

  return assignedSections.filter((other) => {
    if (other.id === candidate.id || other.courseCode === candidate.courseCode) return false;
    return slotsOverlap(candidateSlot, slotMap.get(other.slotId));
  });
}

export function canAssignCourse(
  student: StudentRecord,
  candidate: CourseSection,
  allCourses: CourseSection[],
  slots: TimeSlot[]
): AssignCheckResult {
  const assigned = getStudentAssignedSections(student, allCourses);
  const currentSks = assigned.reduce((sum, s) => sum + s.sks, 0);
  const maxSks = getMaxSksByIps(student.ips);
  const projectedSks = currentSks + candidate.sks;
  const targetSem = student.targetSemester;
  const targetParity = getSemesterParity(targetSem);
  const candidateParity = getSemesterParity(candidate.semester);
  const isWrongParity = candidateParity !== targetParity;
  const isRetake = student.retakeCourseCodes.includes(candidate.courseCode);
  const isUpperSemester = candidate.semester > targetSem;
  const conflictingSections = findConflictingAssignedSections(candidate, assigned, slots);

  if (student.assignedSectionIds.includes(candidate.id)) {
    return {
      allowed: false,
      reason: 'ALREADY_ASSIGNED',
      message: 'Sesi ini sudah masuk ke jadwal mahasiswa.',
      conflictingSections: [],
      isRetake,
      isUpperSemester,
      isWrongParity,
      targetParity,
      currentSks,
      projectedSks: currentSks,
      maxSks,
    };
  }

  if (isWrongParity) {
    return {
      allowed: false,
      reason: 'WRONG_SEMESTER_PARITY',
      message: `MK Semester ${candidate.semester} (${getSemesterParityLabel(candidateParity)}) tidak ditawarkan pada target Semester ${targetSem} (${getSemesterParityLabel(targetParity)}).`,
      conflictingSections,
      isRetake,
      isUpperSemester,
      isWrongParity,
      targetParity,
      currentSks,
      projectedSks,
      maxSks,
    };
  }

  const sameCourse = assigned.find((s) => s.courseCode === candidate.courseCode);
  if (sameCourse) {
    return {
      allowed: false,
      reason: 'DUPLICATE_COURSE',
      message: `Sudah mengambil ${sameCourse.courseCode} (${sameCourse.classLabel}).`,
      conflictingSection: sameCourse,
      conflictingSections,
      isRetake,
      isUpperSemester,
      isWrongParity,
      targetParity,
      currentSks,
      projectedSks: currentSks,
      maxSks,
    };
  }

  if (candidate.category === 'Agama') {
    const existingAgama = assigned.find((s) => s.category === 'Agama');
    if (existingAgama) {
      return {
        allowed: false,
        reason: 'AGAMA_LIMIT',
        message: `Maksimal 1 MK Agama (sudah mengambil ${existingAgama.name}).`,
        conflictingSection: existingAgama,
        conflictingSections,
        isRetake,
        isUpperSemester,
        isWrongParity,
        targetParity,
        currentSks,
        projectedSks,
        maxSks,
      };
    }
  }

  if (!isUpperSemesterAllowed(targetSem) && isUpperSemester) {
    return {
      allowed: false,
      reason: 'UPPER_SEMESTER_LOCKED',
      message: `Target Semester 1 & 2 belum diperbolehkan mengambil mata kuliah semester atas (Sem ${candidate.semester}).`,
      conflictingSections,
      isRetake,
      isUpperSemester,
      isWrongParity,
      targetParity,
      currentSks,
      projectedSks,
      maxSks,
    };
  }

  if (projectedSks > maxSks) {
    return {
      allowed: false,
      reason: 'SKS_EXCEEDED',
      message: `Melebihi kuota IPS (${projectedSks} / ${maxSks} SKS).`,
      conflictingSection: conflictingSections[0],
      conflictingSections,
      isRetake,
      isUpperSemester,
      isWrongParity,
      targetParity,
      currentSks,
      projectedSks,
      maxSks,
    };
  }

  if (conflictingSections.length > 0) {
    const names = conflictingSections.map((s) => `${s.name} (${s.classLabel})`).join(', ');
    return {
      allowed: false,
      reason: 'TIME_CONFLICT',
      message: `Bentrok waktu dengan ${names}.`,
      conflictingSection: conflictingSections[0],
      conflictingSections,
      isRetake,
      isUpperSemester,
      isWrongParity,
      targetParity,
      currentSks,
      projectedSks,
      maxSks,
    };
  }

  return {
    allowed: true,
    conflictingSections: [],
    isRetake,
    isUpperSemester,
    isWrongParity,
    targetParity,
    currentSks,
    projectedSks,
    maxSks,
  };
}
