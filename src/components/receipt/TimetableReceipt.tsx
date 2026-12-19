import React, { useMemo } from 'react';
import type {
  CourseSection,
  DayOfWeek,
  ReceiptSettings,
  StudentRecord,
  TermScheduleConfig,
  TimeSlot,
} from '../../types/schedule';
import {
  DAY_SHORT_MAP,
  DAYS_OF_WEEK,
  formatCurrentSemesterShort,
  formatTermDateRangeId,
  getSectionLecturers,
  getSemesterParity,
  getSemesterParityLabel,
  SEMESTER_TOTAL_WEEKS,
} from '../../utils/constants';
import { getMaxSksByIps } from '../../utils/ipsQuota';

interface TimetableReceiptProps {
  student: StudentRecord;
  sections: CourseSection[];
  slotMap: Map<string, TimeSlot>;
  conflictCount: number;
  settings: ReceiptSettings;
  termConfig?: TermScheduleConfig;
  receiptRef?: React.RefObject<HTMLDivElement>;
}

interface DayGroup {
  day: DayOfWeek;
  items: Array<{
    section: CourseSection;
    slot?: TimeSlot;
    isRetake: boolean;
  }>;
}

const NrpBarcode: React.FC<{ value: string; color?: string }> = ({ value, color = '#111111' }) => {
  const bars = useMemo(() => {
    const clean = (value || '5003251000').replace(/\s+/g, '');
    const result: Array<{ x: number; w: number }> = [];
    let cursor = 0;

    const pushPattern = (pattern: number[]) => {
      pattern.forEach((w, idx) => {
        if (idx % 2 === 0) result.push({ x: cursor, w });
        cursor += w;
      });
      cursor += 1.5;
    };

    // Start guard
    pushPattern([2, 1, 1, 2, 2]);
    for (let i = 0; i < clean.length; i++) {
      const code = clean.charCodeAt(i);
      const a = (code % 3) + 1;
      const b = ((code >> 1) % 2) + 1;
      const c = ((code >> 2) % 3) + 1;
      const d = ((code >> 3) % 2) + 1;
      const e = ((code + i) % 2) + 1;
      pushPattern([a, b, c, d, e]);
    }
    // End guard
    pushPattern([2, 1, 2, 1, 1]);
    return { items: result, totalWidth: cursor };
  }, [value]);

  return (
    <div className="flex flex-col items-center">
      <svg
        viewBox={`0 0 ${bars.totalWidth} 38`}
        className="w-full max-w-[260px] h-9"
        preserveAspectRatio="none"
        aria-hidden="true"
      >
        {bars.items.map((bar, idx) => (
          <rect key={idx} x={bar.x} y={0} width={bar.w} height={38} fill={color} />
        ))}
      </svg>
      <span
        className="font-mono text-[10px] font-semibold tracking-[0.28em] mt-1"
        style={{ color }}
      >
        *{value || '5003251000'}*
      </span>
    </div>
  );
};

export const TimetableReceipt: React.FC<TimetableReceiptProps> = ({
  student,
  sections,
  slotMap,
  conflictCount,
  settings,
  termConfig,
  receiptRef,
}) => {
  const dayGroups = useMemo<DayGroup[]>(() => {
    const retakeSet = new Set(student.retakeCourseCodes);
    const map = new Map<DayOfWeek, DayGroup['items']>();

    for (const section of sections) {
      const slot = slotMap.get(section.slotId);
      const day = slot?.day ?? 'Senin';
      const list = map.get(day) ?? [];
      list.push({ section, slot, isRetake: retakeSet.has(section.courseCode) });
      map.set(day, list);
    }

    const groups: DayGroup[] = [];
    for (const day of DAYS_OF_WEEK) {
      const items = map.get(day);
      if (items && items.length > 0) {
        items.sort((a, b) => (a.slot?.startMinutes ?? 0) - (b.slot?.startMinutes ?? 0));
        groups.push({ day, items });
      }
    }
    return groups;
  }, [sections, slotMap, student.retakeCourseCodes]);

  const totalSks = sections.reduce((sum, s) => sum + s.sks, 0);
  const maxSks = getMaxSksByIps(student.ips);
  const statusText = conflictCount === 0 ? '0 KONFLIK' : `${conflictCount} KONFLIK`;
  const targetParityLabel = getSemesterParityLabel(getSemesterParity(student.targetSemester));
  const progressionText = `${formatCurrentSemesterShort(student.currentSemester)} → Sem ${student.targetSemester}`;
  const termRangeText = termConfig ? formatTermDateRangeId(termConfig) : `${SEMESTER_TOTAL_WEEKS} Minggu`;

  // STYLE 1: POPPY TIMETABLE (Ref 3 — Zine / Nutrition Label Crimson)
  if (settings.style === 'poppy') {
    return (
      <div
        ref={receiptRef}
        className="w-[460px] bg-[#fdfdfd] text-[#1f1f1f] border-[3px] border-[#ca0021] p-6 font-sans"
        style={{ boxSizing: 'border-box' }}
      >
        {/* Header */}
        <div className="text-center">
          <div className="font-mono text-[10px] font-bold uppercase tracking-[0.2em] text-[#ca0021]">
            {settings.facultyLine}
          </div>
          <h2 className="font-sans font-black uppercase text-[36px] leading-[0.94] tracking-tight text-[#ca0021] mt-1">
            {settings.headerTitle || 'STATISTIKA ITS'}
          </h2>
          <div className="font-sans font-black uppercase text-[36px] leading-[0.94] tracking-tight text-[#ca0021]">
            TIMETABLE
          </div>
          {settings.subtitle && (
            <p className="font-serif italic text-[11px] text-neutral-600 mt-2 leading-snug">
              {settings.subtitle}
            </p>
          )}
        </div>

        {/* Thick red rule */}
        <div className="h-[3px] bg-[#ca0021] mt-3 mb-2" />

        {/* Schedule row */}
        <div className="flex items-baseline justify-between">
          <span className="font-sans font-black text-2xl tracking-tight text-[#ca0021]">
            Schedule
          </span>
          <span className="font-sans font-black text-xl text-[#ca0021] font-mono">
            {student.year}.{student.targetSemester}
          </span>
        </div>

        <div className="h-[1.5px] bg-[#ca0021] my-2" />

        {/* Student Metadata Strip */}
        <div className="grid grid-cols-2 gap-x-3 gap-y-1 text-[11px] py-1.5 border-b border-[#ca0021]/40">
          <div>
            <span className="font-mono text-[9px] uppercase text-neutral-500 block">Mahasiswa</span>
            <span className="font-bold text-ink">{student.name}</span>
          </div>
          <div className="text-right">
            <span className="font-mono text-[9px] uppercase text-neutral-500 block">NRP</span>
            <span className="font-mono font-bold text-ink">{student.nrp}</span>
          </div>
          <div>
            <span className="font-mono text-[9px] uppercase text-neutral-500 block">
              Periode ({SEMESTER_TOTAL_WEEKS} Mgg)
            </span>
            <span className="font-semibold text-neutral-700">
              {settings.semesterLabel} • {progressionText}
            </span>
            {termConfig && (
              <span className="block font-mono text-[9px] text-neutral-500">{termRangeText}</span>
            )}
          </div>
          <div className="text-right">
            <span className="font-mono text-[9px] uppercase text-neutral-500 block">
              IPS / Beban SKS
            </span>
            <span className="font-mono font-bold text-ink">
              {student.ips.toFixed(2)} • {totalSks}/{maxSks} SKS
            </span>
          </div>
        </div>

        {/* Day rows */}
        <div className="mt-3 space-y-3">
          {dayGroups.map((group) => (
            <div key={group.day}>
              <div className="font-sans font-black uppercase text-sm tracking-wide text-[#ca0021] pb-0.5 border-b border-[#111111]/40">
                {group.day}
              </div>
              <div className="divide-y divide-neutral-300">
                {group.items.map(({ section, slot, isRetake }) => (
                  <div
                    key={section.id}
                    className="py-1.5 pl-3 flex items-baseline justify-between gap-3"
                  >
                    <div className="min-w-0">
                      <div className="text-[12px] font-bold text-neutral-800 leading-tight">
                        {section.courseCode} — {section.name}
                        {isRetake && (
                          <span className="ml-1.5 font-mono text-[9px] font-extrabold text-white bg-[#ca0021] px-1 py-0.5 rounded">
                            ULANG D
                          </span>
                        )}
                      </div>
                      <div className="font-mono text-[10px] text-neutral-500 mt-0.5">
                        {section.classLabel} • {section.room} • {section.sks} SKS
                      </div>
                      {settings.showLecturer && (() => {
                        const lec = getSectionLecturers(section);
                        return (
                          <div className="text-[9.5px] text-neutral-600 mt-0.5 leading-snug">
                            {lec.isTeamTeaching ? (
                              <>
                                <div>
                                  <span className="font-mono font-bold">W1–8:</span> {lec.half1}
                                </div>
                                <div>
                                  <span className="font-mono font-bold">W9–16:</span> {lec.half2}
                                </div>
                              </>
                            ) : (
                              <div>{lec.half1}</div>
                            )}
                          </div>
                        );
                      })()}
                    </div>
                    <div className="font-mono text-[11px] font-semibold text-neutral-700 whitespace-nowrap shrink-0">
                      {slot?.label ?? section.slotId}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          ))}
          {dayGroups.length === 0 && (
            <div className="py-10 text-center font-serif italic text-xs text-neutral-500 border-b border-neutral-300">
              Belum ada mata kuliah terjadwal untuk mahasiswa ini.
            </div>
          )}
        </div>

        {/* Totals & Stamp */}
        <div className="mt-4 pt-2 border-t-[2px] border-[#ca0021] flex items-center justify-between text-[11px] font-mono font-bold">
          <span className="text-[#ca0021]">
            TOTAL: {sections.length} MK • {totalSks} / {maxSks} SKS
          </span>
          <span
            className={`px-2 py-0.5 border border-[#ca0021] text-[10px] ${
              conflictCount === 0 ? 'text-[#ca0021] bg-red-50' : 'bg-[#ca0021] text-white'
            }`}
          >
            {statusText}
          </span>
        </div>

        {settings.showBarcode && (
          <div className="mt-4 pt-3 border-t border-dashed border-[#ca0021]/40">
            <NrpBarcode value={student.nrp} color="#ca0021" />
          </div>
        )}

        {settings.footerQuote && (
          <p className="mt-4 text-center font-serif italic text-[10px] text-neutral-600 leading-relaxed">
            {settings.footerQuote}
          </p>
        )}
      </div>
    );
  }

  // STYLE 2: MONO ARKI RECEIPT (Ref 4 — Thermal / Classic Monochrome Ink)
  if (settings.style === 'mono') {
    return (
      <div
        ref={receiptRef}
        className="w-[460px] bg-white text-[#111111] p-3 font-sans border border-neutral-300"
        style={{ boxSizing: 'border-box' }}
      >
        <div className="border-[2.5px] border-[#111111] p-5">
          {/* Header */}
          <div className="text-center">
            <h2 className="font-sans font-black uppercase text-[35px] leading-[0.95] tracking-tight text-[#111111]">
              {settings.headerTitle || 'STATISTIKA ITS'}
            </h2>
            <div className="font-sans font-black uppercase text-[35px] leading-[0.95] tracking-tight text-[#111111]">
              TIMETABLE
            </div>
            <p className="font-mono text-[8.5px] font-bold uppercase tracking-[0.22em] text-neutral-800 mt-2">
              {settings.facultyLine}
            </p>
          </div>

          <div className="h-[3px] bg-[#111111] mt-2.5 mb-2" />

          {/* Schedule | Semester */}
          <div className="flex items-baseline justify-between">
            <span className="font-sans font-black text-2xl tracking-tight">Schedule</span>
            <span className="font-mono font-black text-2xl">{student.targetSemester}</span>
          </div>

          <div className="h-[1.5px] bg-[#111111] my-1.5" />

          {/* Student line */}
          <div className="flex items-center justify-between text-[11px] font-mono py-1 border-b border-dashed border-[#111111]">
            <span className="font-bold truncate pr-2">{student.name}</span>
            <span className="shrink-0">NRP {student.nrp}</span>
          </div>
          <div className="flex items-center justify-between text-[10px] font-mono text-neutral-700 py-1 border-b border-[#111111] gap-2">
            <span className="truncate">
              {settings.semesterLabel} • {SEMESTER_TOTAL_WEEKS} Mgg
            </span>
            <span className="font-bold text-[#111111] shrink-0">
              IPS {student.ips.toFixed(2)} • {totalSks}/{maxSks} SKS • {statusText}
            </span>
          </div>

          {/* Time column header */}
          <div className="flex justify-between items-center text-[11px] font-sans font-extrabold pt-2 pb-0.5 border-b border-[#111111]">
            <span>Ruang • Mata Kuliah</span>
            <span>Time</span>
          </div>

          {/* Days */}
          <div className="mt-2 space-y-2.5">
            {dayGroups.map((group) => (
              <div key={group.day}>
                <div className="font-sans font-extrabold text-[13px] pb-0.5 border-b border-[#111111]">
                  {group.day}
                </div>
                <div className="divide-y divide-neutral-400">
                  {group.items.map(({ section, slot, isRetake }) => (
                    <div
                      key={section.id}
                      className="py-1.5 pl-2.5 flex items-baseline justify-between gap-2.5"
                    >
                      <div className="min-w-0">
                        <div className="text-[12px] font-medium text-[#111111] leading-tight">
                          <span className="font-mono font-bold text-[11px]">{section.room}</span>
                          {' • '}
                          <span className="font-semibold">{section.name}</span>
                          {isRetake && (
                            <span className="ml-1 font-mono text-[9px] font-extrabold border border-[#111111] px-1">
                              [D]
                            </span>
                          )}
                        </div>
                        <div className="font-mono text-[9.5px] text-neutral-600 mt-0.5">
                          {section.courseCode} • {section.classLabel} • {section.sks} SKS
                        </div>
                        {settings.showLecturer && (() => {
                          const lec = getSectionLecturers(section);
                          return (
                            <div className="text-[9px] text-neutral-700 mt-0.5 leading-snug">
                              {lec.isTeamTeaching ? (
                                <>
                                  <div>W1–8: {lec.half1}</div>
                                  <div>W9–16: {lec.half2}</div>
                                </>
                              ) : (
                                <div>{lec.half1}</div>
                              )}
                            </div>
                          );
                        })()}
                      </div>
                      <div className="font-mono text-[11px] font-semibold whitespace-nowrap shrink-0">
                        {slot?.label ?? section.slotId}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            ))}
            {dayGroups.length === 0 && (
              <div className="py-10 text-center font-mono text-xs text-neutral-500">
                -- TIDAK ADA MATA KULIAH --
              </div>
            )}
          </div>

          <div className="h-[2px] bg-[#111111] mt-4 mb-2" />

          {/* Thermal Receipt Summary */}
          <div className="font-mono text-[10.5px] space-y-0.5">
            <div className="flex justify-between">
              <span>JUMLAH MATA KULIAH</span>
              <span className="font-bold">{sections.length}</span>
            </div>
            <div className="flex justify-between">
              <span>TOTAL BEBAN SKS</span>
              <span className="font-bold">
                {totalSks} / {maxSks} SKS
              </span>
            </div>
            <div className="flex justify-between">
              <span>VERIFIKASI GRAF</span>
              <span className="font-bold">{statusText}</span>
            </div>
          </div>

          {settings.showBarcode && (
            <div className="mt-4 pt-3 border-t border-dashed border-[#111111]">
              <NrpBarcode value={student.nrp} color="#111111" />
            </div>
          )}

          {settings.footerQuote && (
            <p className="mt-4 text-center font-sans text-[10px] text-neutral-700 leading-relaxed max-w-[300px] mx-auto">
              {settings.footerQuote}
            </p>
          )}
        </div>
      </div>
    );
  }

  // STYLE 3: EDITORIAL SHEET (Ref 5 — Schedule Poster with Cool Indigo Block Header)
  return (
    <div
      ref={receiptRef}
      className="w-[460px] bg-white text-[#111111] border-[3px] border-[#111111] overflow-hidden font-sans relative"
      style={{ boxSizing: 'border-box' }}
    >
      {/* Solid Indigo Header Block */}
      <div className="bg-[#2758a8] text-white px-6 py-5 border-b-[3px] border-[#111111]">
        <div className="flex items-center justify-between gap-4">
          <div className="bg-white text-[#2758a8] border-2 border-[#111111] px-3.5 py-2 rounded-xl -rotate-3 shrink-0 shadow-[3px_3px_0px_#111111]">
            <span className="font-sans font-black text-2xl tracking-tighter leading-none block">
              ITS
            </span>
            <span className="font-mono text-[8px] font-bold tracking-widest uppercase block text-[#111111] mt-0.5">
              {student.program === 'SAINS_DATA' ? 'SAINS DATA' : 'STATISTIKA'}
            </span>
          </div>
          <div className="min-w-0 text-right">
            <div className="font-sans font-black uppercase text-sm tracking-wider leading-tight">
              ★ {settings.headerTitle || 'STATISTIKA ITS'} ★
            </div>
            <div className="font-mono text-[10px] text-[#cbe8ff] mt-1">
              {settings.semesterLabel} • Sem {student.targetSemester} ({targetParityLabel})
            </div>
            <div className="font-mono text-[8.5px] text-blue-100/90 mt-0.5">
              {progressionText} • {SEMESTER_TOTAL_WEEKS} Minggu ({termRangeText})
            </div>
            <div className="font-serif italic text-[9.5px] text-blue-100/90 mt-1 leading-snug">
              {settings.facultyLine}
            </div>
          </div>
        </div>
      </div>

      {/* Sage Accent Student Strip */}
      <div className="bg-[#d6ead9] border-b-2 border-[#111111] px-6 py-3 flex items-center justify-between gap-3">
        <div className="min-w-0">
          <div className="font-mono text-[9px] font-bold uppercase tracking-wider text-neutral-700">
            Official Student Schedule
          </div>
          <div className="font-sans font-black text-base leading-tight truncate">
            {student.name}
          </div>
          <div className="font-mono text-[11px] font-bold text-[#2758a8]">{student.nrp}</div>
        </div>
        <div className="text-right shrink-0">
          <div className="bg-white border-2 border-[#111111] rounded-xl px-2.5 py-1 shadow-[2px_2px_0px_#111111]">
            <div className="font-mono text-xs font-black">
              {totalSks} / {maxSks} SKS
            </div>
            <div className="font-mono text-[9px] font-bold text-neutral-600">
              IPS {student.ips.toFixed(2)}
            </div>
          </div>
        </div>
      </div>

      {/* 2-Column Editorial Schedule Sheet */}
      <div className="px-6 py-5 space-y-3.5 relative min-h-[300px]">
        {/* Circular Verification Stamp */}
        <div
          className={`absolute top-4 right-5 w-16 h-16 rounded-full border-[2.5px] flex flex-col items-center justify-center text-center rotate-12 pointer-events-none ${
            conflictCount === 0
              ? 'border-[#2758a8] text-[#2758a8] bg-[#cbe8ff]/50'
              : 'border-[#ca0021] text-[#ca0021] bg-red-50'
          }`}
        >
          <span className="font-mono text-[8px] font-black uppercase leading-none">
            {conflictCount === 0 ? 'VERIFIED' : 'ALERT'}
          </span>
          <span className="font-sans font-black text-[10px] leading-tight mt-0.5">
            {statusText}
          </span>
        </div>

        {dayGroups.map((group) => (
          <div key={group.day} className="grid grid-cols-[62px_1fr] gap-3 items-start">
            <div className="pt-0.5">
              <div className="font-sans font-black text-base tracking-tight text-[#2758a8] leading-none">
                {DAY_SHORT_MAP[group.day]}
              </div>
              <div className="font-mono text-[9px] font-semibold text-neutral-500 mt-0.5">
                {group.day}
              </div>
            </div>
            <div className="space-y-2 border-l-2 border-[#b8c7f8] pl-3 pr-10">
              {group.items.map(({ section, slot, isRetake }) => (
                <div key={section.id} className="text-xs">
                  <div className="font-sans font-bold text-[#111111] leading-snug flex items-start gap-1.5">
                    <span className="text-[#2758a8] shrink-0">▸</span>
                    <span>
                      {section.name}
                      {isRetake && (
                        <span className="ml-1.5 bg-[#ca0021] text-white font-mono text-[8.5px] font-extrabold px-1 py-0.5 rounded">
                          WAJIB ULANG D
                        </span>
                      )}
                    </span>
                  </div>
                  <div className="pl-3.5 font-mono text-[10px] text-neutral-600 flex flex-wrap gap-x-2 mt-0.5">
                    <span className="font-bold text-[#111111]">{slot?.label ?? section.slotId}</span>
                    <span>{section.courseCode}</span>
                    <span>• {section.room}</span>
                    <span>• {section.sks} SKS</span>
                  </div>
                  {settings.showLecturer && (() => {
                    const lec = getSectionLecturers(section);
                    return (
                      <div className="pl-3.5 text-[9.5px] font-serif italic text-neutral-600 leading-snug">
                        {lec.isTeamTeaching ? (
                          <>
                            <div>
                              <span className="font-mono not-italic font-bold text-[8.5px]">W1–8:</span>{' '}
                              {lec.half1}
                            </div>
                            <div>
                              <span className="font-mono not-italic font-bold text-[8.5px]">W9–16:</span>{' '}
                              {lec.half2}
                            </div>
                          </>
                        ) : (
                          <div>{lec.half1}</div>
                        )}
                      </div>
                    );
                  })()}
                </div>
              ))}
            </div>
          </div>
        ))}

        {dayGroups.length === 0 && (
          <div className="py-14 text-center font-serif italic text-xs text-neutral-500">
            Belum ada mata kuliah terjadwal.
          </div>
        )}
      </div>

      {/* Ticket Stub Footer */}
      <div className="bg-[#d4d67d] border-t-[2.5px] border-dashed border-[#111111] px-6 py-4 space-y-3">
        {settings.footerQuote && (
          <p className="font-serif italic text-[10.5px] text-center text-[#111111] leading-snug">
            {settings.footerQuote}
          </p>
        )}
        {settings.showBarcode && <NrpBarcode value={student.nrp} color="#111111" />}
      </div>
    </div>
  );
};
