import React from 'react';
import { Network, Users } from 'lucide-react';
import { MasterColoringPanel } from '../components/scheduler/MasterColoringPanel';
import { StudentSchedulerPanel } from '../components/scheduler/StudentSchedulerPanel';
import type { SchedulerMode, StudyProgram } from '../types/schedule';
import { PROGRAM_META } from '../utils/constants';

interface GraphSchedulerPageProps {
  activeProgram: StudyProgram;
  mode: SchedulerMode;
  selectedStudentId: string | null;
  onSelectStudent: (id: string) => void;
  onOpenCheckout: (studentId: string) => void;
}

export const GraphSchedulerPage: React.FC<GraphSchedulerPageProps> = ({
  activeProgram,
  mode,
  selectedStudentId,
  onSelectStudent,
  onOpenCheckout,
}) => {
  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-3">
        <div>
          <div className="flex flex-wrap items-center gap-1.5 mb-2">
            <span className="brutal-badge bg-blue-breeze text-accent-fg text-[11px] uppercase tracking-wider">
              Engine Algoritma Graf • {PROGRAM_META[activeProgram].name}
            </span>
            <span
              className={`brutal-badge text-[11px] ${
                mode === 'student'
                  ? 'bg-sage-mist text-accent-fg'
                  : 'bg-sunset-pop text-ink'
              }`}
            >
              {mode === 'student' ? (
                <>
                  <Users className="w-3 h-3" />
                  Mode Mahasiswa
                </>
              ) : (
                <>
                  <Network className="w-3 h-3" />
                  Jadwal Master
                </>
              )}
            </span>
          </div>
          <h1 className="font-sans font-black text-3xl sm:text-4xl tracking-tight leading-none">
            Graph Scheduler
          </h1>
          <p className="font-serif text-sm text-fg-muted mt-1.5">
            {mode === 'master'
              ? 'Mode Jadwal Master — susun jadwal bebas bentrok lintas prodi dengan Graph Coloring (Greedy, Welsh-Powell, DSATUR).'
              : 'Mode Mahasiswa — kelola profil IPS, wajib ulang (D), dan optimasi KRS via BFS, Dijkstra, serta Independent Set.'}
          </p>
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
