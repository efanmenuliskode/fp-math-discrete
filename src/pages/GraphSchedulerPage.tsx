import React from 'react';
import { Network, Users } from 'lucide-react';
import { MasterColoringPanel } from '../components/scheduler/MasterColoringPanel';
import { StudentSchedulerPanel } from '../components/scheduler/StudentSchedulerPanel';
import type { StudyProgram } from '../types/schedule';
import { PROGRAM_META } from '../utils/constants';

interface GraphSchedulerPageProps {
  activeProgram: StudyProgram;
  mode: 'master' | 'student';
  onChangeMode: (mode: 'master' | 'student') => void;
  selectedStudentId: string | null;
  onSelectStudent: (id: string) => void;
  onOpenCheckout: (studentId: string) => void;
}

export const GraphSchedulerPage: React.FC<GraphSchedulerPageProps> = ({
  activeProgram,
  mode,
  onChangeMode,
  selectedStudentId,
  onSelectStudent,
  onOpenCheckout,
}) => {

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div>
          <span className="brutal-badge bg-blue-breeze text-ink text-[11px] uppercase tracking-wider mb-2">
            Engine Algoritma Graf • {PROGRAM_META[activeProgram].name}
          </span>
          <h1 className="font-sans font-black text-3xl sm:text-4xl tracking-tight leading-none">
            Graph Scheduler
          </h1>
          <p className="font-serif text-sm text-neutral-600 mt-1.5">
            Susun jadwal master dengan Graph Coloring (Greedy, Welsh-Powell, DSATUR) atau optimasi
            jadwal mahasiswa via BFS, Dijkstra, dan Independent Set.
          </p>
        </div>

        {/* Mode Switcher */}
        <div className="inline-flex bg-white border-2 border-ink rounded-2xl p-1 shadow-brutal-sm">
          <button
            type="button"
            onClick={() => onChangeMode('master')}
            className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs sm:text-sm font-extrabold transition-colors cursor-pointer ${
              mode === 'master' ? 'bg-ink text-white' : 'text-ink hover:bg-canvas'
            }`}
          >
            <Network className="w-4 h-4" />
            Mode 1: Jadwal Master
          </button>
          <button
            type="button"
            onClick={() => onChangeMode('student')}
            className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs sm:text-sm font-extrabold transition-colors cursor-pointer ${
              mode === 'student' ? 'bg-ink text-white' : 'text-ink hover:bg-canvas'
            }`}
          >
            <Users className="w-4 h-4" />
            Mode 2: Mahasiswa
          </button>
        </div>
      </div>

      {mode === 'master' ? (
        <MasterColoringPanel activeProgram={activeProgram} />
      ) : (
        <StudentSchedulerPanel
          activeProgram={activeProgram}
          selectedStudentId={selectedStudentId}
          onSelectStudent={onSelectStudent}
          onOpenCheckout={onOpenCheckout}
        />
      )}
    </div>
  );
};
