import React, { useEffect, useMemo, useState } from 'react';
import { CalendarPlus, Clock, MapPin, RotateCcw, Search, Trash2, User, X } from 'lucide-react';
import { useScheduleStore } from '../../store/useScheduleStore';
import type {
  AcademicYear,
  CourseSection,
  DayOfWeek,
  SemesterWeekInfo,
  SpecialEvent,
} from '../../types/schedule';
import {
  EVENT_CATEGORY_META,
  getSectionLecturers,
  MONTH_NAMES_ID,
  sectionMatchesLecturerQuery,
  SEMESTER_TOTAL_WEEKS,
  YEAR_META,
} from '../../utils/constants';

interface DayDetailDrawerProps {
  dateStr: string | null; // YYYY-MM-DD
  dayName: DayOfWeek | 'Minggu';
  weekInfo: SemesterWeekInfo | null;
  courses: CourseSection[];
  events: SpecialEvent[];
  onClose: () => void;
  onAddEventForDate: (dateStr: string) => void;
}

export const DayDetailDrawer: React.FC<DayDetailDrawerProps> = ({
  dateStr,
  dayName,
  weekInfo,
  courses,
  events,
  onClose,
  onAddEventForDate,
}) => {
  const { slotMap, deleteSpecialEvent, notify } = useScheduleStore();
  const [yearFilter, setYearFilter] = useState<AcademicYear | 'ALL'>('ALL');
  const [roomFilter, setRoomFilter] = useState<string>('ALL');
  const [query, setQuery] = useState('');

  useEffect(() => {
    if (!dateStr) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [dateStr, onClose]);

  const rooms = useMemo(
    () => Array.from(new Set(courses.map((c) => c.room))).sort(),
    [courses]
  );

  const yearSummary = useMemo(() => {
    const counts: Record<AcademicYear, number> = { 1: 0, 2: 0, 3: 0, 4: 0 };
    for (const c of courses) counts[c.year]++;
    return counts;
  }, [courses]);

  const hasActiveFilters = yearFilter !== 'ALL' || roomFilter !== 'ALL' || query.trim() !== '';

  const visibleCourses = useMemo(() => {
    const q = query.trim().toLowerCase();
    return courses
      .filter((c) => {
        if (yearFilter !== 'ALL' && c.year !== yearFilter) return false;
        if (roomFilter !== 'ALL' && c.room !== roomFilter) return false;
        if (!q) return true;
        return (
          c.courseCode.toLowerCase().includes(q) ||
          c.name.toLowerCase().includes(q) ||
          c.room.toLowerCase().includes(q) ||
          sectionMatchesLecturerQuery(c, q)
        );
      })
      .sort((a, b) => {
        const sa = slotMap.get(a.slotId)?.startMinutes ?? 0;
        const sb = slotMap.get(b.slotId)?.startMinutes ?? 0;
        return sa - sb || a.year - b.year || a.courseCode.localeCompare(b.courseCode);
      });
  }, [courses, yearFilter, roomFilter, query, slotMap]);

  if (!dateStr) return null;

  const [y, m, d] = dateStr.split('-').map(Number);
  const prettyDate = `${dayName}, ${d} ${MONTH_NAMES_ID[(m ?? 1) - 1]} ${y}`;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-6 bg-ink/60 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="day-detail-modal-title"
    >
      <div className="fixed inset-0" onClick={onClose} aria-hidden="true" />

      {/* Centered Floating Neo-Brutalist Box */}
      <div className="relative z-10 w-full max-w-4xl max-h-[86vh] flex flex-col overflow-hidden bg-surface text-fg border-2 border-ink rounded-[24px] shadow-brutal-lg animate-modal-pop">
        {/* Header */}
        <div className="bg-sunset-pop text-ink border-b-2 border-ink px-5 sm:px-6 py-4 flex flex-col sm:flex-row sm:items-start justify-between gap-3 shrink-0">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="font-mono text-[11px] font-extrabold uppercase tracking-wider bg-white text-ink border-2 border-ink px-2.5 py-0.5 rounded-full shadow-[1px_1px_0px_#111]">
                {dateStr}
              </span>
              {weekInfo ? (
                <span
                  className={`font-mono text-[10.5px] font-extrabold border-2 border-ink px-2.5 py-0.5 rounded-full ${
                    weekInfo.half === 'W1_W8'
                      ? 'bg-blue-haze text-accent-fg'
                      : 'bg-sage-mist text-accent-fg'
                  }`}
                >
                  {weekInfo.termLabel} • W{weekInfo.weekNumber}/{SEMESTER_TOTAL_WEEKS} (
                  {weekInfo.half === 'W1_W8' ? 'Paruh 1' : 'Paruh 2'}
                  {weekInfo.isUtsWeek ? ' • UTS' : weekInfo.isUasWeek ? ' • UAS' : ''})
                </span>
              ) : (
                <span className="font-mono text-[10.5px] font-extrabold bg-white/90 text-ink border-2 border-ink px-2.5 py-0.5 rounded-full">
                  Di luar 16 minggu kuliah
                </span>
              )}
            </div>

            <h2
              id="day-detail-modal-title"
              className="font-sans font-black text-xl sm:text-2xl mt-2 leading-tight text-ink"
            >
              {prettyDate}
            </h2>

            <div className="flex flex-wrap items-center gap-2 mt-1">
              <p className="text-xs font-bold text-ink/85">
                {courses.length} sesi kuliah rutin • {events.length} event khusus
              </p>
              {courses.length > 0 && (
                <div className="flex flex-wrap items-center gap-1">
                  {([1, 2, 3, 4] as AcademicYear[]).map(
                    (yr) =>
                      yearSummary[yr] > 0 && (
                        <button
                          key={yr}
                          type="button"
                          onClick={() =>
                            setYearFilter((prev) => (prev === yr ? 'ALL' : yr))
                          }
                          title={`Filter ${YEAR_META[yr].label}`}
                          className={`font-mono text-[10px] font-extrabold px-2 py-0.5 rounded-full border border-ink cursor-pointer transition-transform hover:-translate-y-[1px] ${
                            YEAR_META[yr].bgClass
                          } text-accent-fg ${
                            yearFilter === yr ? 'ring-2 ring-ink shadow-[1px_1px_0px_#111]' : ''
                          }`}
                        >
                          T{yr}:{yearSummary[yr]}
                        </button>
                      )
                  )}
                </div>
              )}
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0 self-end sm:self-start">
            <button
              type="button"
              onClick={() => onAddEventForDate(dateStr)}
              className="brutal-btn bg-ink text-white px-3.5 py-2 text-xs"
            >
              <CalendarPlus className="w-3.5 h-3.5" />
              + Event
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Tutup detail hari"
              className="brutal-btn bg-white text-ink p-2"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Sticky Filter Bar (shown when there are routine courses) */}
        {courses.length > 0 && (
          <div className="bg-surface-subtle border-b-2 border-ink px-5 sm:px-6 py-3 shrink-0">
            <div className="flex flex-col md:flex-row md:items-center gap-2">
              <div className="relative flex-1 min-w-0">
                <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-fg-muted" />
                <input
                  className="brutal-input pl-9 py-1.5 text-xs"
                  placeholder="Cari kode, nama MK, dosen, atau ruang..."
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                />
              </div>
              <div className="flex flex-wrap sm:flex-nowrap items-center gap-2">
                <select
                  className="brutal-input py-1.5 text-xs sm:w-40"
                  value={yearFilter}
                  aria-label="Filter tahun"
                  onChange={(e) =>
                    setYearFilter(
                      e.target.value === 'ALL' ? 'ALL' : (Number(e.target.value) as AcademicYear)
                    )
                  }
                >
                  <option value="ALL">Semua Tahun</option>
                  {[1, 2, 3, 4].map((yr) => (
                    <option key={yr} value={yr}>
                      {YEAR_META[yr as AcademicYear].label}
                    </option>
                  ))}
                </select>
                <select
                  className="brutal-input py-1.5 text-xs sm:w-44"
                  value={roomFilter}
                  aria-label="Filter ruangan"
                  onChange={(e) => setRoomFilter(e.target.value)}
                >
                  <option value="ALL">Semua Ruang</option>
                  {rooms.map((r) => (
                    <option key={r} value={r}>
                      {r}
                    </option>
                  ))}
                </select>
                {hasActiveFilters && (
                  <button
                    type="button"
                    onClick={() => {
                      setQuery('');
                      setYearFilter('ALL');
                      setRoomFilter('ALL');
                    }}
                    className="brutal-btn bg-white text-ink px-2.5 py-1.5 text-xs shrink-0"
                    title="Reset filter"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    Reset
                  </button>
                )}
              </div>
            </div>
          </div>
        )}

        {/* Scrollable Content */}
        <div className="flex-1 overflow-y-auto p-5 sm:p-6 space-y-5 bg-canvas/40 dark:bg-canvas/45">
          {/* Special Events */}
          {events.length > 0 && (
            <section>
              <div className="flex items-center justify-between mb-2.5">
                <h3 className="font-sans font-extrabold text-xs uppercase tracking-wider text-fg-muted">
                  Event Tanggal Khusus ({events.length})
                </h3>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {events.map((evt) => {
                  const meta = EVENT_CATEGORY_META[evt.category];
                  return (
                    <div
                      key={evt.id}
                      className="bg-surface text-fg border-2 border-ink rounded-2xl p-3.5 shadow-brutal-sm flex items-start justify-between gap-2.5"
                    >
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span
                            className="brutal-badge text-[10px]"
                            style={{ backgroundColor: meta.bgHex, color: meta.textHex }}
                          >
                            {meta.label}
                          </span>
                          <span className="brutal-badge text-[10px] bg-surface-subtle text-fg">
                            {evt.year === 'ALL' ? 'Semua Tahun' : YEAR_META[evt.year].label}
                          </span>
                        </div>
                        <p className="font-sans font-extrabold text-sm mt-1.5 leading-snug">
                          {evt.title}
                        </p>
                        <div className="flex flex-wrap gap-3 text-xs font-mono text-fg-muted mt-1">
                          <span className="inline-flex items-center gap-1">
                            <Clock className="w-3 h-3" />
                            {evt.startTime} - {evt.endTime}
                          </span>
                          {evt.room && (
                            <span className="inline-flex items-center gap-1">
                              <MapPin className="w-3 h-3" />
                              {evt.room}
                            </span>
                          )}
                        </div>
                        {evt.notes && (
                          <p className="font-serif text-xs text-fg-muted mt-1.5 italic">
                            {evt.notes}
                          </p>
                        )}
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          deleteSpecialEvent(evt.id);
                          notify(`Event "${evt.title}" dihapus.`, 'info');
                        }}
                        className="p-1.5 rounded-xl border-2 border-ink bg-white text-poppy-flame hover:bg-poppy-flame hover:text-white transition-colors shrink-0 cursor-pointer"
                        title="Hapus event"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  );
                })}
              </div>
            </section>
          )}

          {/* Routine Classes */}
          <section>
            <div className="flex items-center justify-between gap-2 mb-3">
              <h3 className="font-sans font-extrabold text-xs uppercase tracking-wider text-fg-muted">
                Jadwal Kuliah Rutin ({dayName})
              </h3>
              <span className="font-mono text-xs font-extrabold bg-surface text-fg border-2 border-ink px-2.5 py-0.5 rounded-full">
                {visibleCourses.length}
                {hasActiveFilters ? ` / ${courses.length}` : ''} sesi
              </span>
            </div>

            {visibleCourses.length > 0 ? (
              <div
                className={`grid grid-cols-1 ${
                  visibleCourses.length > 1 ? 'md:grid-cols-2' : ''
                } gap-3.5`}
              >
                {visibleCourses.map((c) => {
                  const slot = slotMap.get(c.slotId);
                  const ym = YEAR_META[c.year];
                  const lec = getSectionLecturers(c);
                  const isH1Active = weekInfo?.half === 'W1_W8';
                  const isH2Active = weekInfo?.half === 'W9_W16';

                  return (
                    <div
                      key={c.id}
                      className={`${ym.bgClass} text-accent-fg border-2 border-ink rounded-2xl p-4 shadow-brutal-md flex flex-col justify-between gap-2.5`}
                    >
                      <div>
                        {/* Top Badges */}
                        <div className="flex items-start justify-between gap-2">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="bg-ink text-white font-mono text-[11px] font-bold px-2 py-0.5 rounded-lg">
                              {slot?.label ?? c.slotId}
                            </span>
                            <span className="bg-white text-ink border border-ink font-mono text-[11px] font-bold px-2 py-0.5 rounded-lg">
                              {c.courseCode}
                            </span>
                            <span className="bg-white text-ink border border-ink text-[10px] font-bold px-2 py-0.5 rounded-full">
                              Sem {c.semester} • {c.classLabel}
                            </span>
                          </div>
                          <span className="bg-white text-ink border-2 border-ink font-mono text-xs font-extrabold px-2 py-0.5 rounded-lg shrink-0 shadow-[1px_1px_0px_#111]">
                            {c.sks} SKS
                          </span>
                        </div>

                        {/* Title */}
                        <h4 className="font-sans font-black text-[15px] mt-2.5 leading-snug">
                          {c.name}
                        </h4>

                        {/* Room */}
                        <div className="mt-1.5 inline-flex items-center gap-1.5 font-mono text-xs font-semibold opacity-95">
                          <MapPin className="w-3.5 h-3.5 shrink-0" />
                          <span>{c.room}</span>
                        </div>

                        {/* Lecturers */}
                        <div className="mt-2.5">
                          {!lec.isTeamTeaching ? (
                            <div className="inline-flex flex-wrap items-center gap-1.5 bg-white/90 text-ink border border-ink rounded-xl px-2.5 py-1 text-xs font-semibold">
                              <User className="w-3.5 h-3.5 shrink-0" />
                              <span>{lec.half1}</span>
                              <span className="font-mono text-[9.5px] font-extrabold bg-ink text-white px-1.5 py-0.2 rounded">
                                W1–16
                              </span>
                            </div>
                          ) : (
                            <div className="flex flex-col gap-1.5">
                              <div
                                className={`inline-flex flex-wrap items-center gap-1.5 text-[11px] rounded-xl px-2.5 py-1 ${
                                  isH1Active
                                    ? 'bg-white text-ink border-2 border-ink font-bold shadow-[2px_2px_0px_#111]'
                                    : 'bg-black/10 dark:bg-black/25 border border-ink/25 dark:border-white/20 opacity-90'
                                }`}
                              >
                                <User className="w-3 h-3 shrink-0" />
                                <span
                                  className={`font-mono text-[9.5px] font-extrabold border border-ink px-1.5 py-0.2 rounded ${
                                    isH1Active
                                      ? 'bg-sunset-pop text-ink'
                                      : 'bg-white/90 text-ink'
                                  }`}
                                >
                                  W1–8{isH1Active ? ' AKTIF' : ''}
                                </span>
                                <span className="leading-snug">{lec.half1}</span>
                              </div>
                              <div
                                className={`inline-flex flex-wrap items-center gap-1.5 text-[11px] rounded-xl px-2.5 py-1 ${
                                  isH2Active
                                    ? 'bg-white text-ink border-2 border-ink font-bold shadow-[2px_2px_0px_#111]'
                                    : 'bg-black/10 dark:bg-black/25 border border-ink/25 dark:border-white/20 opacity-90'
                                }`}
                              >
                                <User className="w-3 h-3 shrink-0" />
                                <span
                                  className={`font-mono text-[9.5px] font-extrabold border border-ink px-1.5 py-0.2 rounded ${
                                    isH2Active
                                      ? 'bg-sunset-pop text-ink'
                                      : 'bg-white/90 text-ink'
                                  }`}
                                >
                                  W9–16{isH2Active ? ' AKTIF' : ''}
                                </span>
                                <span className="leading-snug">{lec.half2}</span>
                              </div>
                            </div>
                          )}
                        </div>
                      </div>

                      {/* Footer Tags & Notes */}
                      {(c.rmk || c.lab || c.notes) && (
                        <div className="pt-2 border-t border-ink/20 dark:border-white/25 space-y-1.5">
                          {(c.rmk || c.lab) && (
                            <div className="flex flex-wrap gap-1">
                              {c.rmk && (
                                <span className="inline-block bg-white text-ink border border-ink rounded-lg px-2 py-0.5 text-[10px] font-bold">
                                  RMK: {c.rmk}
                                </span>
                              )}
                              {c.lab && !c.rmk && (
                                <span className="inline-block bg-white text-ink border border-ink rounded-lg px-2 py-0.5 text-[10px] font-bold">
                                  {c.lab}
                                </span>
                              )}
                            </div>
                          )}
                          {c.notes && (
                            <p className="text-[11px] font-serif italic bg-white/85 text-ink rounded-lg px-2.5 py-1 border border-ink/40">
                              {c.notes}
                            </p>
                          )}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            ) : (
              <div className="bg-surface text-fg-muted border-2 border-dashed border-ink rounded-2xl p-8 text-center text-sm">
                {!weekInfo
                  ? 'Tanggal ini berada di luar masa perkuliahan aktif (16 minggu per semester). Anda tetap dapat menambahkan event khusus lewat tombol + Event di atas.'
                  : dayName === 'Minggu'
                    ? 'Hari Minggu — tidak ada jadwal kuliah rutin.'
                    : 'Tidak ada jadwal kuliah rutin sesuai filter pada hari ini.'}
              </div>
            )}
          </section>
        </div>

        {/* Footer */}
        <div className="bg-surface-subtle border-t-2 border-ink px-5 sm:px-6 py-2.5 flex items-center justify-between gap-2 shrink-0">
          <span className="font-mono text-[10.5px] font-semibold text-fg-muted">
            Tekan Esc atau klik area luar untuk menutup
          </span>
          <button
            type="button"
            onClick={onClose}
            className="brutal-btn bg-white text-ink px-4 py-1.5 text-xs"
          >
            Tutup
          </button>
        </div>
      </div>
    </div>
  );
};
