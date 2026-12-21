import listDosenRaw from './list_dosen.json';
import matkulDosenRaw from './matkul_dan_dosen_its_revisi.json';
import type { StudyProgram } from '../types/schedule';

export interface LecturerInfo {
  nama: string;
  peranLab: string;
  namaLab: string;
  shortLab: string;
  isAdjunct: boolean;
  email?: string;
  bidangKeahlian?: string[];
}

export interface LabInfo {
  namaLab: string;
  rmkName: string;
  shortName: string;
  roomName: string;
  kepalaLab: string | null;
  statusKelengkapan?: string;
  dosen: LecturerInfo[];
}

interface RawListDosen {
  laboratorium: Array<{
    nama_lab: string;
    kepala_lab: string | null;
    status_kelengkapan?: string;
    dosen: Array<{
      nama: string;
      peran_lab: string;
      email?: string;
      bidang_keahlian?: string[];
    }>;
  }>;
  adjunct_professor: {
    daftar: Array<{
      nama: string;
      peran: string;
    }>;
  };
}

interface RawMatkulDosenEntry {
  nama_matkul: string;
  dosen_pengajar: string[];
  kode_mk?: string | null;
  prodi?: string;
  tahun_studi?: number;
  semester?: number;
  periode?: string;
  jenis?: string;
  sks?: number;
}

interface RawUndergradMatkulDosen {
  [key: string]: RawMatkulDosenEntry[] | undefined;
}

interface RawMatkulDosenFile {
  's1-stat': RawUndergradMatkulDosen;
  's1-sada': RawUndergradMatkulDosen;
}

const raw = listDosenRaw as RawListDosen;
const rawMatkulDosen = matkulDosenRaw as RawMatkulDosenFile;

const LAB_SHORT_META: Record<string, { shortName: string; roomName: string }> = {
  'Lab. Statistika Komputasi dan Sains Data': {
    shortName: 'Lab. Komstat & SD',
    roomName: 'Lab. Komstat & SD',
  },
  'Lab. Analitika Data Bisnis dan Industri': {
    shortName: 'Lab. ADBI',
    roomName: 'Lab. Bisnis & Industri',
  },
  'Lab. Analitika Data Ekonomi dan Finansial': {
    shortName: 'Lab. ADEF',
    roomName: 'Lab. Ekonomi & Finansial',
  },
  'Lab. Statistika dan Sains Data Lingkungan dan Kesehatan': {
    shortName: 'Lab. SSDLK',
    roomName: 'Lab. Lingkungan & Kesehatan',
  },
  'Lab. Analitika Data Sosial dan Statistika Ofisial': {
    shortName: 'Lab. ADSSO',
    roomName: 'Lab. Sosial & Ofisial',
  },
};

export const LABORATORIUM_LIST: LabInfo[] = raw.laboratorium.map((lab) => {
  const meta = LAB_SHORT_META[lab.nama_lab] ?? {
    shortName: lab.nama_lab.replace(/^Lab\.\s*/, ''),
    roomName: lab.nama_lab,
  };
  const rmkName = lab.nama_lab.replace(/^Lab\.\s*/, '');
  const dosen: LecturerInfo[] = lab.dosen.map((d) => ({
    nama: d.nama,
    peranLab: d.peran_lab,
    namaLab: lab.nama_lab,
    shortLab: meta.shortName,
    isAdjunct: false,
    email: d.email,
    bidangKeahlian: d.bidang_keahlian,
  }));

  return {
    namaLab: lab.nama_lab,
    rmkName,
    shortName: meta.shortName,
    roomName: meta.roomName,
    kepalaLab: lab.kepala_lab,
    statusKelengkapan: lab.status_kelengkapan,
    dosen,
  };
});

export const PERMANENT_LECTURERS: LecturerInfo[] = LABORATORIUM_LIST.flatMap((lab) => lab.dosen);

export const ADJUNCT_LECTURERS: LecturerInfo[] = raw.adjunct_professor.daftar.map((adj) => ({
  nama: adj.nama,
  peranLab: adj.peran,
  namaLab: 'Adjunct Professor',
  shortLab: 'Adjunct',
  isAdjunct: true,
}));

export const ALL_LECTURERS: LecturerInfo[] = [...PERMANENT_LECTURERS, ...ADJUNCT_LECTURERS];

export const LAB_BY_RMK = new Map<string, LabInfo>(
  LABORATORIUM_LIST.map((lab) => [lab.rmkName.toLowerCase(), lab])
);

export const LAB_BY_NAME = new Map<string, LabInfo>(
  LABORATORIUM_LIST.map((lab) => [lab.namaLab.toLowerCase(), lab])
);

export const LECTURER_BY_NAME = new Map<string, LecturerInfo>(
  ALL_LECTURERS.map((l) => [l.nama.toLowerCase(), l])
);

export const LAB_ROOM_NAMES: string[] = LABORATORIUM_LIST.map((l) => l.roomName);

/**
 * Alias variasi penulisan nama/gelar dosen dari `matkul_dan_dosen_its_revisi.json`
 * ke nama kanonik di `list_dosen.json` agar graf konflik & direktori tidak menduplikasi dosen yang sama.
 */
const LECTURER_NAME_ALIASES: Record<string, string> = {
  'dea saraswati pramaningrum, m.stat.': 'Dea Saraswati Pramaningrum, S.Stat., M.Stat.',
  'diaz fitra aksioma s.si., m.si.': 'Diaz Fitra Aksioma, S.Si., M.Si.',
  'dr. achmad choiruddin, s.si, m.sc.': 'Dr. Achmad Choiruddin, S.Si., M.Sc.',
  'dr. dra. agnes tuti rumiati, m.sc': 'Dr. Dra. Agnes Tuti Rumiati, M.Sc.',
  'dr. dra. ismaini zain, m.si': 'Dr. Dra. Ismaini Zain, M.Si.',
  'dr. ir. setiawan, m.s.': 'Prof. Dr. Ir. Setiawan, M.S.',
  'dr. wibawati, s.si.,m.si.': 'Dr. Wibawati, S.Si., M.Si.',
  'dr.rer.pol. dedy dwi prastyo, s.si., m.si.': 'Prof. Dr.rer.pol. Dedy Dwi Prastyo, S.Si., M.Si.',
  "husna mir'atin nuroini, s.si., m.stat.": "Husna Mir'atin Nuroini, S.Stat., M.Stat.",
  'muhammad syukron, s.si., m.ai.': 'Muhamad Syukron, S.Stat., MAI.',
  'neni alya firdausanti, s.si, m.stat., ph.d.': 'Neni Alya Firdausanti, S.Si., M.Stat., Ph.D.',
  'novri suhermi, s.si., m.sc.': 'Novri Suhermi, S.Si., M.Si.',
  'prof. dr. drs. muhammad mashuri, m.t.': 'Prof. Dr. M. Mashuri, MT.',
  'prof.dr. drs. purhadi, m.sc.': 'Prof. Dr. Drs. Purhadi, M.Sc.',
  'santi puteri rahayu, s.si., m.si., ph.d': 'Santi Puteri Rahayu, S.Si., M.Si., Ph.D.',
  'widhianingsih tintrim dwi ary, s.si, m.stat, ph.d.':
    'Tintrim Dwi Ary Widhianingsih, S.Si., M.Stat., Ph.D.',
};

export function canonicalizeLecturerName(rawName: string): string {
  const trimmed = rawName.trim().replace(/\s+/g, ' ');
  if (!trimmed) return '';
  const lower = trimmed.toLowerCase();
  const aliased = LECTURER_NAME_ALIASES[lower];
  if (aliased) return aliased;
  const exact = LECTURER_BY_NAME.get(lower);
  return exact ? exact.nama : trimmed;
}

export function findLecturerInfo(rawName: string): LecturerInfo | undefined {
  const canonical = canonicalizeLecturerName(rawName);
  if (!canonical) return undefined;
  return LECTURER_BY_NAME.get(canonical.toLowerCase());
}

/** Alias perbedaan kecil ejaan nama MK antara JSON kurikulum dan JSON dosen pengajar. */
const COURSE_NAME_ALIASES: Record<string, string> = {
  'pengantar biostatistika dan epidemologi': 'pengantar biostatistika dan epidemiologi',
  'final project': 'tugas akhir',
};

function normalizeCourseKey(name: string): string {
  const lower = name.trim().replace(/\s+/g, ' ').toLowerCase();
  return COURSE_NAME_ALIASES[lower] ?? lower;
}

export interface EligibleCourseRef {
  program: StudyProgram;
  courseName: string;
  sectionKey: string;
}

function buildCourseLecturerIndex(): {
  byProgramAndCourse: Record<StudyProgram, Map<string, string[]>>;
  byLecturer: Map<string, EligibleCourseRef[]>;
} {
  const byProgramAndCourse: Record<StudyProgram, Map<string, string[]>> = {
    STATISTIKA: new Map<string, string[]>(),
    SAINS_DATA: new Map<string, string[]>(),
  };
  const byLecturer = new Map<string, EligibleCourseRef[]>();

  const loadProgram = (program: StudyProgram, source: RawUndergradMatkulDosen) => {
    const targetMap = byProgramAndCourse[program];
    for (const [sectionKey, entries] of Object.entries(source)) {
      if (!Array.isArray(entries)) continue;
      for (const entry of entries) {
        if (!entry || typeof entry.nama_matkul !== 'string') continue;
        const courseKey = normalizeCourseKey(entry.nama_matkul);
        const existing = targetMap.get(courseKey) ?? [];
        const seen = new Set(existing.map((n) => n.toLowerCase()));
        for (const rawLec of entry.dosen_pengajar ?? []) {
          const canonical = canonicalizeLecturerName(rawLec);
          if (!canonical) continue;
          const lecKey = canonical.toLowerCase();
          if (!seen.has(lecKey)) {
            seen.add(lecKey);
            existing.push(canonical);

            const refs = byLecturer.get(lecKey) ?? [];
            const alreadyRef = refs.some(
              (r) => r.program === program && normalizeCourseKey(r.courseName) === courseKey
            );
            if (!alreadyRef) {
              refs.push({ program, courseName: entry.nama_matkul, sectionKey });
              byLecturer.set(lecKey, refs);
            }
          }
        }
        targetMap.set(courseKey, existing);
      }
    }
  };

  loadProgram('STATISTIKA', rawMatkulDosen['s1-stat']);
  loadProgram('SAINS_DATA', rawMatkulDosen['s1-sada']);

  return { byProgramAndCourse, byLecturer };
}

const COURSE_LECTURER_INDEX = buildCourseLecturerIndex();

/**
 * Mengembalikan daftar dosen pengampu resmi (kanonik, tanpa duplikat) dari
 * `matkul_dan_dosen_its_revisi.json` untuk prodi & nama mata kuliah tertentu.
 */
export function getEligibleLecturersForCourse(program: StudyProgram, courseName: string): string[] {
  const key = normalizeCourseKey(courseName);
  const found = COURSE_LECTURER_INDEX.byProgramAndCourse[program].get(key);
  return found ? [...found] : [];
}

/**
 * Mengembalikan daftar mata kuliah S1 yang tercatat diampu oleh seorang dosen pada JSON resmi.
 */
export function getEligibleCoursesForLecturer(lecturerName: string): EligibleCourseRef[] {
  const canonical = canonicalizeLecturerName(lecturerName);
  if (!canonical) return [];
  return COURSE_LECTURER_INDEX.byLecturer.get(canonical.toLowerCase()) ?? [];
}
