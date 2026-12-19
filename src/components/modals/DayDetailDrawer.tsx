import React, { useMemo, useState } from 'react';
import { CalendarPlus, Clock, MapPin, Search, Trash2, User, X } from 'lucide-react';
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

  const rooms = useMemo(
    () => Array.from(new Set(courses.map((c) => c.room))).sort(),
    [courses]
  );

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
    <div className="fixed inset-0 z-50 flex justify-end bg-ink/50">
      <div className="fixed inset-0" onClick={onClose} aria-hidden="true" />
      <div className="relative z-10 w-full max-w-xl bg-canvas border-l-4 border-ink h-full flex flex-col shadow-2xl">
        {/* Header */}
        <div className="bg-sunset-pop border-b-2 border-ink px-5 py-4 flex items-start justify-between gap-3">
          <div>
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="font-mono text-[11px] font-bold uppercase tracking-wider bg-white border border-ink px-2 py-0.5 rounded-full">
                {dateStr}
              </span>
              {weekInfo ? (
                <span
                  className={`font-mono text-[10px] font-extrabold border border-ink px-2 py-0.5 rounded-full ${
                    weekInfo.half === 'W1_W8' ? 'bg-blue-haze text-ink' : 'bg-sage-mist text-ink'
                  }`}
                >
                  {weekInfo.termLabel} • W{weekInfo.weekNumber}/{SEMESTER_TOTAL_WEEKS} (
                  {weekInfo.half === 'W1_W8' ? 'Paruh 1' : 'Paruh 2'}
                  {weekInfo.isUtsWeek ? ' • UTS' : weekInfo.isUasWeek ? ' • UAS' : ''})
                </span>
              ) : (
                <span className="font-mono text-[10px] font-extrabold bg-neutral-200 text-neutral-700 border border-ink px-2 py-0.5 rounded-full">
                  Di luar 16 minggu kuliah
                </span>
              )}
            </div>
            <h2 className="font-sans font-extrabold text-xl mt-1.5 leading-tight">{prettyDate}</h2>
            <p className="text-xs font-semibold text-ink/80 mt-0.5">
              {courses.length} sesi kuliah rutin • {events.length} event khusus
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => onAddEventForDate(dateStr)}
              className="brutal-btn bg-ink text-white px-3 py-1.5 text-xs"
            >
              <CalendarPlus className="w-3.5 h-3.5" />
              Event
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

        {/* Content */}
        <div className="flex-1 overflow-y-auto p-5 space-y-5">
          {/* Special Events */}
          {events.length > 0 && (
            <section>
              <h3 className="font-sans font-extrabold text-xs uppercase tracking-wider text-neutral-600 mb-2">
                Event Tanggal Khusus
              </h3>
              <div className="space-y-2">
                {events.map((evt) => {
                  const meta = EVENT_CATEGORY_META[evt.category];
                  return (
                    <div
                      key={evt.id}
                      className="bg-white border-2 border-ink rounded-xl p-3 shadow-brutal-sm flex items-start justify-between gap-2"
                    >
                      <div>
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span
                            className="brutal-badge text-[10px]"
                            style={{ backgroundColor: meta.bgHex, color: meta.textHex }}
                          >
                            {meta.label}
                          </span>
                          <span className="brutal-badge text-[10px] bg-neutral-100">
                            {evt.year === 'ALL' ? 'Semua Tahun' : YEAR_META[evt.year].label}
                          </span>
                        </div>
                        <p className="font-sans font-bold text-sm mt-1">{evt.title}</p>
                        <div className="flex flex-wrap gap-3 text-xs font-mono text-neutral-600 mt-1">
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
                          <p className="font-serif text-xs text-neutral-600 mt-1 italic">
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
                        className="p-1.5 rounded-lg border border-ink text-poppy-flame hover:bg-red-50"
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
            <div className="flex items-center justify-between mb-2">
              <h3 className="font-sans font-extrabold text-xs uppercase tracking-wider text-neutral-600">
                Jadwal Kuliah Rutin ({dayName})
              </h3>
              <span className="font-mono text-xs font-bold">{visibleCourses.length} sesi</span>
            </div>

            {courses.length > 0 && (
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 mb-3">
                <div className="relative">
                  <Search className="w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 text-neutral-500" />
                  <input
                    className="brutal-input pl-8 py-1.5 text-xs"
                    placeholder="Cari MK / dosen..."
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                  />
                </div>
                <select
                  className="brutal-input py-1.5 text-xs"
                  value={yearFilter}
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
                  className="brutal-input py-1.5 text-xs"
                  value={roomFilter}
                  onChange={(e) => setRoomFilter(e.target.value)}
                >
                  <option value="ALL">Semua Ruang</option>
                  {rooms.map((r) => (
                    <option key={r} value={r}>
                      {r}
                    </option>
                  ))}
                </select>
              </div>
            )}

            <div className="space-y-2.5">
              {visibleCourses.map((c) => {
                const slot = slotMap.get(c.slotId);
                const ym = YEAR_META[c.year];
                return (
                  <div
                    key={c.id}
                    className="border-2 border-ink rounded-xl p-3 shadow-brutal-sm"
                    style={{ backgroundColor: ym.hex }}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="bg-ink text-white font-mono text-[11px] font-bold px-2 py-0.5 rounded-md">
                          {slot?.label ?? c.slotId}
                        </span>
                        <span className="bg-white border border-ink font-mono text-[11px] font-bold px-2 py-0.5 rounded-md">
                          {c.courseCode}
                        </span>
                        <span className="bg-white border border-ink text-[10px] font-bold px-2 py-0.5 rounded-full">
                          Sem {c.semester} • {c.classLabel}
                        </span>
                      </div>
                      <span className="bg-white border-2 border-ink font-mono text-xs font-extrabold px-2 py-0.5 rounded-lg shrink-0">
                        {c.sks} SKS
                      </span>
                    </div>
                    <h4 className="font-sans font-extrabold text-sm mt-1.5 leading-snug">
                      {c.name}
                    </h4>
                    <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs font-medium text-ink/85">
                      <span className="inline-flex items-center gap-1 font-mono">
                        <MapPin className="w-3.5 h-3.5" />
                        {c.room}
                      </span>
                      {(() => {
                        const lec = getSectionLecturers(c);
                        if (!lec.isTeamTeaching) {
                          return (
                            <span className="inline-flex items-center gap-1">
                              <User className="w-3.5 h-3.5" />
                              <span>{lec.half1}</span>
                              <span className="font-mono text-[9.5px] font-bold bg-white/80 border border-ink px-1 rounded">
                                W1–16
                              </span>
                            </span>
                          );
                        }
                        const isH1Active = weekInfo?.half === 'W1_W8';
                        const isH2Active = weekInfo?.half === 'W9_W16';
                        return (
                          <div className="w-full flex flex-col gap-1 mt-0.5">
                            <div
                              className={`inline-flex flex-wrap items-center gap-1.5 text-[11px] rounded-md px-1.5 py-0.5 ${
                                isH1Active
                                  ? 'bg-white border border-ink font-bold text-ink'
                                  : 'text-ink/70'
                              }`}
                            >
                              <User className="w-3 h-3 shrink-0" />
                              <span className="font-mono text-[9.5px] font-extrabold bg-blue-haze border border-ink px-1 rounded">
                                W1–8{isH1Active ? ' AKTIF' : ''}
                              </span>
                              <span>{lec.half1}</span>
                            </div>
                            <div
                              className={`inline-flex flex-wrap items-center gap-1.5 text-[11px] rounded-md px-1.5 py-0.5 ${
                                isH2Active
                                  ? 'bg-white border border-ink font-bold text-ink'
                                  : 'text-ink/70'
                              }`}
                            >
                              <User className="w-3 h-3 shrink-0" />
                              <span className="font-mono text-[9.5px] font-extrabold bg-sage-mist border border-ink px-1 rounded">
                                W9–16{isH2Active ? ' AKTIF' : ''}
                              </span>
                              <span>{lec.half2}</span>
                            </div>
                          </div>
                        );
                      })()}
                    </div>
                    {(c.rmk || c.lab) && (
                      <div className="mt-1.5 flex flex-wrap gap-1">
                        {c.rmk && (
                          <span className="inline-block bg-white/90 border border-ink rounded-md px-2 py-0.5 text-[10px] font-bold text-cool-indigo">
                            RMK: {c.rmk}
                          </span>
                        )}
                        {c.lab && !c.rmk && (
                          <span className="inline-block bg-white/90 border border-ink rounded-md px-2 py-0.5 text-[10px] font-bold text-ink">
                            {c.lab}
                          </span>
                        )}
                      </div>
                    )}
                    {c.notes && (
                      <p className="mt-1.5 text-[11px] font-serif italic text-ink/80 bg-white/60 rounded-md px-2 py-1 border border-ink/30">
                        {c.notes}
                      </p>
                    )}
                  </div>
                );
              })}

              {visibleCourses.length === 0 && (
                <div className="bg-white border-2 border-dashed border-ink rounded-xl p-6 text-center text-sm text-neutral-500">
                  {!weekInfo
                    ? 'Tanggal ini berada di luar masa perkuliahan aktif (16 minggu per semester). Anda tetap dapat menambahkan event khusus di atas.'
                    : dayName === 'Minggu'
                      ? 'Hari Minggu — tidak ada jadwal kuliah rutin.'
                      : 'Tidak ada jadwal kuliah rutin sesuai filter pada hari ini.'}
                </div>
              )}
            </div>
          </section>
        </div>
      </div>
    </div>
  );
};
