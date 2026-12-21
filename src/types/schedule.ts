export type StudyProgram = 'STATISTIKA' | 'SAINS_DATA';
export type AcademicYear = 1 | 2 | 3 | 4;
export type SemesterNumber = 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8;
/** 0 = Mahasiswa Baru (belum menempuh semester, akan masuk Semester 1). */
export type CompletedSemester = 0 | SemesterNumber;
export type ActiveSemesterParity = 'GANJIL' | 'GENAP';
export type SemesterParity = ActiveSemesterParity | 'ALL';
export type SemesterHalf = 'W1_W8' | 'W9_W16' | 'FULL';
export type CourseCategory = 'Wajib' | 'Wajib Universitas' | 'Pilihan' | 'Agama';
export type DayOfWeek = 'Senin' | 'Selasa' | 'Rabu' | 'Kamis' | 'Jumat' | 'Sabtu';
export type AppTab = 'calendar' | 'scheduler' | 'receipt' | 'guide';
export type SchedulerMode = 'master' | 'student';

export interface TermScheduleConfig {
  label: string;
  /** Tanggal Senin Minggu ke-1 (YYYY-MM-DD). */
  startDate: string;
  /** Masa perkuliahan selalu 16 minggu per semester (W1–W8 & W9–W16). */
  totalWeeks: 16;
}

export type AcademicTermsConfig = Record<ActiveSemesterParity, TermScheduleConfig>;

export interface SemesterWeekInfo {
  parity: ActiveSemesterParity;
  termLabel: string;
  /** 1..16 */
  weekNumber: number;
  half: 'W1_W8' | 'W9_W16';
  isUtsWeek: boolean;
  isUasWeek: boolean;
  weekStartDate: string;
  weekEndDate: string;
}

export interface TimeSlot {
  id: string;
  day: DayOfWeek;
  startMinutes: number;
  endMinutes: number;
  label: string;
}

export interface CourseSection {
  id: string;
  program: StudyProgram;
  courseCode: string;
  name: string;
  sks: number;
  year: AcademicYear;
  semester: SemesterNumber;
  category: CourseCategory;
  rmk?: string;
  lab?: string;
  isThesis?: boolean;
  classLabel: string;
  /** Teks gabungan dosen (mis. "Dosen A (W1–8) & Dosen B (W9–16)" atau 1 dosen penuh). */
  lecturer: string;
  /** Dosen pengajar Paruh 1 (Minggu 1–8 / pra-UTS). Jika kosong, fallback ke `lecturer`. */
  lecturerHalf1?: string;
  /** Dosen pengajar Paruh 2 (Minggu 9–16 / pasca-UTS). Jika kosong, `lecturerHalf1` mengajar penuh 16 minggu. */
  lecturerHalf2?: string;
  room: string;
  slotId: string;
  notes?: string;
}

export type SpecialEventCategory = 'SIDANG_TA' | 'UTS' | 'UAS' | 'SEMINAR' | 'LAINNYA';

export interface SpecialEvent {
  id: string;
  program: StudyProgram | 'ALL';
  title: string;
  date: string; // YYYY-MM-DD
  startTime: string; // HH:mm
  endTime: string; // HH:mm
  year: AcademicYear | 'ALL';
  category: SpecialEventCategory;
  room?: string;
  notes?: string;
}

export interface StudentRecord {
  id: string;
  program: StudyProgram;
  name: string;
  nrp: string;
  ips: number;
  /** Semester yang sedang/baru selesai ditempuh saat ini (0 = Maba, 1–8). */
  currentSemester: CompletedSemester;
  /** Semester tujuan berikutnya yang sedang di-assign KRS-nya (1–8). */
  targetSemester: SemesterNumber;
  year: AcademicYear;
  retakeCourseCodes: string[];
  assignedSectionIds: string[];
  updatedAt: string;
}

export type ReceiptStyle = 'poppy' | 'mono' | 'editorial';

export interface ReceiptSettings {
  style: ReceiptStyle;
  headerTitle: string;
  facultyLine: string;
  semesterLabel: string;
  subtitle: string;
  footerQuote: string;
  showLecturer: boolean;
  showBarcode: boolean;
  autoRotateQuote: boolean;
}

export interface ScheduleState {
  version: number;
  courses: CourseSection[];
  students: StudentRecord[];
  specialEvents: SpecialEvent[];
  timeSlots: TimeSlot[];
  academicTerms: AcademicTermsConfig;
  receiptSettings: ReceiptSettings;
}

export interface CourseCatalogSummary {
  courseCode: string;
  name: string;
  sks: number;
  semester: SemesterNumber;
  year: AcademicYear;
  category: CourseCategory;
  rmk?: string;
}
