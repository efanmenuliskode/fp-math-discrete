import kurikulumStatRaw from './kurikulum_s1_statistika_its_2023_2028.json';
import kurikulumSdRaw from './kurikulum_s1_sains_data_its_2023_2028_parsial.json';
import matkulDosenRevisiRaw from './matkul_dan_dosen_its_revisi.json';
import {
  getEligibleLecturersForCourse,
  LAB_BY_RMK,
  LABORATORIUM_LIST,
  type LabInfo,
} from './lecturers';
import { getInitialDataQuote } from './quotes';
import { runDsaturColoring } from '../algorithms/coloring';
import { buildMasterConflictGraph } from '../algorithms/graphModel';
import type {
  AcademicTermsConfig,
  AcademicYear,
  CourseCategory,
  CourseSection,
  ReceiptSettings,
  ScheduleState,
  SemesterNumber,
  SpecialEvent,
  StudentRecord,
  StudyProgram,
  TimeSlot,
} from '../types/schedule';
import { addDaysIso, formatSectionLecturer } from '../utils/constants';
import { getMaxSksByIps, getYearFromSemester, slotsOverlap } from '../utils/ipsQuota';

export const DEFAULT_ACADEMIC_TERMS: AcademicTermsConfig = {
  GANJIL: {
    label: 'Ganjil 2026/2027',
    startDate: '2026-08-31', // Senin Minggu 1 — berakhir Minggu 20 Des 2026 (16 minggu)
    totalWeeks: 16,
  },
  GENAP: {
    label: 'Genap 2026/2027',
    startDate: '2027-02-01', // Senin Minggu 1 — berakhir Minggu 23 Mei 2027 (16 minggu)
    totalWeeks: 16,
  },
};

interface RawSemesterBlock {
  semester: number;
  tahun_mahasiswa: number;
  mata_kuliah: Array<{
    kode_mk: string | null;
    nama_mk: string;
    sks: number;
    jenis: string;
  }>;
}

interface RawKurikulumStat {
  sebaran_per_semester: RawSemesterBlock[];
  daftar_mata_kuliah_agama: {
    tahun_mahasiswa: number;
    semester: number;
    catatan_sks: string;
    pilihan: Array<{
      kode_mk: string;
      nama_mk: string;
      sks_di_tabel_agama: number;
    }>;
  };
  daftar_mata_kuliah_pilihan: Array<{
    no: number;
    kode_mk: string;
    nama_mk: string;
    sks: number;
    rmk: string;
    semester_penawaran: number;
    tahun_mahasiswa: number;
  }>;
}

interface RawKurikulumSd {
  sebaran_per_semester: RawSemesterBlock[];
}

interface RawRevisedSdEntry {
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

interface RawMatkulDosenRevisi {
  's1-sada': Record<string, RawRevisedSdEntry[] | undefined>;
}

const kurikulumStat = kurikulumStatRaw as RawKurikulumStat;
const kurikulumSd = kurikulumSdRaw as RawKurikulumSd;
const matkulDosenRevisi = matkulDosenRevisiRaw as RawMatkulDosenRevisi;

/**
 * Fallback bobot SKS Kurikulum S1 Sains Data ITS 2023–2028 (total 144 SKS)
 * untuk MK Semester VI–VIII, Agama, dan Pilihan karena `matkul_dan_dosen_its_revisi.json`
 * belum menyertakan field `sks`. Sem I–V dibaca dari `kurikulum_s1_sains_data_its_2023_2028_parsial.json`.
 */
const SD_SKS_FROM_PARTIAL = new Map<string, number>();
for (const block of kurikulumSd.sebaran_per_semester) {
  for (const mk of block.mata_kuliah) {
    if (mk.kode_mk) SD_SKS_FROM_PARTIAL.set(mk.kode_mk.toUpperCase(), mk.sks);
  }
}

const SD_FALLBACK_SKS_BY_CODE: Record<string, number> = {
  // Semester 6
  SD234601: 4, // Proyek Sains Data
  SD234602: 3, // Analitika Bisnis
  UG234911: 2, // Pancasila
  UG234912: 2, // Bahasa Indonesia
  UG234914: 2, // Bahasa Inggris
  UG234915: 2, // Teknopreneur
  SD234611: 3, // Visualisasi Data Spasio-Temporal
  SD234612: 3, // Manajemen Risiko Keuangan
  SD234613: 3, // Pemasaran Digital
  SD234614: 3, // Bisnis Digital
  SD234615: 3, // Pengantar Komputasi Paralel
  // Semester 7
  SD234701: 2, // Metodologi Penelitian Ilmiah
  SD234702: 2, // Kerja Praktik
  UG234913: 2, // Kewarganegaraan
  UG234916: 3, // Aplikasi Teknologi dan Transformasi Digital
  UG234901: 2, // Agama Islam
  UG234902: 2, // Agama Kristen
  UG234903: 2, // Agama Katolik
  UG234904: 2, // Agama Hindu
  UG234905: 2, // Agama Buddha
  UG234906: 2, // Agama Khonghucu
  SD234711: 3, // Teknologi Cloud Computing
  SD234712: 3, // Komputasi Bayesian
  SD234713: 3, // Peramalan Spasiotemporal
  SD234714: 3, // Teknologi Bioinformatika
  SD234715: 3, // Topik Khusus
  SD234716: 3, // Magang
  // Semester 8
  SD234801: 6, // Tugas Akhir
};

function resolveSdSks(entry: RawRevisedSdEntry): number {
  if (typeof entry.sks === 'number' && entry.sks > 0) return entry.sks;
  const code = entry.kode_mk?.trim().toUpperCase();
  if (code) {
    const partialSks = SD_SKS_FROM_PARTIAL.get(code);
    if (partialSks !== undefined) return partialSks;
    const fallbackSks = SD_FALLBACK_SKS_BY_CODE[code];
    if (fallbackSks !== undefined) return fallbackSks;
    if (code.startsWith('UG')) return 2;
  }
  return entry.jenis?.toLowerCase() === 'agama' ? 2 : 3;
}

export const DEFAULT_TIME_SLOTS: TimeSlot[] = [
  // Senin
  { id: 'SEN-1', day: 'Senin', startMinutes: 450, endMinutes: 570, label: '07:30 - 09:30' },
  { id: 'SEN-2', day: 'Senin', startMinutes: 585, endMinutes: 705, label: '09:45 - 11:45' },
  { id: 'SEN-3', day: 'Senin', startMinutes: 780, endMinutes: 900, label: '13:00 - 15:00' },
  { id: 'SEN-4', day: 'Senin', startMinutes: 915, endMinutes: 1035, label: '15:15 - 17:15' },
  { id: 'SEN-5', day: 'Senin', startMinutes: 1050, endMinutes: 1155, label: '17:30 - 19:15' },
  // Selasa
  { id: 'SEL-1', day: 'Selasa', startMinutes: 450, endMinutes: 570, label: '07:30 - 09:30' },
  { id: 'SEL-2', day: 'Selasa', startMinutes: 585, endMinutes: 705, label: '09:45 - 11:45' },
  { id: 'SEL-3', day: 'Selasa', startMinutes: 780, endMinutes: 900, label: '13:00 - 15:00' },
  { id: 'SEL-4', day: 'Selasa', startMinutes: 915, endMinutes: 1035, label: '15:15 - 17:15' },
  { id: 'SEL-5', day: 'Selasa', startMinutes: 1050, endMinutes: 1155, label: '17:30 - 19:15' },
  // Rabu
  { id: 'RAB-1', day: 'Rabu', startMinutes: 450, endMinutes: 570, label: '07:30 - 09:30' },
  { id: 'RAB-2', day: 'Rabu', startMinutes: 585, endMinutes: 705, label: '09:45 - 11:45' },
  { id: 'RAB-3', day: 'Rabu', startMinutes: 780, endMinutes: 900, label: '13:00 - 15:00' },
  { id: 'RAB-4', day: 'Rabu', startMinutes: 915, endMinutes: 1035, label: '15:15 - 17:15' },
  { id: 'RAB-5', day: 'Rabu', startMinutes: 1050, endMinutes: 1155, label: '17:30 - 19:15' },
  // Kamis
  { id: 'KAM-1', day: 'Kamis', startMinutes: 450, endMinutes: 570, label: '07:30 - 09:30' },
  { id: 'KAM-2', day: 'Kamis', startMinutes: 585, endMinutes: 705, label: '09:45 - 11:45' },
  { id: 'KAM-3', day: 'Kamis', startMinutes: 780, endMinutes: 900, label: '13:00 - 15:00' },
  { id: 'KAM-4', day: 'Kamis', startMinutes: 915, endMinutes: 1035, label: '15:15 - 17:15' },
  { id: 'KAM-5', day: 'Kamis', startMinutes: 1050, endMinutes: 1155, label: '17:30 - 19:15' },
  // Jumat (jeda salat Jumat)
  { id: 'JUM-1', day: 'Jumat', startMinutes: 450, endMinutes: 570, label: '07:30 - 09:30' },
  { id: 'JUM-2', day: 'Jumat', startMinutes: 585, endMinutes: 690, label: '09:45 - 11:30' },
  { id: 'JUM-3', day: 'Jumat', startMinutes: 810, endMinutes: 930, label: '13:30 - 15:30' },
  { id: 'JUM-4', day: 'Jumat', startMinutes: 945, endMinutes: 1065, label: '15:45 - 17:45' },
  // Sabtu (cadangan / tambahan)
  { id: 'SAB-1', day: 'Sabtu', startMinutes: 450, endMinutes: 570, label: '07:30 - 09:30' },
  { id: 'SAB-2', day: 'Sabtu', startMinutes: 585, endMinutes: 705, label: '09:45 - 11:45' },
  { id: 'SAB-3', day: 'Sabtu', startMinutes: 780, endMinutes: 900, label: '13:00 - 15:00' },
];

/**
 * Round-robin slot order across weekdays so Graph Coloring spreads classes
 * evenly from Senin to Jumat before spilling into evening or Sabtu slots.
 */
export function getBalancedColoringSlots(slots: TimeSlot[]): TimeSlot[] {
  const byId = new Map(slots.map((s) => [s.id, s]));
  const preferredOrder = [
    'SEN-1', 'SEL-1', 'RAB-1', 'KAM-1', 'JUM-1',
    'SEN-2', 'SEL-2', 'RAB-2', 'KAM-2', 'JUM-2',
    'SEN-3', 'SEL-3', 'RAB-3', 'KAM-3', 'JUM-3',
    'SEN-4', 'SEL-4', 'RAB-4', 'KAM-4', 'JUM-4',
    'SEN-5', 'SEL-5', 'RAB-5', 'KAM-5',
    'SAB-1', 'SAB-2', 'SAB-3',
  ];
  const ordered: TimeSlot[] = [];
  const used = new Set<string>();
  for (const id of preferredOrder) {
    const found = byId.get(id);
    if (found) {
      ordered.push(found);
      used.add(id);
    }
  }
  for (const s of slots) {
    if (!used.has(s.id)) ordered.push(s);
  }
  return ordered;
}

const DEPT_ROOMS = [
  'T-101',
  'T-102',
  'T-103',
  'T-104',
  'T-201',
  'T-202',
  'T-203',
  'T-204',
  'T-301',
  'T-302',
  'T-303',
  'T-304',
];

const UNIV_ROOMS = ['TW-101', 'TW-102', 'TW-103', 'TW-104', 'TW-105', 'TW-106'];

const LAB_PRACTICUM_KEYWORDS = [
  'pemrograman',
  'komputasi',
  'basis data',
  'data warehouse',
  'simulasi',
  'data mining',
  'machine learning',
  'big data',
  'text mining',
  'citra',
  'struktur data',
  'sistem informasi',
  'bayesian',
  'spasial',
  'bioinformatik',
  'visualisasi',
  'open source',
  'wrangling',
  'sains data',
  'aplikasi teknologi',
  'cloud',
];

function isLabPracticumCourse(name: string): boolean {
  const lower = name.toLowerCase();
  return LAB_PRACTICUM_KEYWORDS.some((kw) => lower.includes(kw));
}

function inferLabForCourse(name: string, rmk?: string): LabInfo {
  if (rmk) {
    const exact = LAB_BY_RMK.get(rmk.trim().toLowerCase());
    if (exact) return exact;
  }
  const lower = name.toLowerCase();

  const komstat = LABORATORIUM_LIST[0]; // Lab. Statistika Komputasi dan Sains Data
  const adbi = LABORATORIUM_LIST[1]; // Lab. Analitika Data Bisnis dan Industri
  const adef = LABORATORIUM_LIST[2]; // Lab. Analitika Data Ekonomi dan Finansial
  const ssdlk = LABORATORIUM_LIST[3]; // Lab. Statistika dan Sains Data Lingkungan dan Kesehatan
  const adsso = LABORATORIUM_LIST[4]; // Lab. Analitika Data Sosial dan Statistika Ofisial

  if (
    [
      'ofisial',
      'sampling',
      'survei',
      'wrangling',
      'non parametrik',
      'sosial',
      'kependudukan',
      'pemasaran',
      'pengantar metode statistika',
      'statistika dasar',
      'analisis data statistik',
    ].some((kw) => lower.includes(kw))
  ) {
    return adsso;
  }

  if (
    [
      'kualitas',
      'desain eksperimen',
      'optimasi',
      'riset operasi',
      'manajemen operasi',
      'keputusan',
      'reliabilitas',
      'inovasi bisnis',
      'metaheuristik',
      'analitika bisnis',
      'bisnis digital',
      'simulasi',
    ].some((kw) => lower.includes(kw))
  ) {
    return adbi;
  }

  if (
    [
      'ekonometrika',
      'deret waktu',
      'regresi',
      'keuangan',
      'finansial',
      'akuntansi',
      'aktuaria',
      'portofolio',
      'ekonomi',
      'matriks',
      'aljabar',
    ].some((kw) => lower.includes(kw))
  ) {
    return adef;
  }

  if (
    [
      'survival',
      'kategorik',
      'multivariat',
      'stokastik',
      'spasial',
      'spasiotemporal',
      'spasio-temporal',
      'biostatistika',
      'epidemiologi',
      'epidemologi',
      'clinical',
      'bioinformatik',
      'klimatologi',
      'meta analisis',
      'struktural',
      'peluang',
      'statistika matematika',
      'teori statistika',
      'matematika lanjut',
      'pemodelan',
    ].some((kw) => lower.includes(kw))
  ) {
    return ssdlk;
  }

  return komstat;
}

function getTpbLecturerAndLab(
  kodeMk: string,
  namaMk: string,
  program: StudyProgram
): { lecturer: string; lab: string; isExternal: boolean } | null {
  const tag = program === 'SAINS_DATA' ? 'Sains Data' : 'Statistika';
  if (kodeMk.startsWith('SM')) {
    return {
      lecturer: `Tim Dosen Dept. Matematika ITS (${tag})`,
      lab: 'MK Dasar / TPB ITS',
      isExternal: true,
    };
  }
  if (kodeMk.startsWith('SF')) {
    return {
      lecturer: `Tim Dosen Dept. Fisika ITS (${tag})`,
      lab: 'MK Dasar / TPB ITS',
      isExternal: true,
    };
  }
  if (kodeMk.startsWith('SB')) {
    return {
      lecturer: `Tim Dosen Dept. Biologi ITS (${tag})`,
      lab: 'MK Dasar / TPB ITS',
      isExternal: true,
    };
  }
  if (kodeMk.startsWith('UG')) {
    return {
      lecturer: `Tim Dosen MKWU ITS (${namaMk})`,
      lab: 'MK Wajib Universitas ITS',
      isExternal: true,
    };
  }
  return null;
}

function buildRawCourseSections(): CourseSection[] {
  const sections: CourseSection[] = [];

  // Track half-semester (W1–8 vs W9–16) & parity workload per lecturer, plus parity load per room
  const lecturerLoad = new Map<
    string,
    { ganjil1: number; ganjil2: number; genap1: number; genap2: number; total: number }
  >();
  const roomLoad = new Map<string, { ganjil: number; genap: number; total: number }>();

  const getLecStat = (name: string) => {
    const key = name.toLowerCase();
    let st = lecturerLoad.get(key);
    if (!st) {
      st = { ganjil1: 0, ganjil2: 0, genap1: 0, genap2: 0, total: 0 };
      lecturerLoad.set(key, st);
    }
    return st;
  };

  const getRoomStat = (room: string) => {
    let st = roomLoad.get(room);
    if (!st) {
      st = { ganjil: 0, genap: 0, total: 0 };
      roomLoad.set(room, st);
    }
    return st;
  };

  const bumpLecturerHalf = (name: string, isGanjil: boolean, half: 1 | 2) => {
    const st = getLecStat(name);
    if (isGanjil) {
      if (half === 1) st.ganjil1++;
      else st.ganjil2++;
    } else if (half === 1) {
      st.genap1++;
    } else {
      st.genap2++;
    }
    st.total++;
  };

  const pickHalfLecturer = (
    pool: string[],
    isGanjil: boolean,
    half: 1 | 2,
    hardExclude: string[] = [],
    softAvoid: string[] = []
  ): string => {
    const excludeSet = new Set(hardExclude.map((n) => n.toLowerCase()));
    const avoidSet = new Set(softAvoid.map((n) => n.toLowerCase()));

    let candidates = pool.filter((n) => !excludeSet.has(n.toLowerCase()));
    if (candidates.length === 0 && hardExclude.length > 0) {
      const primaryExclude = hardExclude[0].toLowerCase();
      candidates = pool.filter((n) => n.toLowerCase() !== primaryExclude);
    }
    if (candidates.length === 0) candidates = pool;

    let best = candidates[0];
    let bestScore = Infinity;
    for (const lec of candidates) {
      const st = getLecStat(lec);
      const sameHalfLoad = isGanjil
        ? half === 1
          ? st.ganjil1
          : st.ganjil2
        : half === 1
          ? st.genap1
          : st.genap2;
      const otherHalfLoad = isGanjil
        ? half === 1
          ? st.ganjil2
          : st.ganjil1
        : half === 1
          ? st.genap2
          : st.genap1;
      const avoidPenalty = avoidSet.has(lec.toLowerCase()) ? 25 : 0;
      const score = avoidPenalty + sameHalfLoad * 12 + otherHalfLoad * 2 + st.total;
      if (score < bestScore) {
        bestScore = score;
        best = lec;
      }
    }

    bumpLecturerHalf(best, isGanjil, half);
    return best;
  };

  const makeLecturerFields = (
    half1: string,
    half2?: string
  ): Pick<CourseSection, 'lecturer' | 'lecturerHalf1' | 'lecturerHalf2'> => {
    const a = half1.trim();
    const b = (half2 ?? '').trim();
    if (!b || b.toLowerCase() === a.toLowerCase()) {
      return { lecturer: a, lecturerHalf1: a, lecturerHalf2: undefined };
    }
    return {
      lecturer: formatSectionLecturer(a, b),
      lecturerHalf1: a,
      lecturerHalf2: b,
    };
  };

  const assignSinglePair = (eligible: string[], semester: number, fallbackCourseName: string) => {
    const isGanjil = semester % 2 === 1;
    if (eligible.length >= 2) {
      const h1 = pickHalfLecturer(eligible, isGanjil, 1);
      const h2 = pickHalfLecturer(eligible, isGanjil, 2, [h1]);
      return makeLecturerFields(h1, h2);
    }
    if (eligible.length === 1) {
      bumpLecturerHalf(eligible[0], isGanjil, 1);
      bumpLecturerHalf(eligible[0], isGanjil, 2);
      return makeLecturerFields(eligible[0]);
    }
    return makeLecturerFields(`Tim Dosen ${fallbackCourseName}`);
  };

  const assignParallelPairs = (eligible: string[], semester: number, fallbackCourseName: string) => {
    const isGanjil = semester % 2 === 1;
    if (eligible.length >= 2) {
      const a1 = pickHalfLecturer(eligible, isGanjil, 1);
      const a2 = pickHalfLecturer(eligible, isGanjil, 2, [a1]);
      const b1 = pickHalfLecturer(eligible, isGanjil, 1, [a1], [a2]);
      const b2 = pickHalfLecturer(eligible, isGanjil, 2, [b1, a2], [a1]);
      return {
        pairA: makeLecturerFields(a1, a2),
        pairB: makeLecturerFields(b1, b2),
      };
    }
    if (eligible.length === 1) {
      bumpLecturerHalf(eligible[0], isGanjil, 1);
      bumpLecturerHalf(eligible[0], isGanjil, 2);
      bumpLecturerHalf(eligible[0], isGanjil, 1);
      bumpLecturerHalf(eligible[0], isGanjil, 2);
      const single = makeLecturerFields(eligible[0]);
      return { pairA: single, pairB: single };
    }
    const fallback = makeLecturerFields(`Tim Dosen ${fallbackCourseName}`);
    return { pairA: fallback, pairB: fallback };
  };

  const pickRoom = (
    preferredLab: LabInfo,
    isPracticum: boolean,
    isUnivOrTpb: boolean,
    semester: number
  ): string => {
    const isGanjil = semester % 2 === 1;
    const pool = isUnivOrTpb
      ? UNIV_ROOMS
      : isPracticum
        ? [preferredLab.roomName, ...DEPT_ROOMS]
        : DEPT_ROOMS;

    if (isPracticum && !isUnivOrTpb) {
      const labStat = getRoomStat(preferredLab.roomName);
      const labParity = isGanjil ? labStat.ganjil : labStat.genap;
      if (labParity < 5) {
        if (isGanjil) labStat.ganjil++;
        else labStat.genap++;
        labStat.total++;
        return preferredLab.roomName;
      }
    }

    let best = pool[0];
    let bestScore = Infinity;
    for (const r of pool) {
      const st = getRoomStat(r);
      const parityLoad = isGanjil ? st.ganjil : st.genap;
      const score = parityLoad * 10 + st.total;
      if (score < bestScore) {
        bestScore = score;
        best = r;
      }
    }
    const st = getRoomStat(best);
    if (isGanjil) st.ganjil++;
    else st.genap++;
    st.total++;
    return best;
  };

  const addMandatoryCourse = (
    program: StudyProgram,
    semester: SemesterNumber,
    year: AcademicYear,
    kodeMk: string,
    namaMk: string,
    sks: number,
    jenis: string
  ) => {
    const category: CourseCategory =
      jenis === 'Wajib Universitas' || (kodeMk.startsWith('UG') && jenis.toLowerCase() !== 'agama')
        ? 'Wajib Universitas'
        : 'Wajib';
    const isFinalProject = kodeMk === 'SS234862' || kodeMk === 'SD234801';
    const isKerjaPraktik = kodeMk === 'SS234758' || kodeMk === 'SD234702';
    const isThesis = isFinalProject || isKerjaPraktik;
    const hasParallel =
      !isThesis &&
      (semester <= 5 ||
        category === 'Wajib Universitas' ||
        kodeMk === 'SS234742' ||
        kodeMk === 'SD234601' ||
        kodeMk === 'SD234602' ||
        kodeMk === 'SD234701');
    const isSharedTpb = program === 'SAINS_DATA' && !kodeMk.startsWith('SD');
    const idPrefix = isSharedTpb ? `${kodeMk}-SD` : kodeMk;

    const external = getTpbLecturerAndLab(kodeMk, namaMk, program);
    const matchedLab = inferLabForCourse(namaMk);
    const isPracticum = isLabPracticumCourse(namaMk);
    const eligibleLecturers = external ? [] : getEligibleLecturersForCourse(program, namaMk);

    if (hasParallel) {
      let labName: string;
      let pairA: Pick<CourseSection, 'lecturer' | 'lecturerHalf1' | 'lecturerHalf2'>;
      let pairB: Pick<CourseSection, 'lecturer' | 'lecturerHalf1' | 'lecturerHalf2'>;
      if (external) {
        const extFields = makeLecturerFields(external.lecturer);
        pairA = extFields;
        pairB = extFields;
        labName = external.lab;
      } else {
        const assigned = assignParallelPairs(eligibleLecturers, semester, namaMk);
        pairA = assigned.pairA;
        pairB = assigned.pairB;
        labName = matchedLab.namaLab;
      }

      const roomA = pickRoom(matchedLab, isPracticum, Boolean(external), semester);
      const roomB = pickRoom(matchedLab, isPracticum, Boolean(external), semester);

      sections.push({
        id: `${idPrefix}-A`,
        program,
        courseCode: kodeMk,
        name: namaMk,
        sks,
        year,
        semester,
        category,
        lab: labName,
        classLabel: 'Kelas A',
        ...pairA,
        room: roomA,
        slotId: 'SEN-1',
      });
      sections.push({
        id: `${idPrefix}-B`,
        program,
        courseCode: kodeMk,
        name: namaMk,
        sks,
        year,
        semester,
        category,
        lab: labName,
        classLabel: 'Kelas B',
        ...pairB,
        room: roomB,
        slotId: 'SEN-1',
      });
    } else {
      const lecFields = isThesis
        ? makeLecturerFields(
            program === 'SAINS_DATA'
              ? 'Tim Pembimbing Sains Data ITS'
              : 'Tim Pembimbing Statistika ITS'
          )
        : external
          ? makeLecturerFields(external.lecturer)
          : assignSinglePair(eligibleLecturers, semester, namaMk);

      sections.push({
        id: `${idPrefix}-B`,
        program,
        courseCode: kodeMk,
        name: namaMk,
        sks,
        year,
        semester,
        category,
        lab: isThesis ? 'Departemen Statistika ITS' : matchedLab.namaLab,
        isThesis,
        classLabel: isThesis ? 'Bimbingan' : 'Kelas Tunggal',
        ...lecFields,
        room: isFinalProject ? 'Ruang Sidang' : 'R-Bimbingan',
        slotId: 'SEN-1',
        notes: isFinalProject
          ? 'Mata kuliah Final Project / Tugas Akhir wajib Semester VIII (6 SKS).'
          : isKerjaPraktik
            ? 'Kerja Praktik (bimbingan dosen & instansi).'
            : undefined,
      });
    }
  };

  // Interleave Semester 1-8 across Statistika & Sains Data so real lecturers naturally
  // share balanced cross-program teaching loads (all verified 0-conflict by DSATUR).
  const sdRevisi = matkulDosenRevisi['s1-sada'] ?? {};
  const sdAgamaEntries: Array<{ entry: RawRevisedSdEntry; kodeMk: string; semester: SemesterNumber; year: AcademicYear }> = [];
  const sdPilihanEntries: Array<{ entry: RawRevisedSdEntry; kodeMk: string; semester: SemesterNumber; year: AcademicYear }> = [];
  const seenSdCodes = new Set<string>();

  const maxSem = 8;
  for (let s = 1; s <= maxSem; s++) {
    const statBlock = kurikulumStat.sebaran_per_semester.find((b) => b.semester === s);
    if (statBlock) {
      for (const mk of statBlock.mata_kuliah) {
        if (!mk.kode_mk || mk.kode_mk === 'UG2349xx' || mk.jenis === 'Slot Pilihan') continue;
        addMandatoryCourse(
          'STATISTIKA',
          statBlock.semester as SemesterNumber,
          statBlock.tahun_mahasiswa as AcademicYear,
          mk.kode_mk,
          mk.nama_mk,
          mk.sks,
          mk.jenis
        );
      }
    }

    const sdEntries = sdRevisi[`semester_${s}`];
    if (Array.isArray(sdEntries)) {
      for (const mk of sdEntries) {
        const kodeMk = mk.kode_mk?.trim().toUpperCase();
        if (!kodeMk || seenSdCodes.has(kodeMk)) continue;
        seenSdCodes.add(kodeMk);

        const sem = (mk.semester ?? s) as SemesterNumber;
        const year = (mk.tahun_studi ?? getYearFromSemester(sem)) as AcademicYear;
        const jenisLower = (mk.jenis ?? 'wajib').trim().toLowerCase();

        if (jenisLower === 'agama') {
          sdAgamaEntries.push({ entry: mk, kodeMk, semester: sem, year });
          continue;
        }
        if (jenisLower === 'pilihan') {
          sdPilihanEntries.push({ entry: mk, kodeMk, semester: sem, year });
          continue;
        }
        if (jenisLower === 'pengayaan') {
          continue;
        }

        addMandatoryCourse(
          'SAINS_DATA',
          sem,
          year,
          kodeMk,
          mk.nama_matkul,
          resolveSdSks(mk),
          kodeMk.startsWith('UG') ? 'Wajib Universitas' : 'Wajib'
        );
      }
    }
  }

  // 2. 6 Agama courses for S1 Statistika (2 SKS per Sem VII table; original 3 SKS note preserved)
  const agamaBlock = kurikulumStat.daftar_mata_kuliah_agama;
  agamaBlock.pilihan.forEach((ag, idx) => {
    sections.push({
      id: `${ag.kode_mk}-T`,
      program: 'STATISTIKA',
      courseCode: ag.kode_mk,
      name: ag.nama_mk,
      sks: 2,
      year: agamaBlock.tahun_mahasiswa as AcademicYear,
      semester: agamaBlock.semester as SemesterNumber,
      category: 'Agama',
      lab: 'MK Wajib Universitas ITS',
      classLabel: 'Kelas Tunggal',
      ...makeLecturerFields(`Tim Dosen ${ag.nama_mk}`),
      room: `TW-20${idx + 1}`,
      slotId: 'SEN-1',
      notes: `Menggunakan 2 SKS sesuai tabel Semester VII (catatan asli tabel daftar MK Agama ITS: ${ag.sks_di_tabel_agama} SKS).`,
    });
  });

  // 2b. 6 Agama courses for S1 Sains Data (Semester VII, 2 SKS, pilih salah satu)
  sdAgamaEntries.forEach(({ entry, kodeMk, semester, year }, idx) => {
    sections.push({
      id: `${kodeMk}-SD-T`,
      program: 'SAINS_DATA',
      courseCode: kodeMk,
      name: entry.nama_matkul,
      sks: resolveSdSks(entry),
      year,
      semester,
      category: 'Agama',
      lab: 'MK Wajib Universitas ITS',
      classLabel: 'Kelas Tunggal',
      ...makeLecturerFields(`Tim Dosen ${entry.nama_matkul}`),
      room: `TW-20${idx + 1}`,
      slotId: 'SEN-1',
      notes: 'Mata kuliah Agama wajib universitas Semester VII (2 SKS, pilih salah satu).',
    });
  });

  // 3. 33 Elective courses for S1 Statistika across 5 RMKs (matched to real lecturer JSON: 2 dosen x 8 weeks)
  for (const pil of kurikulumStat.daftar_mata_kuliah_pilihan) {
    const lab = inferLabForCourse(pil.nama_mk, pil.rmk);
    const eligible = getEligibleLecturersForCourse('STATISTIKA', pil.nama_mk);
    const lecFields = assignSinglePair(eligible, pil.semester_penawaran, pil.nama_mk);
    const room = pickRoom(lab, isLabPracticumCourse(pil.nama_mk), false, pil.semester_penawaran);

    sections.push({
      id: `${pil.kode_mk}-T`,
      program: 'STATISTIKA',
      courseCode: pil.kode_mk,
      name: pil.nama_mk,
      sks: pil.sks,
      year: pil.tahun_mahasiswa as AcademicYear,
      semester: pil.semester_penawaran as SemesterNumber,
      category: 'Pilihan',
      rmk: pil.rmk,
      lab: lab.namaLab,
      classLabel: 'Kelas Tunggal',
      ...lecFields,
      room,
      slotId: 'SEN-1',
      notes:
        eligible.length === 0
          ? 'Daftar dosen pengampu belum tercantum pada data departemen; dapat diatur di Kelola Matkul.'
          : undefined,
    });
  }

  // 3b. 11 Elective courses for S1 Sains Data (Semester VI & VII)
  for (const { entry, kodeMk, semester, year } of sdPilihanEntries) {
    const lab = inferLabForCourse(entry.nama_matkul);
    const eligible = getEligibleLecturersForCourse('SAINS_DATA', entry.nama_matkul);
    const lecFields = assignSinglePair(eligible, semester, entry.nama_matkul);
    const room = pickRoom(lab, isLabPracticumCourse(entry.nama_matkul), false, semester);

    sections.push({
      id: `${kodeMk}-T`,
      program: 'SAINS_DATA',
      courseCode: kodeMk,
      name: entry.nama_matkul,
      sks: resolveSdSks(entry),
      year,
      semester,
      category: 'Pilihan',
      rmk: lab.rmkName,
      lab: lab.namaLab,
      classLabel: 'Kelas Tunggal',
      ...lecFields,
      room,
      slotId: 'SEN-1',
      notes:
        eligible.length === 0
          ? 'Daftar dosen pengampu belum tercantum pada data departemen; dapat diatur di Kelola Matkul.'
          : undefined,
    });
  }

  return sections;
}

/**
 * Generates ALL courses for both S1 Statistika (78 MK) and S1 Sains Data (60 MK, Sem I–VIII)
 * and runs joint cross-program DSATUR coloring so no lecturer or room clashes across programs.
 */
export function createDefaultCourses(slots: TimeSlot[] = DEFAULT_TIME_SLOTS): CourseSection[] {
  const raw = buildRawCourseSections();
  const balancedSlots = getBalancedColoringSlots(slots);
  const graph = buildMasterConflictGraph(raw);
  const dsatur = runDsaturColoring(graph, balancedSlots);

  return raw.map((section) => ({
    ...section,
    slotId: dsatur.slotAssignment[section.id] ?? slots[0].id,
  }));
}

function pickConflictFreePackage(
  preferredIds: string[],
  programCourses: CourseSection[],
  slots: TimeSlot[],
  maxSks: number
): string[] {
  const courseMap = new Map(programCourses.map((c) => [c.id, c]));
  const slotMap = new Map(slots.map((s) => [s.id, s]));
  const chosen: CourseSection[] = [];
  const chosenCodes = new Set<string>();
  let totalSks = 0;

  for (const id of preferredIds) {
    const candidate = courseMap.get(id);
    if (!candidate) continue;
    if (chosenCodes.has(candidate.courseCode)) continue;
    if (totalSks + candidate.sks > maxSks) continue;

    const attempts = [
      candidate,
      ...programCourses.filter((c) => c.courseCode === candidate.courseCode && c.id !== candidate.id),
    ];

    for (const attempt of attempts) {
      const attemptSlot = slotMap.get(attempt.slotId);
      const overlaps = chosen.some((c) => slotsOverlap(slotMap.get(c.slotId), attemptSlot));
      if (!overlaps) {
        chosen.push(attempt);
        chosenCodes.add(attempt.courseCode);
        totalSks += attempt.sks;
        break;
      }
    }
  }

  return chosen.map((c) => c.id);
}

export function createDefaultStudents(
  courses: CourseSection[],
  slots: TimeSlot[] = DEFAULT_TIME_SLOTS
): StudentRecord[] {
  const now = new Date().toISOString();
  const statCourses = courses.filter((c) => c.program === 'STATISTIKA');
  const sdCourses = courses.filter((c) => c.program === 'SAINS_DATA');

  // --- S1 Statistika (Ganjil: S1, S3, S5 | Genap: S2, S4) ---
  const nadiaAssigned = pickConflictFreePackage(
    statCourses.filter((c) => c.semester === 1 && c.classLabel === 'Kelas A').map((c) => c.id),
    statCourses,
    slots,
    getMaxSksByIps(2.85)
  );
  const rakaAssigned = pickConflictFreePackage(
    statCourses
      .filter((c) => c.semester === 3 && c.classLabel === 'Kelas A' && c.courseCode !== 'SS234313')
      .map((c) => c.id),
    statCourses,
    slots,
    getMaxSksByIps(3.25)
  );
  const salsaAssigned = pickConflictFreePackage(
    [
      ...statCourses.filter((c) => c.semester === 5 && c.classLabel === 'Kelas A').map((c) => c.id),
      'SS234741-T',
    ],
    statCourses,
    slots,
    getMaxSksByIps(3.78)
  );
  const dimasAssigned = pickConflictFreePackage(
    statCourses.filter((c) => c.semester === 2 && c.classLabel === 'Kelas A').map((c) => c.id),
    statCourses,
    slots,
    getMaxSksByIps(3.1)
  );
  const clarissaAssigned = pickConflictFreePackage(
    statCourses
      .filter((c) => c.semester === 4 && c.classLabel === 'Kelas A' && c.courseCode !== 'SS234418')
      .map((c) => c.id),
    statCourses,
    slots,
    getMaxSksByIps(3.6)
  );

  // --- S1 Sains Data (Ganjil: S1, S3, S5 | Genap: S2, S4) ---
  const alyaAssigned = pickConflictFreePackage(
    sdCourses.filter((c) => c.semester === 1 && c.classLabel === 'Kelas A').map((c) => c.id),
    sdCourses,
    slots,
    getMaxSksByIps(2.9)
  );
  const bimaAssigned = pickConflictFreePackage(
    sdCourses
      .filter((c) => c.semester === 3 && c.classLabel === 'Kelas A' && c.courseCode !== 'SD234306')
      .map((c) => c.id),
    sdCourses,
    slots,
    getMaxSksByIps(3.4)
  );
  const keishaAssigned = pickConflictFreePackage(
    sdCourses.filter((c) => c.semester === 5 && c.classLabel === 'Kelas A').map((c) => c.id),
    sdCourses,
    slots,
    getMaxSksByIps(3.82)
  );
  const farhanAssigned = pickConflictFreePackage(
    sdCourses.filter((c) => c.semester === 2 && c.classLabel === 'Kelas A').map((c) => c.id),
    sdCourses,
    slots,
    getMaxSksByIps(3.15)
  );
  const nabilaAssigned = pickConflictFreePackage(
    sdCourses
      .filter((c) => c.semester === 4 && c.classLabel === 'Kelas A' && c.courseCode !== 'SD234407')
      .map((c) => c.id),
    sdCourses,
    slots,
    getMaxSksByIps(3.55)
  );

  return [
    {
      id: 'stu-nadia',
      program: 'STATISTIKA',
      name: 'Nadia Kusuma Putri',
      nrp: '5003261014',
      ips: 2.85,
      currentSemester: 0,
      targetSemester: 1,
      year: getYearFromSemester(1),
      retakeCourseCodes: [],
      assignedSectionIds: nadiaAssigned,
      updatedAt: now,
    },
    {
      id: 'stu-raka',
      program: 'STATISTIKA',
      name: 'Raka Mahendra Putra',
      nrp: '5003251082',
      ips: 3.25,
      currentSemester: 2,
      targetSemester: 3,
      year: getYearFromSemester(3),
      retakeCourseCodes: ['SM234101'], // Kalkulus I (Sem 1 Ganjil, nilai D)
      assignedSectionIds: rakaAssigned,
      updatedAt: now,
    },
    {
      id: 'stu-salsa',
      program: 'STATISTIKA',
      name: 'Salsa Aurelia Ramadhani',
      nrp: '5003241047',
      ips: 3.78,
      currentSemester: 4,
      targetSemester: 5,
      year: getYearFromSemester(5),
      retakeCourseCodes: [],
      assignedSectionIds: salsaAssigned,
      updatedAt: now,
    },
    {
      id: 'stu-dimas',
      program: 'STATISTIKA',
      name: 'Dimas Bagus Prakoso',
      nrp: '5003261055',
      ips: 3.1,
      currentSemester: 1,
      targetSemester: 2,
      year: getYearFromSemester(2),
      retakeCourseCodes: [],
      assignedSectionIds: dimasAssigned,
      updatedAt: now,
    },
    {
      id: 'stu-clarissa',
      program: 'STATISTIKA',
      name: 'Clarissa Putri Wijaya',
      nrp: '5003251029',
      ips: 3.6,
      currentSemester: 3,
      targetSemester: 4,
      year: getYearFromSemester(4),
      retakeCourseCodes: ['SM234201'], // Kalkulus II (Sem 2 Genap, nilai D)
      assignedSectionIds: clarissaAssigned,
      updatedAt: now,
    },
    {
      id: 'stu-alya',
      program: 'SAINS_DATA',
      name: 'Alya Nadhira Sari',
      nrp: '5054261011',
      ips: 2.9,
      currentSemester: 0,
      targetSemester: 1,
      year: getYearFromSemester(1),
      retakeCourseCodes: [],
      assignedSectionIds: alyaAssigned,
      updatedAt: now,
    },
    {
      id: 'stu-bima',
      program: 'SAINS_DATA',
      name: 'Bima Pratama Wijaya',
      nrp: '5054251063',
      ips: 3.4,
      currentSemester: 2,
      targetSemester: 3,
      year: getYearFromSemester(3),
      retakeCourseCodes: ['SD234101'], // Aljabar Linear (Sem 1 Ganjil, nilai D)
      assignedSectionIds: bimaAssigned,
      updatedAt: now,
    },
    {
      id: 'stu-keisha',
      program: 'SAINS_DATA',
      name: 'Keisha Putri Maharani',
      nrp: '5054241029',
      ips: 3.82,
      currentSemester: 4,
      targetSemester: 5,
      year: getYearFromSemester(5),
      retakeCourseCodes: [],
      assignedSectionIds: keishaAssigned,
      updatedAt: now,
    },
    {
      id: 'stu-farhan',
      program: 'SAINS_DATA',
      name: 'Farhan Aditya Nugroho',
      nrp: '5054261042',
      ips: 3.15,
      currentSemester: 1,
      targetSemester: 2,
      year: getYearFromSemester(2),
      retakeCourseCodes: [],
      assignedSectionIds: farhanAssigned,
      updatedAt: now,
    },
    {
      id: 'stu-nabila',
      program: 'SAINS_DATA',
      name: 'Nabila Azzahra',
      nrp: '5054251078',
      ips: 3.55,
      currentSemester: 3,
      targetSemester: 4,
      year: getYearFromSemester(4),
      retakeCourseCodes: ['SD234201'], // Teori Statistika I (Sem 2 Genap, nilai D)
      assignedSectionIds: nabilaAssigned,
      updatedAt: now,
    },
  ];
}

export function createDefaultSpecialEvents(
  terms: AcademicTermsConfig = DEFAULT_ACADEMIC_TERMS
): SpecialEvent[] {
  const ganjilStart = terms.GANJIL.startDate;
  const genapStart = terms.GENAP.startDate;
  return [
    {
      id: 'evt-uts-statmat',
      program: 'STATISTIKA',
      title: 'UTS Statistika Matematika (W8)',
      date: addDaysIso(ganjilStart, 7 * 7 + 2), // Rabu Minggu 8
      startTime: '08:00',
      endTime: '10:00',
      year: 2,
      category: 'UTS',
      room: 'T-101 & T-102',
      notes: 'Evaluasi akhir Paruh 1 (W1–W8) SS234311 (5 SKS) — bawa kalkulator saintifik.',
    },
    {
      id: 'evt-uts-matdis',
      program: 'SAINS_DATA',
      title: 'UTS Matematika Diskrit (W8)',
      date: addDaysIso(ganjilStart, 7 * 7 + 2), // Rabu Minggu 8
      startTime: '10:30',
      endTime: '12:30',
      year: 2,
      category: 'UTS',
      room: 'T-201 & T-202',
      notes: 'Evaluasi akhir Paruh 1 (W1–W8) SD234301 — materi logika, relasi, dan teori graf.',
    },
    {
      id: 'evt-seminar-rmk',
      program: 'STATISTIKA',
      title: 'Sosialisasi 5 RMK & MK Pilihan',
      date: addDaysIso(ganjilStart, 14 * 7 + 3), // Kamis Minggu 15
      startTime: '13:00',
      endTime: '15:00',
      year: 3,
      category: 'SEMINAR',
      room: 'T-101',
      notes: 'Arahan pemilihan mata kuliah pilihan RMK menjelang KRS semester Genap.',
    },
    {
      id: 'evt-proposal-ta',
      program: 'STATISTIKA',
      title: 'Sidang Proposal Final Project',
      date: addDaysIso(ganjilStart, 15 * 7), // Senin Minggu 16
      startTime: '09:00',
      endTime: '12:00',
      year: 4,
      category: 'SIDANG_TA',
      room: 'Ruang Sidang',
      notes: 'Gelombang I mahasiswa SS234862 Final Project.',
    },
    {
      id: 'evt-kuliah-tamu',
      program: 'ALL',
      title: 'Kuliah Tamu Departemen Statistika',
      date: addDaysIso(ganjilStart, 15 * 7 + 2), // Rabu Minggu 16
      startTime: '13:30',
      endTime: '15:30',
      year: 'ALL',
      category: 'SEMINAR',
      room: 'Lab. Komstat & SD',
      notes: 'Terbuka untuk seluruh mahasiswa S1 Statistika & S1 Sains Data ITS.',
    },
    {
      id: 'evt-uas-statmat',
      program: 'STATISTIKA',
      title: 'UAS Statistika Matematika (W16)',
      date: addDaysIso(ganjilStart, 15 * 7 + 3), // Kamis Minggu 16
      startTime: '08:00',
      endTime: '10:00',
      year: 2,
      category: 'UAS',
      room: 'T-101 & T-102',
      notes: 'Evaluasi akhir Paruh 2 (W9–W16) SS234311 (5 SKS).',
    },
    {
      id: 'evt-sidang-ta',
      program: 'STATISTIKA',
      title: 'Sidang Final Project / TA',
      date: addDaysIso(ganjilStart, 15 * 7 + 4), // Jumat Minggu 16
      startTime: '10:00',
      endTime: '15:00',
      year: 4,
      category: 'SIDANG_TA',
      room: 'Ruang Sidang',
      notes: 'Ujian akhir tertutup & terbuka S1 Statistika ITS.',
    },
    {
      id: 'evt-uts-genap-stok',
      program: 'STATISTIKA',
      title: 'UTS Proses Stokastik (Genap W8)',
      date: addDaysIso(genapStart, 7 * 7 + 2), // Rabu Minggu 8 Genap
      startTime: '08:00',
      endTime: '10:00',
      year: 2,
      category: 'UTS',
      room: 'T-101 & T-102',
      notes: 'Evaluasi akhir Paruh 1 (W1–W8) semester Genap.',
    },
  ];
}

export const DEFAULT_RECEIPT_SETTINGS: ReceiptSettings = {
  style: 'poppy',
  headerTitle: 'STATISTIKA ITS',
  facultyLine: 'Prodi S1 Statistika • Departemen Statistika ITS',
  semesterLabel: 'Ganjil 2026/2027',
  subtitle: 'Kurikulum 2023–2028 • 16 minggu (W1–8 & W9–16) — bebas bentrok graf.',
  footerQuote: getInitialDataQuote(),
  showLecturer: true,
  showBarcode: true,
  autoRotateQuote: true,
};

export const STORAGE_KEY = 'grafkuliah_state_v4';
export const STATE_VERSION = 4;

export function createInitialScheduleState(): ScheduleState {
  const timeSlots = DEFAULT_TIME_SLOTS;
  const academicTerms = DEFAULT_ACADEMIC_TERMS;
  const courses = createDefaultCourses(timeSlots);
  const students = createDefaultStudents(courses, timeSlots);
  const specialEvents = createDefaultSpecialEvents(academicTerms);

  return {
    version: STATE_VERSION,
    courses,
    students,
    specialEvents,
    timeSlots,
    academicTerms,
    receiptSettings: DEFAULT_RECEIPT_SETTINGS,
  };
}
