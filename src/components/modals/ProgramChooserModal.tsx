import React, { useMemo } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  BarChart3,
  CheckCircle2,
  Cpu,
  ShieldCheck,
  X,
} from 'lucide-react';
import {
  countCrossProgramConflicts,
  getSharedCrossProgramLecturers,
} from '../../algorithms/graphModel';
import { ALL_LECTURERS, LABORATORIUM_LIST } from '../../data/lecturers';
import { useScheduleStore } from '../../store/useScheduleStore';
import type { StudyProgram } from '../../types/schedule';
import { PROGRAM_META } from '../../utils/constants';

interface ProgramChooserModalProps {
  open: boolean;
  dismissible: boolean;
  activeProgram: StudyProgram;
  onChoose: (program: StudyProgram) => void;
  onClose: () => void;
}

export const ProgramChooserModal: React.FC<ProgramChooserModalProps> = ({
  open,
  dismissible,
  activeProgram,
  onChoose,
  onClose,
}) => {
  const { state } = useScheduleStore();

  const stats = useMemo(() => {
    const statCourses = state.courses.filter((c) => c.program === 'STATISTIKA');
    const sdCourses = state.courses.filter((c) => c.program === 'SAINS_DATA');
    const sharedLecturers = getSharedCrossProgramLecturers(state.courses);
    const cross = countCrossProgramConflicts(state.courses, state.timeSlots);
    return {
      statUnique: new Set(statCourses.map((c) => c.courseCode)).size,
      statSessions: statCourses.length,
      sdUnique: new Set(sdCourses.map((c) => c.courseCode)).size,
      sdSessions: sdCourses.length,
      sharedLecturerCount: sharedLecturers.length,
      crossConflicts: cross.total,
    };
  }, [state.courses, state.timeSlots]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-ink/60 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="program-chooser-title"
    >
      <div className="brutal-card animate-modal-pop w-full max-w-2xl overflow-hidden bg-surface shadow-brutal-lg">
        {/* Top Push Banner */}
        <div className="bg-sunset-pop border-b-2 border-ink px-6 py-5 flex items-start justify-between gap-3 text-ink">
          <div>
            <span className="inline-flex items-center gap-1.5 bg-white text-ink border-2 border-ink rounded-full px-3 py-0.5 font-mono text-[10px] font-extrabold uppercase tracking-wider shadow-brutal-sm">
              <span className="w-2 h-2 rounded-full bg-poppy-flame" />
              Departemen Statistika • FSAD ITS
            </span>
            <h2
              id="program-chooser-title"
              className="font-sans font-black text-2xl sm:text-3xl tracking-tight leading-tight mt-2.5 text-ink"
            >
              Pilih Program Studi
            </h2>
            <p className="font-serif text-xs sm:text-sm text-ink/85 mt-1 leading-relaxed max-w-xl">
              Karena jumlah mata kuliah dua prodi cukup banyak, pilih program studi yang ingin Anda
              kelola terlebih dahulu. Anda bisa berpindah kapan saja dari sidebar.
            </p>
          </div>
          {dismissible && (
            <button
              type="button"
              onClick={onClose}
              aria-label="Tutup pilihan program studi"
              className="brutal-btn bg-white text-ink p-1.5 shrink-0"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>

        {/* Program Cards */}
        <div className="p-6 space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {/* S1 Statistika */}
            <button
              type="button"
              onClick={() => onChoose('STATISTIKA')}
              className={`group text-left bg-blue-haze text-accent-fg border-2 border-ink rounded-2xl p-5 shadow-brutal transition-all duration-150 hover:-translate-x-0.5 hover:-translate-y-0.5 hover:shadow-brutal-lg active:translate-x-[2px] active:translate-y-[2px] active:shadow-brutal-sm cursor-pointer flex flex-col ${
                dismissible && activeProgram === 'STATISTIKA' ? 'ring-2 ring-cobalt-pulse dark:ring-white/80' : ''
              }`}
            >
              <div className="flex items-center justify-between gap-2 w-full">
                <div className="w-11 h-11 rounded-xl bg-cool-indigo dark:bg-ink text-white border-2 border-ink shadow-brutal-sm flex items-center justify-center">
                  <BarChart3 className="w-6 h-6" strokeWidth={2.4} />
                </div>
                <span className="brutal-badge bg-white text-ink text-[10px]">Lengkap • Sem I–VIII</span>
              </div>
              <h3 className="font-sans font-black text-xl mt-3.5 leading-tight">
                {PROGRAM_META.STATISTIKA.name}
              </h3>
              <p className="font-serif text-xs opacity-90 mt-1.5 leading-relaxed flex-1">
                {PROGRAM_META.STATISTIKA.description}
              </p>
              <div className="mt-4 pt-3 border-t-2 border-ink/20 dark:border-white/25 flex items-center justify-between w-full">
                <span className="font-mono text-xs font-extrabold">
                  {stats.statUnique} MK • {stats.statSessions} sesi
                </span>
                <span className="inline-flex items-center gap-1 bg-ink text-white text-xs font-bold px-3 py-1 rounded-xl group-hover:bg-white group-hover:text-ink transition-colors">
                  Masuk
                  <ArrowRight className="w-3.5 h-3.5" />
                </span>
              </div>
            </button>

            {/* S1 Sains Data */}
            <button
              type="button"
              onClick={() => onChoose('SAINS_DATA')}
              className={`group text-left bg-sage-mist text-accent-fg border-2 border-ink rounded-2xl p-5 shadow-brutal transition-all duration-150 hover:-translate-x-0.5 hover:-translate-y-0.5 hover:shadow-brutal-lg active:translate-x-[2px] active:translate-y-[2px] active:shadow-brutal-sm cursor-pointer flex flex-col ${
                dismissible && activeProgram === 'SAINS_DATA' ? 'ring-2 ring-sunset-pop' : ''
              }`}
            >
              <div className="flex items-center justify-between gap-2 w-full">
                <div className="w-11 h-11 rounded-xl bg-sunset-pop text-ink border-2 border-ink shadow-brutal-sm flex items-center justify-center">
                  <Cpu className="w-6 h-6" strokeWidth={2.4} />
                </div>
                <span
                  className={`brutal-badge text-[10px] ${
                    PROGRAM_META.SAINS_DATA.isPartial
                      ? 'bg-spring-field text-accent-fg'
                      : 'bg-white text-ink'
                  }`}
                >
                  {PROGRAM_META.SAINS_DATA.isPartial ? 'Parsial • Sem I–V' : 'Lengkap • Sem I–VIII'}
                </span>
              </div>
              <h3 className="font-sans font-black text-xl mt-3.5 leading-tight">
                {PROGRAM_META.SAINS_DATA.name}
              </h3>
              <p className="font-serif text-xs opacity-90 mt-1.5 leading-relaxed flex-1">
                {PROGRAM_META.SAINS_DATA.description}
              </p>
              <div className="mt-4 pt-3 border-t-2 border-ink/20 dark:border-white/25 flex items-center justify-between w-full">
                <span className="font-mono text-xs font-extrabold">
                  {stats.sdUnique} MK • {stats.sdSessions} sesi
                </span>
                <span className="inline-flex items-center gap-1 bg-ink text-white text-xs font-bold px-3 py-1 rounded-xl group-hover:bg-sunset-pop group-hover:text-ink transition-colors">
                  Masuk
                  <ArrowRight className="w-3.5 h-3.5" />
                </span>
              </div>
            </button>
          </div>

          {/* Cross-Program Safety Guarantee */}
          <div className="bg-surface-subtle text-fg border-2 border-ink rounded-2xl px-4 py-3 shadow-brutal-sm flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
            <div className="flex items-start gap-2">
              <ShieldCheck className="w-4 h-4 text-emerald-700 dark:text-emerald-400 shrink-0 mt-0.5" />
              <span className="leading-snug">
                <strong>Sinkron Lintas Prodi Aktif:</strong> {ALL_LECTURERS.length} dosen (
                {stats.sharedLecturerCount} mengajar di kedua prodi) &amp; {LABORATORIUM_LIST.length}{' '}
                laboratorium dijaga <strong>0 bentrok jadwal</strong> per paruh 8 minggu (W1–8 &amp;
                W9–16, total 16 minggu/semester).
              </span>
            </div>
            <span
              className={`brutal-badge text-[10px] shrink-0 self-start sm:self-center ${
                stats.crossConflicts === 0
                  ? 'bg-sage-mist text-accent-fg'
                  : 'bg-poppy-flame text-white'
              }`}
            >
              {stats.crossConflicts === 0 ? (
                <CheckCircle2 className="w-3 h-3" />
              ) : (
                <AlertTriangle className="w-3 h-3" />
              )}
              {stats.crossConflicts} bentrok lintas prodi
            </span>
          </div>
        </div>
      </div>
    </div>
  );
};
