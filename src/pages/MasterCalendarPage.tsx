import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  BookOpen,
  Calendar as CalendarIcon,
  CalendarPlus,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Filter,
  Info,
  Search,
} from 'lucide-react';
import {
  countCrossProgramConflicts,
  countMasterScheduleConflicts,
} from '../algorithms/graphModel';
import { DayDetailDrawer } from '../components/modals/DayDetailDrawer';
import { SpecialEventModal } from '../components/modals/SpecialEventModal';
import { LABORATORIUM_LIST } from '../data/lecturers';
import { useScheduleStore } from '../store/useScheduleStore';
import type {
  AcademicYear,
  CourseSection,
  DayOfWeek,
  SemesterParity,
  SpecialEvent,
  StudyProgram,
} from '../types/schedule';
import {
  EVENT_CATEGORY_META,
  formatShortDateId,
  formatTermDateRangeId,
  getActiveLecturerForHalf,
  getActiveSemesterWeekInfo,
  getMondayOfIsoWeek,
  getSemesterParity,
  getSemesterParityLabel,
  getSemesterWeekInfoForTerm,
  getTermWeeks,
  matchesParity,
  MONTH_NAMES_ID,
  parseIsoDateUtc,
  PROGRAM_META,
  RMK_LIST,
  sectionMatchesLecturerQuery,
  SEMESTER_TOTAL_WEEKS,
  YEAR_META,
} from '../utils/constants';

interface MasterCalendarPageProps {
  activeProgram: StudyProgram;
  onOpenCourseManager: () => void;
  onGoToScheduler: () => void;
}

const WEEKDAY_HEADERS = ['Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab', 'Min'];
const JS_DAY_TO_NAME: Record<number, DayOfWeek | 'Minggu'> = {
  0: 'Minggu',
  1: 'Senin',
  2: 'Selasa',
  3: 'Rabu',
  4: 'Kamis',
  5: 'Jumat',
  6: 'Sabtu',
};

function toDateKey(y: number, m: number, d: number): string {
  return `${y}-${String(m + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
}

export const MasterCalendarPage: React.FC<MasterCalendarPageProps> = ({
  activeProgram,
  onOpenCourseManager,
  onGoToScheduler,
}) => {
  const { state, slotMap, updateAcademicTerm, notify } = useScheduleStore();
  const today = useMemo(() => new Date(), []);
  const todayKey = toDateKey(today.getFullYear(), today.getMonth(), today.getDate());
  const programMeta = PROGRAM_META[activeProgram];

  const [viewYear, setViewYear] = useState(today.getFullYear());
  const [viewMonth, setViewMonth] = useState(today.getMonth());
  const [parity, setParity] = useState<SemesterParity>('GANJIL');
  const [selectedYears, setSelectedYears] = useState<AcademicYear[]>([]); // empty = Semua Tahun (Ringkas)
  const [rmkOrLabFilter, setRmkOrLabFilter] = useState<string>('ALL');
  const [search, setSearch] = useState('');

  const jumpToIsoMonth = (iso: string) => {
    const dt = parseIsoDateUtc(iso);
    if (!dt) return;
    setViewYear(dt.getUTCFullYear());
    setViewMonth(dt.getUTCMonth());
  };

  const handleSelectParity = (next: SemesterParity) => {
    setParity(next);
    setSelectedDate(null);
    if (next === 'GANJIL' || next === 'GENAP') {
      const term = state.academicTerms[next];
      if (getSemesterWeekInfoForTerm(todayKey, next, term)) {
        setViewYear(today.getFullYear());
        setViewMonth(today.getMonth());
      } else {
        jumpToIsoMonth(term.startDate);
      }
    }
  };

  useEffect(() => {
    setRmkOrLabFilter('ALL');
    setSelectedDate(null);
  }, [activeProgram]);

  const [selectedDate, setSelectedDate] = useState<{
    dateStr: string;
    dayName: DayOfWeek | 'Minggu';
  } | null>(null);
  const [eventModalOpen, setEventModalOpen] = useState(false);
  const [eventModalDate, setEventModalDate] = useState<string | undefined>(undefined);

  const programCourses = useMemo(
    () => state.courses.filter((c) => c.program === activeProgram),
    [state.courses, activeProgram]
  );

  const totalProgramUniqueCodes = useMemo(
    () => new Set(programCourses.map((c) => c.courseCode)).size,
    [programCourses]
  );

  const parityCourses = useMemo(
    () => programCourses.filter((c) => matchesParity(c.semester, parity)),
    [programCourses, parity]
  );

  const allParityCourses = useMemo(
    () => state.courses.filter((c) => matchesParity(c.semester, parity)),
    [state.courses, parity]
  );

  const filteredCourses = useMemo(() => {
    const q = search.trim().toLowerCase();
    return parityCourses.filter((c) => {
      if (selectedYears.length > 0 && !selectedYears.includes(c.year)) return false;
      if (rmkOrLabFilter !== 'ALL') {
        if (activeProgram === 'STATISTIKA' && c.rmk !== rmkOrLabFilter) return false;
        if (activeProgram === 'SAINS_DATA' && c.lab !== rmkOrLabFilter) return false;
      }
      if (!q) return true;
      return (
        c.courseCode.toLowerCase().includes(q) ||
        c.name.toLowerCase().includes(q) ||
        c.room.toLowerCase().includes(q) ||
        sectionMatchesLecturerQuery(c, q) ||
        (c.lab?.toLowerCase().includes(q) ?? false)
      );
    });
  }, [parityCourses, selectedYears, rmkOrLabFilter, activeProgram, search]);

  const coursesByParityAndDay = useMemo(() => {
    const buckets: Record<'GANJIL' | 'GENAP', Map<DayOfWeek, CourseSection[]>> = {
      GANJIL: new Map(),
      GENAP: new Map(),
    };
    for (const c of filteredCourses) {
      const slot = slotMap.get(c.slotId);
      if (!slot) continue;
      const p = getSemesterParity(c.semester);
      const list = buckets[p].get(slot.day) ?? [];
      list.push(c);
      buckets[p].set(slot.day, list);
    }
    for (const map of [buckets.GANJIL, buckets.GENAP]) {
      for (const list of map.values()) {
        list.sort((a, b) => {
          const sa = slotMap.get(a.slotId)?.startMinutes ?? 0;
          const sb = slotMap.get(b.slotId)?.startMinutes ?? 0;
          return sa - sb || a.year - b.year || a.courseCode.localeCompare(b.courseCode);
        });
      }
    }
    return buckets;
  }, [filteredCourses, slotMap]);

  const activeTermWeeks = useMemo(() => {
    if (parity === 'GANJIL' || parity === 'GENAP') {
      return getTermWeeks(parity, state.academicTerms[parity]);
    }
    return [];
  }, [parity, state.academicTerms]);

  const todayWeekInfo = useMemo(
    () => getActiveSemesterWeekInfo(todayKey, parity, state.academicTerms),
    [todayKey, parity, state.academicTerms]
  );

  const selectedDateWeekInfo = useMemo(
    () =>
      selectedDate
        ? getActiveSemesterWeekInfo(selectedDate.dateStr, parity, state.academicTerms)
        : null,
    [selectedDate, parity, state.academicTerms]
  );

  const monthStartKey = toDateKey(viewYear, viewMonth, 1);
  const monthEndKey = toDateKey(viewYear, viewMonth, new Date(viewYear, viewMonth + 1, 0).getDate());

  const programEvents = useMemo(
    () => state.specialEvents.filter((evt) => evt.program === 'ALL' || evt.program === activeProgram),
    [state.specialEvents, activeProgram]
  );

  const eventsByDate = useMemo(() => {
    const map = new Map<string, SpecialEvent[]>();
    for (const evt of programEvents) {
      if (selectedYears.length > 0 && evt.year !== 'ALL' && !selectedYears.includes(evt.year)) {
        continue;
      }
      const list = map.get(evt.date) ?? [];
      list.push(evt);
      map.set(evt.date, list);
    }
    return map;
  }, [programEvents, selectedYears]);

  const conflictSummary = useMemo(
    () => countMasterScheduleConflicts(allParityCourses, state.timeSlots),
    [allParityCourses, state.timeSlots]
  );

  const crossConflictSummary = useMemo(
    () => countCrossProgramConflicts(allParityCourses, state.timeSlots),
    [allParityCourses, state.timeSlots]
  );

  const monthEventsCount = useMemo(() => {
    const prefix = `${viewYear}-${String(viewMonth + 1).padStart(2, '0')}-`;
    return programEvents.filter((e) => e.date.startsWith(prefix)).length;
  }, [programEvents, viewYear, viewMonth]);

  // Build Monday-first calendar cells
  const calendarCells = useMemo(() => {
    const firstDay = new Date(viewYear, viewMonth, 1);
    const daysInMonth = new Date(viewYear, viewMonth + 1, 0).getDate();
    const startOffset = (firstDay.getDay() + 6) % 7; // Mon=0 .. Sun=6
    const cells: Array<{
      date: Date;
      dateKey: string;
      inMonth: boolean;
      dayName: DayOfWeek | 'Minggu';
    }> = [];

    // Leading days from previous month
    const prevDays = new Date(viewYear, viewMonth, 0).getDate();
    for (let i = startOffset - 1; i >= 0; i--) {
      const d = new Date(viewYear, viewMonth - 1, prevDays - i);
      cells.push({
        date: d,
        dateKey: toDateKey(d.getFullYear(), d.getMonth(), d.getDate()),
        inMonth: false,
        dayName: JS_DAY_TO_NAME[d.getDay()],
      });
    }

    // Current month
    for (let day = 1; day <= daysInMonth; day++) {
      const d = new Date(viewYear, viewMonth, day);
      cells.push({
        date: d,
        dateKey: toDateKey(viewYear, viewMonth, day),
        inMonth: true,
        dayName: JS_DAY_TO_NAME[d.getDay()],
      });
    }

    // Trailing days to complete row
    const remainder = cells.length % 7;
    if (remainder !== 0) {
      const fill = 7 - remainder;
      for (let day = 1; day <= fill; day++) {
        const d = new Date(viewYear, viewMonth + 1, day);
        cells.push({
          date: d,
          dateKey: toDateKey(d.getFullYear(), d.getMonth(), d.getDate()),
          inMonth: false,
          dayName: JS_DAY_TO_NAME[d.getDay()],
        });
      }
    }
    return cells;
  }, [viewYear, viewMonth]);

  const toggleYear = (yr: AcademicYear) => {
    setSelectedYears((prev) =>
      prev.includes(yr) ? prev.filter((item) => item !== yr) : [...prev, yr].sort()
    );
  };

  const goPrevMonth = () => {
    if (viewMonth === 0) {
      setViewMonth(11);
      setViewYear((y) => y - 1);
    } else {
      setViewMonth((m) => m - 1);
    }
  };

  const goNextMonth = () => {
    if (viewMonth === 11) {
      setViewMonth(0);
      setViewYear((y) => y + 1);
    } else {
      setViewMonth((m) => m + 1);
    }
  };

  const isDetailedMode =
    selectedYears.length > 0 || rmkOrLabFilter !== 'ALL' || search.trim().length > 0;
  const uniqueFilteredCodes = new Set(filteredCourses.map((c) => c.courseCode)).size;

  return (
    <div className="space-y-5">
      {/* Page Header */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div>
          <span
            className={`brutal-badge ${programMeta.softBgClass} text-accent-fg text-[11px] uppercase tracking-wider mb-2`}
          >
            {programMeta.name} • Departemen Statistika ITS
          </span>
          <h1 className="font-sans font-black text-3xl sm:text-4xl tracking-tight leading-none">
            Master Calendar
          </h1>
          <p className="font-serif text-sm text-fg-muted mt-1.5">
            Kurikulum {programMeta.name} 2023–2028 ({programMeta.coverageLabel}) •{' '}
            <strong className="text-fg">{SEMESTER_TOTAL_WEEKS} minggu/semester</strong> (Dosen Paruh 1: W1–W8, Dosen
            Paruh 2: W9–W16).
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={onOpenCourseManager}
            className="brutal-btn bg-white text-ink px-4 py-2.5 text-xs sm:text-sm"
          >
            <BookOpen className="w-4 h-4" />
            Kelola Matkul
          </button>
          <button
            type="button"
            onClick={() => {
              setEventModalDate(todayKey);
              setEventModalOpen(true);
            }}
            className="brutal-btn bg-cool-indigo text-white px-4 py-2.5 text-xs sm:text-sm"
          >
            <CalendarPlus className="w-4 h-4" />
            + Event Khusus
          </button>
        </div>
      </div>

      {/* Partial dataset notice for S1 Sains Data */}
      {programMeta.isPartial && (
        <div className="bg-spring-field/85 text-accent-fg border-2 border-ink rounded-2xl px-4 py-2.5 shadow-brutal-sm flex flex-wrap items-center justify-between gap-2 text-xs">
          <div className="flex items-center gap-2 font-semibold">
            <Info className="w-4 h-4 shrink-0" />
            <span>
              <strong>Dataset Parsial:</strong> Metadata S1 Sains Data saat ini memuat{' '}
              <strong>Semester I–V ({totalProgramUniqueCodes} MK)</strong>. Semester VI–VIII &amp;
              MK Pilihan dapat ditambahkan via <em>Kelola Matkul</em>.
            </span>
          </div>
          <button
            type="button"
            onClick={onOpenCourseManager}
            className="font-mono text-[11px] font-extrabold underline cursor-pointer"
          >
            + Tambah MK
          </button>
        </div>
      )}

      {/* KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="brutal-card-sm p-3.5 bg-sage-mist text-accent-fg">
          <div className="font-mono text-[10px] font-bold uppercase tracking-wider opacity-85">
            Sesi Aktif ({parity === 'ALL' ? 'GJ+GP' : parity})
          </div>
          <div className="font-mono font-extrabold text-2xl mt-0.5">{filteredCourses.length}</div>
          <div className="text-[11px] font-semibold opacity-85">
            sesi/minggu • {SEMESTER_TOTAL_WEEKS} mgg/sem
          </div>
        </div>
        <div className="brutal-card-sm p-3.5 bg-blue-haze text-accent-fg">
          <div className="font-mono text-[10px] font-bold uppercase tracking-wider opacity-85">
            Mata Kuliah Unik
          </div>
          <div className="font-mono font-extrabold text-2xl mt-0.5">{uniqueFilteredCodes}</div>
          <div className="text-[11px] font-semibold opacity-85">
            dari {totalProgramUniqueCodes} MK {programMeta.shortName}
          </div>
        </div>
        <div className="brutal-card-sm p-3.5 bg-blue-breeze text-accent-fg">
          <div className="font-mono text-[10px] font-bold uppercase tracking-wider opacity-85">
            Event Bulan Ini
          </div>
          <div className="font-mono font-extrabold text-2xl mt-0.5">{monthEventsCount}</div>
          <div className="text-[11px] font-semibold opacity-85">Sidang TA / UTS / Seminar</div>
        </div>
        <button
          type="button"
          onClick={onGoToScheduler}
          className={`brutal-card-sm p-3.5 text-left transition-transform hover:-translate-y-0.5 ${
            conflictSummary.count === 0 ? 'bg-surface text-fg' : 'bg-poppy-flame text-white'
          }`}
        >
          <div className="font-mono text-[10px] font-bold uppercase tracking-wider opacity-80">
            Status Konflik Graf
          </div>
          <div className="flex items-center gap-1.5 mt-0.5">
            {conflictSummary.count === 0 ? (
              <CheckCircle2 className="w-6 h-6 text-emerald-700 dark:text-emerald-400" />
            ) : (
              <AlertTriangle className="w-6 h-6 text-white" />
            )}
            <span className="font-mono font-extrabold text-2xl">{conflictSummary.count}</span>
          </div>
          <div className="text-[11px] font-semibold opacity-80">
            {conflictSummary.count === 0
              ? '0 bentrok (termasuk lintas prodi) →'
              : `${crossConflictSummary.lecturerConflicts} dosen lintas prodi • perbaiki →`}
          </div>
        </button>
      </div>

      {/* Slicer Panel */}
      <div className="brutal-card p-4 space-y-3.5">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          {/* Semester Parity */}
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1 text-xs font-extrabold uppercase tracking-wider text-fg-muted mr-1">
              <Filter className="w-3.5 h-3.5" />
              Periode:
            </span>
            {(
              [
                { id: 'GANJIL', label: 'Ganjil (1, 3, 5, 7)' },
                { id: 'GENAP', label: 'Genap (2, 4, 6, 8)' },
                { id: 'ALL', label: 'Ganjil & Genap' },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => handleSelectParity(opt.id)}
                className={`px-3 py-1.5 rounded-xl border-2 border-ink text-xs font-bold transition-all cursor-pointer ${
                  parity === opt.id
                    ? 'bg-ink text-white shadow-brutal-sm'
                    : 'bg-surface-subtle text-fg hover:bg-soft-cloud'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          {/* RMK (Statistika) or Lab (Sains Data) & Search */}
          <div className="flex flex-col sm:flex-row gap-2">
            {activeProgram === 'STATISTIKA' ? (
              <select
                className="brutal-input py-1.5 text-xs sm:w-[250px]"
                value={rmkOrLabFilter}
                onChange={(e) => setRmkOrLabFilter(e.target.value)}
                aria-label="Filter RMK"
              >
                <option value="ALL">Semua RMK (Wajib + Pilihan)</option>
                {RMK_LIST.map((rmk) => (
                  <option key={rmk} value={rmk}>
                    RMK: {rmk}
                  </option>
                ))}
              </select>
            ) : (
              <select
                className="brutal-input py-1.5 text-xs sm:w-[250px]"
                value={rmkOrLabFilter}
                onChange={(e) => setRmkOrLabFilter(e.target.value)}
                aria-label="Filter Laboratorium"
              >
                <option value="ALL">Semua Laboratorium</option>
                {LABORATORIUM_LIST.map((lab) => (
                  <option key={lab.namaLab} value={lab.namaLab}>
                    {lab.namaLab}
                  </option>
                ))}
              </select>
            )}
            <div className="relative sm:w-[210px]">
              <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-fg-muted" />
              <input
                className="brutal-input pl-9 py-1.5 text-xs"
                placeholder="Cari kode / matkul / dosen..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
            </div>
          </div>
        </div>

        {/* Year Slicer Pills */}
        <div className="flex flex-wrap items-center gap-2 pt-2 border-t-2 border-dashed border-neutral-200 dark:border-white/15">
          <span className="text-xs font-extrabold uppercase tracking-wider text-fg-muted mr-1">
            Slicer Tahun:
          </span>
          <button
            type="button"
            onClick={() => {
              setSelectedYears([]);
              setRmkOrLabFilter('ALL');
            }}
            className={`px-3 py-1.5 rounded-full border-2 border-ink text-xs font-bold transition-all cursor-pointer ${
              selectedYears.length === 0 && rmkOrLabFilter === 'ALL'
                ? 'bg-cobalt-pulse text-white shadow-brutal-sm'
                : 'bg-white text-ink hover:bg-neutral-100'
            }`}
          >
            Semua Tahun (Ringkas)
          </button>
          {([1, 2, 3, 4] as AcademicYear[]).map((yr) => {
            const meta = YEAR_META[yr];
            const active = selectedYears.includes(yr);
            return (
              <button
                key={yr}
                type="button"
                onClick={() => toggleYear(yr)}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full border-2 border-ink text-xs font-bold transition-all cursor-pointer ${
                  active
                    ? `${meta.bgClass} text-accent-fg shadow-brutal-sm ring-2 ring-ink dark:ring-white/60`
                    : 'bg-white text-ink hover:bg-neutral-100'
                }`}
              >
                <span
                  className={`w-2.5 h-2.5 rounded-full border border-ink ${meta.bgClass}`}
                />
                {meta.label}
              </button>
            );
          })}
        </div>
        {/* 16-Week Term Timeline Strip */}
        <div className="pt-2.5 border-t-2 border-dashed border-neutral-200 dark:border-white/15 space-y-2.5">
          {parity === 'GANJIL' || parity === 'GENAP' ? (
            <>
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="brutal-badge bg-ink text-white text-[10px]">
                    {state.academicTerms[parity].label} • {SEMESTER_TOTAL_WEEKS} Minggu
                  </span>
                  <span className="font-mono text-[11px] font-bold text-fg-muted">
                    {formatTermDateRangeId(state.academicTerms[parity])}
                  </span>
                  {todayWeekInfo && todayWeekInfo.parity === parity && (
                    <span className="brutal-badge bg-sunset-pop text-ink text-[10px]">
                      Hari ini: W{todayWeekInfo.weekNumber}/{SEMESTER_TOTAL_WEEKS}
                    </span>
                  )}
                </div>
                <label className="inline-flex items-center gap-1.5 font-mono text-[11px] font-bold text-fg-muted">
                  <span>Mulai W1:</span>
                  <input
                    type="date"
                    className="brutal-input py-1 px-2 text-[11px] w-auto font-mono"
                    value={state.academicTerms[parity].startDate}
                    onChange={(e) => {
                      const val = e.target.value;
                      if (!val) return;
                      const snapped = getMondayOfIsoWeek(val);
                      updateAcademicTerm(parity, { startDate: snapped });
                      jumpToIsoMonth(snapped);
                      notify(
                        snapped !== val
                          ? `Tanggal mulai W1 (${getSemesterParityLabel(parity)}) disesuaikan ke hari Senin ${formatShortDateId(snapped)} (16 minggu).`
                          : `Masa kuliah 16 minggu (${getSemesterParityLabel(parity)}) diperbarui mulai ${formatShortDateId(snapped)}.`,
                        'info'
                      );
                    }}
                  />
                </label>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-2 gap-2">
                {(
                  [
                    {
                      half: 'W1_W8' as const,
                      title: 'Paruh 1 • Dosen 1 (W1–W8)',
                      boxClass: 'bg-blue-haze/45 dark:bg-blue-haze/35',
                      weeks: activeTermWeeks.slice(0, 8),
                    },
                    {
                      half: 'W9_W16' as const,
                      title: 'Paruh 2 • Dosen 2 (W9–W16)',
                      boxClass: 'bg-sage-mist/55 dark:bg-sage-mist/35',
                      weeks: activeTermWeeks.slice(8, 16),
                    },
                  ] as const
                ).map((group) => (
                  <div
                    key={group.half}
                    className={`${group.boxClass} border-2 border-ink rounded-xl p-2 space-y-1.5`}
                  >
                    <div className="font-mono text-[10px] font-extrabold uppercase tracking-wider text-fg/90 flex items-center justify-between gap-2">
                      <span>{group.title}</span>
                      <span className="text-[9.5px] font-semibold">
                        {formatShortDateId(group.weeks[0].weekStartDate)} –{' '}
                        {formatShortDateId(group.weeks[7].weekEndDate)}
                      </span>
                    </div>
                    <div className="grid grid-cols-8 gap-1">
                      {group.weeks.map((wk) => {
                        const inViewedMonth =
                          wk.weekStartDate <= monthEndKey && wk.weekEndDate >= monthStartKey;
                        const isTodayWeek =
                          todayWeekInfo?.parity === parity &&
                          todayWeekInfo.weekNumber === wk.weekNumber;
                        return (
                          <button
                            key={wk.weekNumber}
                            type="button"
                            onClick={() => jumpToIsoMonth(wk.weekStartDate)}
                            title={`Minggu ${wk.weekNumber}: ${formatShortDateId(wk.weekStartDate)} – ${formatShortDateId(wk.weekEndDate)}${wk.isUtsWeek ? ' (UTS)' : wk.isUasWeek ? ' (UAS)' : ''}`}
                            className={`rounded-lg border border-ink py-1 font-mono text-[10px] font-extrabold transition-all cursor-pointer leading-tight ${
                              isTodayWeek
                                ? 'bg-sunset-pop text-ink ring-2 ring-ink shadow-[1px_1px_0px_#111]'
                                : inViewedMonth
                                  ? 'bg-ink text-white'
                                  : 'bg-white text-ink hover:bg-spring-field hover:text-accent-fg'
                            }`}
                          >
                            <div>W{wk.weekNumber}</div>
                            {(wk.isUtsWeek || wk.isUasWeek) && (
                              <div className="text-[7.5px] tracking-tighter opacity-90">
                                {wk.isUtsWeek ? 'UTS' : 'UAS'}
                              </div>
                            )}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                ))}
              </div>
            </>
          ) : (
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <span className="text-xs font-extrabold uppercase tracking-wider text-fg-muted">
                Rentang 16 Minggu:
              </span>
              {(['GANJIL', 'GENAP'] as const).map((p) => (
                <button
                  key={p}
                  type="button"
                  onClick={() => jumpToIsoMonth(state.academicTerms[p].startDate)}
                  className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-xl border-2 border-ink font-mono text-[11px] font-bold cursor-pointer hover:shadow-brutal-sm ${
                    p === 'GANJIL'
                      ? 'bg-blue-haze text-accent-fg'
                      : 'bg-sage-mist text-accent-fg'
                  }`}
                >
                  <span>{state.academicTerms[p].label}:</span>
                  <span>{formatTermDateRangeId(state.academicTerms[p])}</span>
                </button>
              ))}
              <span className="text-[11px] font-serif italic text-fg-muted">
                Di luar rentang 16 minggu, kuliah rutin otomatis non-aktif.
              </span>
            </div>
          )}
        </div>
      </div>

      {/* Calendar Card */}
      <div className="brutal-card overflow-hidden">
        {/* Month Navigation Bar */}
        <div className="bg-ink text-white px-4 sm:px-5 py-3.5 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <CalendarIcon className="w-5 h-5 text-sunset-pop" />
            <h2 className="font-sans font-extrabold text-lg sm:text-xl tracking-tight">
              {MONTH_NAMES_ID[viewMonth]} {viewYear}
            </h2>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={goPrevMonth}
              aria-label="Bulan sebelumnya"
              className="bg-white text-ink border-2 border-white hover:bg-sunset-pop rounded-xl p-1.5 transition-colors cursor-pointer"
            >
              <ChevronLeft className="w-4 h-4" strokeWidth={2.6} />
            </button>
            <button
              type="button"
              onClick={() => {
                setViewYear(today.getFullYear());
                setViewMonth(today.getMonth());
              }}
              className="bg-sunset-pop text-ink font-sans font-extrabold text-xs px-3 py-1.5 rounded-xl border-2 border-white hover:bg-spring-field transition-colors cursor-pointer"
            >
              Bulan Ini
            </button>
            <button
              type="button"
              onClick={goNextMonth}
              aria-label="Bulan berikutnya"
              className="bg-white text-ink border-2 border-white hover:bg-sunset-pop rounded-xl p-1.5 transition-colors cursor-pointer"
            >
              <ChevronRight className="w-4 h-4" strokeWidth={2.6} />
            </button>
          </div>
        </div>

        {/* Scroll wrapper on narrow screens */}
        <div className="overflow-x-auto">
          <div className="min-w-[720px]">
            {/* Weekday Headers */}
            <div className="grid grid-cols-7 border-b-2 border-ink bg-surface-subtle">
              {WEEKDAY_HEADERS.map((wd, idx) => (
                <div
                  key={wd}
                  className={`py-2 text-center font-mono text-xs font-extrabold uppercase tracking-wider border-r last:border-r-0 border-ink ${
                    idx === 6 ? 'text-poppy-flame dark:text-rose-400' : 'text-fg'
                  }`}
                >
                  {wd}
                </div>
              ))}
            </div>

            {/* Day Grid */}
            <div className="grid grid-cols-7">
              {calendarCells.map((cell, cellIdx) => {
                const isToday = cell.dateKey === todayKey;
                const weekInfo = getActiveSemesterWeekInfo(cell.dateKey, parity, state.academicTerms);
                const dayCourses =
                  !weekInfo || cell.dayName === 'Minggu'
                    ? []
                    : (coursesByParityAndDay[weekInfo.parity].get(cell.dayName) ?? []);
                const dayEvents = eventsByDate.get(cell.dateKey) ?? [];
                const showWeekBadge =
                  Boolean(weekInfo) && (cell.dayName === 'Senin' || cellIdx === 0);

                // Count per year for summary mode
                const yearCounts: Record<AcademicYear, number> = { 1: 0, 2: 0, 3: 0, 4: 0 };
                for (const c of dayCourses) yearCounts[c.year]++;

                return (
                  <button
                    key={cell.dateKey}
                    type="button"
                    onClick={() =>
                      setSelectedDate({ dateStr: cell.dateKey, dayName: cell.dayName })
                    }
                    className={`min-h-[118px] p-2 border-r border-b border-ink text-left flex flex-col gap-1 transition-colors cursor-pointer focus:outline-none focus:ring-2 focus:ring-inset focus:ring-cool-indigo dark:focus:ring-sunset-pop ${
                      cell.inMonth
                        ? !weekInfo
                          ? 'bg-neutral-100/75 hover:bg-neutral-200/60 dark:bg-[#312015] dark:hover:bg-[#3c271a]'
                          : cell.dayName === 'Minggu'
                            ? 'bg-neutral-50/90 hover:bg-neutral-100 dark:bg-[#3a2619] dark:hover:bg-[#472f20]'
                            : 'bg-white hover:bg-soft-cloud dark:bg-surface dark:hover:bg-soft-cloud'
                        : 'bg-neutral-100/80 dark:bg-[#2a1b12] opacity-45 hover:opacity-75'
                    } ${isToday ? 'ring-2 ring-inset ring-sunset-pop bg-orange-50/40 dark:bg-sunset-pop/15' : ''}`}
                  >
                    {/* Date number & Week badge */}
                    <div className="flex items-center justify-between gap-1 w-full">
                      <div className="flex items-center gap-1 min-w-0">
                        <span
                          className={`inline-flex items-center justify-center w-6 h-6 rounded-lg font-mono text-xs font-extrabold shrink-0 ${
                            isToday
                              ? 'bg-sunset-pop text-ink border-2 border-ink'
                              : cell.dayName === 'Minggu'
                                ? 'text-poppy-flame dark:text-rose-400'
                                : !weekInfo
                                  ? 'text-neutral-400 dark:text-fg-muted/70'
                                  : 'text-fg'
                          }`}
                        >
                          {cell.date.getDate()}
                        </span>
                        {showWeekBadge && weekInfo && (
                          <span
                            className={`px-1.5 py-[1px] rounded border border-ink font-mono text-[8.5px] font-extrabold leading-tight whitespace-nowrap ${
                              weekInfo.isUtsWeek
                                ? 'bg-sunset-pop text-ink'
                                : weekInfo.isUasWeek
                                  ? 'bg-cool-indigo text-white'
                                  : weekInfo.half === 'W1_W8'
                                    ? 'bg-blue-haze text-accent-fg'
                                    : 'bg-sage-mist text-accent-fg'
                            }`}
                            title={`${weekInfo.termLabel} — Minggu ${weekInfo.weekNumber}/${SEMESTER_TOTAL_WEEKS} (${weekInfo.half === 'W1_W8' ? 'Paruh 1: Dosen 1' : 'Paruh 2: Dosen 2'})`}
                          >
                            {parity === 'ALL' ? (weekInfo.parity === 'GANJIL' ? 'GJ ' : 'GP ') : ''}
                            W{weekInfo.weekNumber}
                            {weekInfo.isUtsWeek ? ' UTS' : weekInfo.isUasWeek ? ' UAS' : ''}
                          </span>
                        )}
                      </div>
                      {dayCourses.length > 0 && isDetailedMode && (
                        <span className="font-mono text-[10px] font-bold text-fg-muted shrink-0">
                          {dayCourses.length} sesi
                        </span>
                      )}
                    </div>

                    {/* Special events always surfaced cleanly */}
                    {dayEvents.slice(0, 2).map((evt) => {
                      const meta = EVENT_CATEGORY_META[evt.category];
                      return (
                        <span
                          key={evt.id}
                          style={{ backgroundColor: meta.bgHex, color: meta.textHex }}
                          className="w-full truncate text-[10px] font-bold px-1.5 py-0.5 rounded-md border border-ink leading-tight"
                          title={`${meta.label}: ${evt.title}`}
                        >
                          ★ {evt.title}
                        </span>
                      );
                    })}
                    {dayEvents.length > 2 && (
                      <span className="text-[10px] font-mono font-bold text-poppy-flame dark:text-rose-300">
                        +{dayEvents.length - 2} event
                      </span>
                    )}

                    {/* Routine Courses: Summary Mode vs Detailed Slicer Mode */}
                    {dayCourses.length > 0 && !isDetailedMode && (
                      <div className="mt-auto pt-1 space-y-1 w-full">
                        <div className="inline-flex items-center gap-1 bg-canvas dark:bg-white text-ink border-2 border-ink rounded-lg px-2 py-0.5 font-mono text-[11px] font-extrabold shadow-[1px_1px_0px_#111]">
                          {dayCourses.length} Matkul
                        </div>
                        <div className="flex flex-wrap gap-1">
                          {([1, 2, 3, 4] as AcademicYear[]).map(
                            (yr) =>
                              yearCounts[yr] > 0 && (
                                <span
                                  key={yr}
                                  className={`inline-flex items-center gap-0.5 px-1.5 py-[1px] rounded border border-ink font-mono text-[9px] font-bold ${YEAR_META[yr].bgClass} text-accent-fg`}
                                  title={`${YEAR_META[yr].label}: ${yearCounts[yr]} sesi`}
                                >
                                  T{yr}:{yearCounts[yr]}
                                </span>
                              )
                          )}
                        </div>
                      </div>
                    )}

                    {dayCourses.length > 0 && isDetailedMode && weekInfo && (
                      <div className="mt-0.5 flex flex-col gap-1 w-full">
                        {dayCourses.slice(0, 3).map((c) => {
                          const slot = slotMap.get(c.slotId);
                          const startStr = slot ? slot.label.slice(0, 5) : '';
                          const activeLec = getActiveLecturerForHalf(c, weekInfo.half);
                          return (
                            <div
                              key={c.id}
                              className={`w-full px-1.5 py-0.5 rounded-md border border-ink text-[10px] leading-tight truncate ${YEAR_META[c.year].bgClass} text-accent-fg`}
                              title={`${startStr} ${c.courseCode} ${c.name} (${c.classLabel}) • ${c.room} • Dosen W${weekInfo.weekNumber}: ${activeLec}`}
                            >
                              <span className="font-mono font-bold mr-1">{startStr}</span>
                              <span className="font-sans font-semibold">{c.name}</span>
                            </div>
                          );
                        })}
                        {dayCourses.length > 3 && (
                          <span className="font-mono text-[10px] font-extrabold text-cool-indigo dark:text-sky-300 px-1">
                            +{dayCourses.length - 3} lainnya
                          </span>
                        )}
                      </div>
                    )}

                    {dayCourses.length === 0 && dayEvents.length === 0 && cell.inMonth && (
                      <span className="mt-auto font-mono text-[9.5px] text-neutral-400 dark:text-fg-muted/75">
                        {!weekInfo
                          ? 'Di luar 16 mgg'
                          : cell.dayName === 'Minggu'
                            ? 'Libur'
                            : 'Kosong'}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </div>

      {/* Drawers & Modals */}
      <DayDetailDrawer
        key={selectedDate?.dateStr ?? 'closed'}
        dateStr={selectedDate?.dateStr ?? null}
        dayName={selectedDate?.dayName ?? 'Senin'}
        weekInfo={selectedDateWeekInfo}
        courses={
          !selectedDate || !selectedDateWeekInfo || selectedDate.dayName === 'Minggu'
            ? []
            : (coursesByParityAndDay[selectedDateWeekInfo.parity].get(selectedDate.dayName) ?? [])
        }
        events={selectedDate ? (eventsByDate.get(selectedDate.dateStr) ?? []) : []}
        onClose={() => setSelectedDate(null)}
        onAddEventForDate={(ds) => {
          setEventModalDate(ds);
          setEventModalOpen(true);
        }}
      />

      <SpecialEventModal
        open={eventModalOpen}
        activeProgram={activeProgram}
        defaultDate={eventModalDate}
        onClose={() => setEventModalOpen(false)}
      />
    </div>
  );
};
