import type {
  AcademicTermsConfig,
  AcademicYear,
  ActiveSemesterParity,
  CompletedSemester,
  CourseSection,
  DayOfWeek,
  SemesterHalf,
  SemesterNumber,
  SemesterParity,
  SemesterWeekInfo,
  SpecialEventCategory,
  StudyProgram,
  TermScheduleConfig,
} from '../types/schedule';

export const SEMESTER_TOTAL_WEEKS = 16;
export const SEMESTER_HALF_WEEKS = 8;

export const PROGRAM_META: Record<
  StudyProgram,
  {
    id: StudyProgram;
    name: string;
    shortName: string;
    headerTitle: string;
    facultyLine: string;
    nrpPrefix: string;
    accentHex: string;
    softHex: string;
    softBgClass: string;
    isPartial: boolean;
    coverageLabel: string;
    description: string;
  }
> = {
  STATISTIKA: {
    id: 'STATISTIKA',
    name: 'S1 Statistika',
    shortName: 'Statistika',
    headerTitle: 'STATISTIKA ITS',
    facultyLine: 'Prodi S1 Statistika • Departemen Statistika ITS',
    nrpPrefix: '5003',
    accentHex: '#2758a8',
    softHex: '#cbe8ff',
    softBgClass: 'bg-blue-haze',
    isPartial: false,
    coverageLabel: 'Sem I–VIII • Lengkap (5 RMK & TA)',
    description: 'Kurikulum 2023–2028 lengkap: MK Wajib, 5 RMK Pilihan, MK Agama, Kerja Praktik, dan Final Project.',
  },
  SAINS_DATA: {
    id: 'SAINS_DATA',
    name: 'S1 Sains Data',
    shortName: 'Sains Data',
    headerTitle: 'SAINS DATA ITS',
    facultyLine: 'Prodi S1 Sains Data • Departemen Statistika ITS',
    nrpPrefix: '5054',
    accentHex: '#ff891f',
    softHex: '#d6ead9',
    softBgClass: 'bg-sage-mist',
    isPartial: false,
    coverageLabel: 'Sem I–VIII • Lengkap (Pilihan, Agama & TA)',
    description: 'Kurikulum 2023–2028 lengkap: MK Wajib, MKWU, MK Pilihan, MK Agama, Kerja Praktik, dan Tugas Akhir.',
  },
};

export const DAYS_OF_WEEK: DayOfWeek[] = [
  'Senin',
  'Selasa',
  'Rabu',
  'Kamis',
  'Jumat',
  'Sabtu',
];

export const DAY_SHORT_MAP: Record<DayOfWeek, string> = {
  Senin: 'SEN',
  Selasa: 'SEL',
  Rabu: 'RAB',
  Kamis: 'KAM',
  Jumat: 'JUM',
  Sabtu: 'SAB',
};

export const YEAR_META: Record<
  AcademicYear,
  {
    label: string;
    shortLabel: string;
    hex: string;
    bgClass: string;
    semesters: SemesterNumber[];
  }
> = {
  1: {
    label: 'Tahun 1',
    shortLabel: 'T1',
    hex: '#d6ead9',
    bgClass: 'bg-sage-mist',
    semesters: [1, 2],
  },
  2: {
    label: 'Tahun 2',
    shortLabel: 'T2',
    hex: '#cbe8ff',
    bgClass: 'bg-blue-haze',
    semesters: [3, 4],
  },
  3: {
    label: 'Tahun 3',
    shortLabel: 'T3',
    hex: '#b8c7f8',
    bgClass: 'bg-blue-breeze',
    semesters: [5, 6],
  },
  4: {
    label: 'Tahun 4 & TA',
    shortLabel: 'T4/TA',
    hex: '#d4d67d',
    bgClass: 'bg-spring-field',
    semesters: [7, 8],
  },
};

export const RMK_LIST: string[] = [
  'Statistika Komputasi dan Sains Data',
  'Analitika Data Bisnis dan Industri',
  'Analitika Data Ekonomi dan Finansial',
  'Analitika Data Sosial dan Statistika Ofisial',
  'Statistika dan Sains Data Lingkungan dan Kesehatan',
];

export const EVENT_CATEGORY_META: Record<
  SpecialEventCategory,
  { label: string; bgHex: string; textHex: string }
> = {
  SIDANG_TA: { label: 'Sidang TA', bgHex: '#ca0021', textHex: '#ffffff' },
  UTS: { label: 'UTS', bgHex: '#ff891f', textHex: '#111111' },
  UAS: { label: 'UAS', bgHex: '#0c21a4', textHex: '#ffffff' },
  SEMINAR: { label: 'Seminar', bgHex: '#2758a8', textHex: '#ffffff' },
  LAINNYA: { label: 'Lainnya', bgHex: '#d4d67d', textHex: '#111111' },
};

// High-contrast neo-brutalist color wheel for Graph Coloring slot indices
export const GRAPH_PALETTE: string[] = [
  '#ff891f',
  '#cbe8ff',
  '#d6ead9',
  '#d4d67d',
  '#b8c7f8',
  '#ff9eb5',
  '#fde047',
  '#7dd3fc',
  '#86efac',
  '#fdba74',
  '#c4b5fd',
  '#fda4af',
  '#5eead4',
  '#bef264',
  '#93c5fd',
  '#f9a8d4',
  '#fcd34d',
  '#6ee7b7',
  '#a5b4fc',
  '#fca5a5',
  '#67e8f9',
  '#d9f99d',
  '#fed7aa',
  '#ddd6fe',
  '#fecdd3',
  '#99f6e4',
  '#e9d5ff',
  '#bae6fd',
  '#fef08a',
  '#bbf7d0',
];

export function getGraphColor(colorIndex: number | undefined): string {
  if (colorIndex === undefined || colorIndex < 0) return '#f4f4f5';
  return GRAPH_PALETTE[colorIndex % GRAPH_PALETTE.length];
}

export function getDayIndex(day: DayOfWeek): number {
  return DAYS_OF_WEEK.indexOf(day);
}

export function matchesParity(semester: SemesterNumber, parity: SemesterParity): boolean {
  if (parity === 'ALL') return true;
  if (parity === 'GANJIL') return semester % 2 === 1;
  return semester % 2 === 0;
}

export function formatMinutesToTime(minutes: number): string {
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

export function formatDurationId(minutes: number): string {
  const abs = Math.max(0, Math.round(minutes));
  const h = Math.floor(abs / 60);
  const m = abs % 60;
  if (h === 0) return `${m} mnt`;
  if (m === 0) return `${h} jam`;
  return `${h}j ${m}m`;
}

export const MONTH_NAMES_ID: string[] = [
  'Januari',
  'Februari',
  'Maret',
  'April',
  'Mei',
  'Juni',
  'Juli',
  'Agustus',
  'September',
  'Oktober',
  'November',
  'Desember',
];

export const MONTH_SHORT_NAMES_ID: string[] = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'Mei',
  'Jun',
  'Jul',
  'Agu',
  'Sep',
  'Okt',
  'Nov',
  'Des',
];

// --- Semester parity & progression helpers ---

export function getSemesterParity(semester: SemesterNumber): ActiveSemesterParity {
  return semester % 2 === 1 ? 'GANJIL' : 'GENAP';
}

export function getSemesterParityLabel(parity: ActiveSemesterParity): string {
  return parity === 'GANJIL' ? 'Ganjil' : 'Genap';
}

export function getOppositeParity(parity: ActiveSemesterParity): ActiveSemesterParity {
  return parity === 'GANJIL' ? 'GENAP' : 'GANJIL';
}

export function getSemestersForParity(parity: ActiveSemesterParity): SemesterNumber[] {
  return parity === 'GANJIL' ? [1, 3, 5, 7] : [2, 4, 6, 8];
}

export function getTargetSemester(currentSemester: CompletedSemester): SemesterNumber {
  if (currentSemester <= 0) return 1;
  if (currentSemester >= 8) return 8;
  return (currentSemester + 1) as SemesterNumber;
}

export function formatCurrentSemesterShort(currentSemester: CompletedSemester): string {
  return currentSemester === 0 ? 'Maba' : `Sem ${currentSemester}`;
}

// --- Team-teaching (2 dosen x 8 minggu = 16 minggu) helpers ---

export function formatSectionLecturer(half1: string, half2?: string): string {
  const a = half1.trim();
  const b = (half2 ?? '').trim();
  if (!b || b.toLowerCase() === a.toLowerCase()) return a;
  return `${a} (W1–8) & ${b} (W9–16)`;
}

export function getSectionLecturers(
  section: Pick<CourseSection, 'lecturer' | 'lecturerHalf1' | 'lecturerHalf2'>
): {
  half1: string;
  half2: string;
  isTeamTeaching: boolean;
} {
  const h1 = (section.lecturerHalf1 ?? section.lecturer ?? '').trim();
  const h2 = (section.lecturerHalf2 ?? '').trim();
  if (!h2 || h2.toLowerCase() === h1.toLowerCase()) {
    return { half1: h1, half2: h1, isTeamTeaching: false };
  }
  return { half1: h1, half2: h2, isTeamTeaching: true };
}

export function getActiveLecturerForHalf(
  section: Pick<CourseSection, 'lecturer' | 'lecturerHalf1' | 'lecturerHalf2'>,
  half: 'W1_W8' | 'W9_W16'
): string {
  const { half1, half2 } = getSectionLecturers(section);
  return half === 'W1_W8' ? half1 : half2;
}

export function sectionMatchesLecturerQuery(
  section: Pick<CourseSection, 'lecturer' | 'lecturerHalf1' | 'lecturerHalf2'>,
  queryLower: string
): boolean {
  if (!queryLower) return true;
  const { half1, half2 } = getSectionLecturers(section);
  return (
    section.lecturer.toLowerCase().includes(queryLower) ||
    half1.toLowerCase().includes(queryLower) ||
    half2.toLowerCase().includes(queryLower)
  );
}

export function getSharedLecturerHalves(
  a: Pick<CourseSection, 'lecturer' | 'lecturerHalf1' | 'lecturerHalf2'>,
  b: Pick<CourseSection, 'lecturer' | 'lecturerHalf1' | 'lecturerHalf2'>
): {
  conflict: boolean;
  half1: boolean;
  half2: boolean;
  overlapScope: SemesterHalf | null;
  lecturerNames: string[];
} {
  const la = getSectionLecturers(a);
  const lb = getSectionLecturers(b);
  const half1 = la.half1.length > 0 && la.half1.toLowerCase() === lb.half1.toLowerCase();
  const half2 = la.half2.length > 0 && la.half2.toLowerCase() === lb.half2.toLowerCase();
  const lecturerNames: string[] = [];
  if (half1) lecturerNames.push(la.half1);
  if (half2 && la.half2.toLowerCase() !== la.half1.toLowerCase()) lecturerNames.push(la.half2);
  const overlapScope: SemesterHalf | null =
    half1 && half2 ? 'FULL' : half1 ? 'W1_W8' : half2 ? 'W9_W16' : null;
  return { conflict: half1 || half2, half1, half2, overlapScope, lecturerNames };
}

export function formatSemesterHalfShort(half: SemesterHalf): string {
  if (half === 'W1_W8') return 'W1–8';
  if (half === 'W9_W16') return 'W9–16';
  return 'W1–16';
}

// --- 16-week semester calendar math (UTC-safe ISO YYYY-MM-DD) ---

const MS_PER_DAY = 86_400_000;

export function parseIsoDateUtc(iso: string): Date | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso.trim());
  if (!m) return null;
  const y = Number(m[1]);
  const mo = Number(m[2]) - 1;
  const d = Number(m[3]);
  const dt = new Date(Date.UTC(y, mo, d));
  if (dt.getUTCFullYear() !== y || dt.getUTCMonth() !== mo || dt.getUTCDate() !== d) return null;
  return dt;
}

export function formatIsoDateUtc(date: Date): string {
  return `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, '0')}-${String(
    date.getUTCDate()
  ).padStart(2, '0')}`;
}

export function getMondayOfIsoWeek(iso: string): string {
  const dt = parseIsoDateUtc(iso);
  if (!dt) return iso;
  const offset = (dt.getUTCDay() + 6) % 7; // Mon=0 .. Sun=6
  dt.setUTCDate(dt.getUTCDate() - offset);
  return formatIsoDateUtc(dt);
}

export function addDaysIso(iso: string, days: number): string {
  const dt = parseIsoDateUtc(iso);
  if (!dt) return iso;
  dt.setUTCDate(dt.getUTCDate() + days);
  return formatIsoDateUtc(dt);
}

export function getTermEndDate(term: Pick<TermScheduleConfig, 'startDate'>): string {
  const startMon = getMondayOfIsoWeek(term.startDate);
  return addDaysIso(startMon, SEMESTER_TOTAL_WEEKS * 7 - 1);
}

export function getTermWeeks(
  parity: ActiveSemesterParity,
  term: TermScheduleConfig
): SemesterWeekInfo[] {
  const startMon = getMondayOfIsoWeek(term.startDate);
  const weeks: SemesterWeekInfo[] = [];
  for (let w = 1; w <= SEMESTER_TOTAL_WEEKS; w++) {
    const weekStartDate = addDaysIso(startMon, (w - 1) * 7);
    const weekEndDate = addDaysIso(weekStartDate, 6);
    weeks.push({
      parity,
      termLabel: term.label,
      weekNumber: w,
      half: w <= SEMESTER_HALF_WEEKS ? 'W1_W8' : 'W9_W16',
      isUtsWeek: w === SEMESTER_HALF_WEEKS,
      isUasWeek: w === SEMESTER_TOTAL_WEEKS,
      weekStartDate,
      weekEndDate,
    });
  }
  return weeks;
}

export function getSemesterWeekInfoForTerm(
  dateKey: string,
  parity: ActiveSemesterParity,
  term: TermScheduleConfig
): SemesterWeekInfo | null {
  const startMonStr = getMondayOfIsoWeek(term.startDate);
  const startDt = parseIsoDateUtc(startMonStr);
  const targetDt = parseIsoDateUtc(dateKey);
  if (!startDt || !targetDt) return null;

  const diffDays = Math.floor((targetDt.getTime() - startDt.getTime()) / MS_PER_DAY);
  if (diffDays < 0 || diffDays >= SEMESTER_TOTAL_WEEKS * 7) return null;

  const weekNumber = Math.floor(diffDays / 7) + 1;
  const weekStartDate = addDaysIso(startMonStr, (weekNumber - 1) * 7);
  const weekEndDate = addDaysIso(weekStartDate, 6);
  return {
    parity,
    termLabel: term.label,
    weekNumber,
    half: weekNumber <= SEMESTER_HALF_WEEKS ? 'W1_W8' : 'W9_W16',
    isUtsWeek: weekNumber === SEMESTER_HALF_WEEKS,
    isUasWeek: weekNumber === SEMESTER_TOTAL_WEEKS,
    weekStartDate,
    weekEndDate,
  };
}

export function getActiveSemesterWeekInfo(
  dateKey: string,
  parity: SemesterParity,
  terms: AcademicTermsConfig
): SemesterWeekInfo | null {
  if (parity === 'GANJIL' || parity === 'GENAP') {
    return getSemesterWeekInfoForTerm(dateKey, parity, terms[parity]);
  }
  return (
    getSemesterWeekInfoForTerm(dateKey, 'GANJIL', terms.GANJIL) ??
    getSemesterWeekInfoForTerm(dateKey, 'GENAP', terms.GENAP)
  );
}

export function formatShortDateId(iso: string): string {
  const dt = parseIsoDateUtc(iso);
  if (!dt) return iso;
  return `${dt.getUTCDate()} ${MONTH_SHORT_NAMES_ID[dt.getUTCMonth()]} ${dt.getUTCFullYear()}`;
}

export function formatTermDateRangeId(term: TermScheduleConfig): string {
  const startMon = getMondayOfIsoWeek(term.startDate);
  const endSun = getTermEndDate(term);
  return `${formatShortDateId(startMon)} – ${formatShortDateId(endSun)}`;
}
