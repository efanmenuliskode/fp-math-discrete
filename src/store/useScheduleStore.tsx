import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import {
  createInitialScheduleState,
  DEFAULT_ACADEMIC_TERMS,
  DEFAULT_RECEIPT_SETTINGS,
  DEFAULT_TIME_SLOTS,
  STATE_VERSION,
  STORAGE_KEY,
} from '../data/defaultCourses';
import { getInitialDataQuote } from '../data/quotes';
import type {
  ActiveSemesterParity,
  CompletedSemester,
  CourseSection,
  ReceiptSettings,
  ScheduleState,
  SemesterNumber,
  SpecialEvent,
  StudentRecord,
  StudyProgram,
  TermScheduleConfig,
  TimeSlot,
} from '../types/schedule';
import {
  formatSectionLecturer,
  getMondayOfIsoWeek,
  getTargetSemester,
  parseIsoDateUtc,
} from '../utils/constants';
import { getYearFromSemester } from '../utils/ipsQuota';

interface ToastMessage {
  id: number;
  text: string;
  tone: 'info' | 'success' | 'warning' | 'error';
}

interface ScheduleContextValue {
  state: ScheduleState;
  slotMap: Map<string, TimeSlot>;
  toast: ToastMessage | null;
  notify: (text: string, tone?: ToastMessage['tone']) => void;
  dismissToast: () => void;
  // Courses
  addCourse: (course: Omit<CourseSection, 'id'> & { id?: string }) => void;
  updateCourse: (course: CourseSection) => void;
  deleteCourse: (courseId: string) => void;
  applySlotAssignments: (slotAssignment: Record<string, string>) => void;
  // Students
  addStudent: (payload: {
    program: StudyProgram;
    name: string;
    nrp: string;
    ips: number;
    currentSemester: CompletedSemester;
  }) => StudentRecord;
  updateStudent: (student: StudentRecord) => void;
  deleteStudent: (studentId: string) => void;
  // Academic Terms (16 weeks per semester)
  updateAcademicTerm: (
    parity: ActiveSemesterParity,
    patch: Partial<Pick<TermScheduleConfig, 'label' | 'startDate'>>
  ) => void;
  // Special Events
  addSpecialEvent: (event: Omit<SpecialEvent, 'id'>) => void;
  updateSpecialEvent: (event: SpecialEvent) => void;
  deleteSpecialEvent: (eventId: string) => void;
  // Receipt
  updateReceiptSettings: (patch: Partial<ReceiptSettings>) => void;
  // Persistence
  exportJson: () => string;
  importJson: (raw: string) => { ok: boolean; error?: string };
  resetDefault: () => void;
}

const ScheduleContext = createContext<ScheduleContextValue | null>(null);

function normalizeTerm(
  raw: Partial<TermScheduleConfig> | undefined,
  fallback: TermScheduleConfig
): TermScheduleConfig {
  const startRaw = typeof raw?.startDate === 'string' && parseIsoDateUtc(raw.startDate)
    ? getMondayOfIsoWeek(raw.startDate)
    : fallback.startDate;
  return {
    label: raw?.label?.trim() || fallback.label,
    startDate: startRaw,
    totalWeeks: 16,
  };
}

function normalizeState(parsed: Partial<ScheduleState>): ScheduleState {
  return {
    version: STATE_VERSION,
    courses: (parsed.courses ?? []).map((c) => {
      const h1 = (c.lecturerHalf1 ?? c.lecturer ?? '').trim();
      const h2Raw = (c.lecturerHalf2 ?? '').trim();
      const h2 = h2Raw && h2Raw.toLowerCase() !== h1.toLowerCase() ? h2Raw : undefined;
      return {
        ...c,
        program: (c.program === 'SAINS_DATA' ? 'SAINS_DATA' : 'STATISTIKA') as StudyProgram,
        lecturer: c.lecturerHalf1 !== undefined ? formatSectionLecturer(h1, h2) : c.lecturer,
        lecturerHalf1: h1 || undefined,
        lecturerHalf2: h2,
      };
    }),
    students: (parsed.students ?? []).map((s) => {
      const rawCurrent = Number(s.currentSemester ?? 0);
      const hasExplicitTarget =
        typeof s.targetSemester === 'number' && s.targetSemester >= 1 && s.targetSemester <= 8;
      const targetSemester = (
        hasExplicitTarget
          ? Math.max(1, Math.min(8, Math.round(s.targetSemester)))
          : Math.max(1, Math.min(8, Math.round(rawCurrent || 1)))
      ) as SemesterNumber;
      const currentSemester = (
        hasExplicitTarget
          ? Math.max(0, Math.min(8, Math.round(rawCurrent)))
          : Math.max(0, targetSemester - 1)
      ) as CompletedSemester;
      return {
        ...s,
        program: (s.program === 'SAINS_DATA' ? 'SAINS_DATA' : 'STATISTIKA') as StudyProgram,
        currentSemester,
        targetSemester,
        year: getYearFromSemester(targetSemester),
        retakeCourseCodes: Array.isArray(s.retakeCourseCodes) ? s.retakeCourseCodes : [],
        assignedSectionIds: Array.isArray(s.assignedSectionIds) ? s.assignedSectionIds : [],
      };
    }),
    specialEvents: (parsed.specialEvents ?? []).map((e) => ({
      ...e,
      program:
        e.program === 'STATISTIKA' || e.program === 'SAINS_DATA' || e.program === 'ALL'
          ? e.program
          : 'ALL',
    })),
    timeSlots:
      Array.isArray(parsed.timeSlots) && parsed.timeSlots.length > 0
        ? parsed.timeSlots
        : DEFAULT_TIME_SLOTS,
    academicTerms: {
      GANJIL: normalizeTerm(parsed.academicTerms?.GANJIL, DEFAULT_ACADEMIC_TERMS.GANJIL),
      GENAP: normalizeTerm(parsed.academicTerms?.GENAP, DEFAULT_ACADEMIC_TERMS.GENAP),
    },
    receiptSettings: {
      ...DEFAULT_RECEIPT_SETTINGS,
      ...(parsed.receiptSettings ?? {}),
      autoRotateQuote: parsed.receiptSettings?.autoRotateQuote ?? true,
      footerQuote: parsed.receiptSettings?.footerQuote || getInitialDataQuote(),
    },
  };
}

function loadInitialState(): ScheduleState {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return createInitialScheduleState();
    const parsed = JSON.parse(raw) as Partial<ScheduleState>;
    if (
      !parsed ||
      !Array.isArray(parsed.courses) ||
      !Array.isArray(parsed.students) ||
      !Array.isArray(parsed.specialEvents)
    ) {
      return createInitialScheduleState();
    }
    return normalizeState(parsed);
  } catch {
    return createInitialScheduleState();
  }
}

export const ScheduleProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [state, setState] = useState<ScheduleState>(() => loadInitialState());
  const [toast, setToast] = useState<ToastMessage | null>(null);

  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch {
      // Ignore storage quota errors in restricted browsing modes
    }
  }, [state]);

  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => setToast(null), 4000);
    return () => window.clearTimeout(timer);
  }, [toast]);

  const notify = useCallback((text: string, tone: ToastMessage['tone'] = 'info') => {
    setToast({ id: Date.now(), text, tone });
  }, []);

  const dismissToast = useCallback(() => setToast(null), []);

  const slotMap = useMemo(
    () => new Map(state.timeSlots.map((slot) => [slot.id, slot])),
    [state.timeSlots]
  );

  const addCourse = useCallback((payload: Omit<CourseSection, 'id'> & { id?: string }) => {
    const prefix = payload.program === 'SAINS_DATA' ? 'SD-' : '';
    const id =
      payload.id?.trim() ||
      `${prefix}${payload.courseCode.trim().toUpperCase()}-${Date.now().toString(36).toUpperCase()}`;
    const next: CourseSection = {
      ...payload,
      id,
      courseCode: payload.courseCode.trim().toUpperCase(),
      year: getYearFromSemester(payload.semester),
    };
    setState((prev) => ({ ...prev, courses: [...prev.courses, next] }));
  }, []);

  const updateCourse = useCallback((course: CourseSection) => {
    const normalized: CourseSection = {
      ...course,
      courseCode: course.courseCode.trim().toUpperCase(),
      year: getYearFromSemester(course.semester),
    };
    setState((prev) => ({
      ...prev,
      courses: prev.courses.map((c) => (c.id === normalized.id ? normalized : c)),
    }));
  }, []);

  const deleteCourse = useCallback((courseId: string) => {
    setState((prev) => ({
      ...prev,
      courses: prev.courses.filter((c) => c.id !== courseId),
      students: prev.students.map((s) => ({
        ...s,
        assignedSectionIds: s.assignedSectionIds.filter((id) => id !== courseId),
      })),
    }));
  }, []);

  const applySlotAssignments = useCallback((slotAssignment: Record<string, string>) => {
    setState((prev) => ({
      ...prev,
      courses: prev.courses.map((c) =>
        slotAssignment[c.id] ? { ...c, slotId: slotAssignment[c.id] } : c
      ),
    }));
  }, []);

  const addStudent = useCallback(
    (payload: {
      program: StudyProgram;
      name: string;
      nrp: string;
      ips: number;
      currentSemester: CompletedSemester;
    }) => {
      const clampedIps = Math.max(0, Math.min(4, Number(payload.ips) || 0));
      const targetSemester = getTargetSemester(payload.currentSemester);
      const newStudent: StudentRecord = {
        id: `stu-${Date.now().toString(36)}`,
        program: payload.program,
        name: payload.name.trim() || 'Mahasiswa Baru',
        nrp: payload.nrp.trim() || (payload.program === 'SAINS_DATA' ? '5054261000' : '5003261000'),
        ips: Number(clampedIps.toFixed(2)),
        currentSemester: payload.currentSemester,
        targetSemester,
        year: getYearFromSemester(targetSemester),
        retakeCourseCodes: [],
        assignedSectionIds: [],
        updatedAt: new Date().toISOString(),
      };
      setState((prev) => ({ ...prev, students: [...prev.students, newStudent] }));
      return newStudent;
    },
    []
  );

  const updateStudent = useCallback((student: StudentRecord) => {
    const clampedIps = Math.max(0, Math.min(4, Number(student.ips) || 0));
    const targetSemester = getTargetSemester(student.currentSemester);
    const normalized: StudentRecord = {
      ...student,
      ips: Number(clampedIps.toFixed(2)),
      targetSemester,
      year: getYearFromSemester(targetSemester),
      updatedAt: new Date().toISOString(),
    };
    setState((prev) => ({
      ...prev,
      students: prev.students.map((s) => (s.id === normalized.id ? normalized : s)),
    }));
  }, []);

  const deleteStudent = useCallback((studentId: string) => {
    setState((prev) => ({
      ...prev,
      students: prev.students.filter((s) => s.id !== studentId),
    }));
  }, []);

  const updateAcademicTerm = useCallback(
    (
      parity: ActiveSemesterParity,
      patch: Partial<Pick<TermScheduleConfig, 'label' | 'startDate'>>
    ) => {
      setState((prev) => {
        const current = prev.academicTerms[parity];
        const nextStart =
          typeof patch.startDate === 'string' && parseIsoDateUtc(patch.startDate)
            ? getMondayOfIsoWeek(patch.startDate)
            : current.startDate;
        return {
          ...prev,
          academicTerms: {
            ...prev.academicTerms,
            [parity]: {
              label: patch.label !== undefined ? patch.label : current.label,
              startDate: nextStart,
              totalWeeks: 16,
            },
          },
        };
      });
    },
    []
  );

  const addSpecialEvent = useCallback((event: Omit<SpecialEvent, 'id'>) => {
    const next: SpecialEvent = {
      ...event,
      id: `evt-${Date.now().toString(36)}`,
    };
    setState((prev) => ({ ...prev, specialEvents: [...prev.specialEvents, next] }));
  }, []);

  const updateSpecialEvent = useCallback((event: SpecialEvent) => {
    setState((prev) => ({
      ...prev,
      specialEvents: prev.specialEvents.map((e) => (e.id === event.id ? event : e)),
    }));
  }, []);

  const deleteSpecialEvent = useCallback((eventId: string) => {
    setState((prev) => ({
      ...prev,
      specialEvents: prev.specialEvents.filter((e) => e.id !== eventId),
    }));
  }, []);

  const updateReceiptSettings = useCallback((patch: Partial<ReceiptSettings>) => {
    setState((prev) => ({
      ...prev,
      receiptSettings: { ...prev.receiptSettings, ...patch },
    }));
  }, []);

  const exportJson = useCallback(() => JSON.stringify(state, null, 2), [state]);

  const importJson = useCallback((raw: string): { ok: boolean; error?: string } => {
    try {
      const parsed = JSON.parse(raw) as Partial<ScheduleState>;
      if (
        !parsed ||
        !Array.isArray(parsed.courses) ||
        !Array.isArray(parsed.students) ||
        !Array.isArray(parsed.specialEvents)
      ) {
        return {
          ok: false,
          error: 'Struktur JSON tidak valid (butuh courses, students, specialEvents).',
        };
      }
      setState(normalizeState(parsed));
      return { ok: true };
    } catch {
      return { ok: false, error: 'Gagal membaca file JSON. Pastikan format valid.' };
    }
  }, []);

  const resetDefault = useCallback(() => {
    const fresh = createInitialScheduleState();
    setState(fresh);
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(fresh));
    } catch {
      // ignore
    }
  }, []);

  const value = useMemo<ScheduleContextValue>(
    () => ({
      state,
      slotMap,
      toast,
      notify,
      dismissToast,
      addCourse,
      updateCourse,
      deleteCourse,
      applySlotAssignments,
      addStudent,
      updateStudent,
      deleteStudent,
      updateAcademicTerm,
      addSpecialEvent,
      updateSpecialEvent,
      deleteSpecialEvent,
      updateReceiptSettings,
      exportJson,
      importJson,
      resetDefault,
    }),
    [
      state,
      slotMap,
      toast,
      notify,
      dismissToast,
      addCourse,
      updateCourse,
      deleteCourse,
      applySlotAssignments,
      addStudent,
      updateStudent,
      deleteStudent,
      updateAcademicTerm,
      addSpecialEvent,
      updateSpecialEvent,
      deleteSpecialEvent,
      updateReceiptSettings,
      exportJson,
      importJson,
      resetDefault,
    ]
  );

  return <ScheduleContext.Provider value={value}>{children}</ScheduleContext.Provider>;
};

export function useScheduleStore(): ScheduleContextValue {
  const ctx = useContext(ScheduleContext);
  if (!ctx) throw new Error('useScheduleStore must be used inside ScheduleProvider');
  return ctx;
}
