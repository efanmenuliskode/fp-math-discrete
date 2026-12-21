import React, { useMemo, useRef, useState } from 'react';
import {
  BookOpen,
  CalendarDays,
  CheckCircle2,
  Download,
  AlertTriangle,
  HelpCircle,
  Info,
  Menu,
  Moon,
  Network,
  Receipt,
  RotateCcw,
  ShieldCheck,
  Sun,
  Upload,
  Users,
  X,
  XCircle,
} from 'lucide-react';
import { countCrossProgramConflicts } from '../../algorithms/graphModel';
import { useScheduleStore } from '../../store/useScheduleStore';
import type { AppTab, SchedulerMode, StudyProgram } from '../../types/schedule';
import { PROGRAM_META } from '../../utils/constants';

interface AppShellProps {
  activeTab: AppTab;
  schedulerMode: SchedulerMode;
  activeProgram: StudyProgram;
  theme: 'light' | 'dark';
  onToggleTheme: (next?: 'light' | 'dark') => void;
  onSelectTab: (tab: AppTab) => void;
  onSelectSchedulerMode: (mode: SchedulerMode) => void;
  onSelectProgram: (program: StudyProgram) => void;
  onOpenProgramChooser: () => void;
  onOpenCourseManager: () => void;
  children: React.ReactNode;
}

const SCHEDULER_SUB_ITEMS: Array<{
  id: SchedulerMode;
  label: string;
  icon: React.ReactNode;
}> = [
  {
    id: 'master',
    label: 'Jadwal Master',
    icon: <Network className="w-3.5 h-3.5" strokeWidth={2.4} />,
  },
  {
    id: 'student',
    label: 'Mode Mahasiswa',
    icon: <Users className="w-3.5 h-3.5" strokeWidth={2.4} />,
  },
];

const NAV_ITEMS: Array<{ id: AppTab; label: string; sub: string; icon: React.ReactNode }> = [
  {
    id: 'calendar',
    label: 'Master Calendar',
    sub: 'Jadwal bulanan & event',
    icon: <CalendarDays className="w-5 h-5" strokeWidth={2.3} />,
  },
  {
    id: 'scheduler',
    label: 'Graph Scheduler',
    sub: 'Coloring, BFS & Dijkstra',
    icon: <Network className="w-5 h-5" strokeWidth={2.3} />,
  },
  {
    id: 'receipt',
    label: 'Checkout Receipt',
    sub: 'Struk jadwal & PNG HD',
    icon: <Receipt className="w-5 h-5" strokeWidth={2.3} />,
  },
  {
    id: 'guide',
    label: 'Panduan',
    sub: 'Cara pakai & langkah',
    icon: <HelpCircle className="w-5 h-5" strokeWidth={2.3} />,
  },
];

export const AppShell: React.FC<AppShellProps> = ({
  activeTab,
  schedulerMode,
  activeProgram,
  theme,
  onToggleTheme,
  onSelectTab,
  onSelectSchedulerMode,
  onSelectProgram,
  onOpenProgramChooser,
  onOpenCourseManager,
  children,
}) => {
  const { state, exportJson, importJson, resetDefault, toast, dismissToast, notify } =
    useScheduleStore();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [confirmReset, setConfirmReset] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const programCourses = useMemo(
    () => state.courses.filter((c) => c.program === activeProgram),
    [state.courses, activeProgram]
  );
  const uniqueCourseCount = useMemo(
    () => new Set(programCourses.map((c) => c.courseCode)).size,
    [programCourses]
  );
  const programStudentCount = useMemo(
    () => state.students.filter((s) => s.program === activeProgram).length,
    [state.students, activeProgram]
  );
  const crossConflicts = useMemo(
    () => countCrossProgramConflicts(state.courses, state.timeSlots),
    [state.courses, state.timeSlots]
  );

  const handleExport = () => {
    const json = exportJson();
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    const stamp = new Date().toISOString().slice(0, 10);
    a.href = url;
    a.download = `grafkuliah-its-backup-${stamp}.json`;
    a.click();
    URL.revokeObjectURL(url);
    notify('Backup JSON berhasil diunduh.', 'success');
  };

  const handleImportFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const text = await file.text();
      const res = importJson(text);
      if (res.ok) {
        notify(`Data backup "${file.name}" berhasil dimuat.`, 'success');
      } else {
        notify(res.error ?? 'Gagal mengimpor JSON.', 'error');
      }
    } catch {
      notify('Tidak dapat membaca file backup.', 'error');
    }
  };

  const handleConfirmReset = () => {
    resetDefault();
    setConfirmReset(false);
    setMobileOpen(false);
    notify(
      'Data berhasil di-reset ke Kurikulum Statistika & Sains Data ITS 2023–2028 default (DSATUR).',
      'info'
    );
  };

  const sidebarContent = (
    <div className="flex flex-col h-full overflow-y-auto bg-sunset-pop border-2 border-ink rounded-[26px] shadow-brutal-lg p-4 text-ink">
      {/* Brand Badge — inspired by reference 2 */}
      <div className="mb-3">
        <button
          type="button"
          onClick={onOpenProgramChooser}
          className="w-full text-left bg-white border-2 border-ink rounded-2xl shadow-brutal px-4 py-2.5 -rotate-1 hover:rotate-0 transition-transform cursor-pointer"
          title="Klik untuk membuka dialog pilih program studi"
        >
          <div className="flex items-center justify-between gap-2">
            <span className="font-sans font-black text-2xl tracking-tight leading-none text-ink">
              GrafKuliah
            </span>
            <span className="inline-block w-3 h-3 rounded-full bg-poppy-flame border-2 border-ink" />
          </div>
          <p className="mt-1 font-mono text-[10px] font-semibold uppercase tracking-widest text-neutral-600">
            {PROGRAM_META[activeProgram].name} • ITS
          </p>
        </button>
      </div>

      {/* Quick Program Switcher */}
      <div className="mb-3 bg-white/95 border-2 border-ink rounded-2xl p-1 shadow-brutal-sm grid grid-cols-2 gap-1">
        {(['STATISTIKA', 'SAINS_DATA'] as StudyProgram[]).map((prog) => {
          const active = activeProgram === prog;
          return (
            <button
              key={prog}
              type="button"
              onClick={() => {
                onSelectProgram(prog);
                setMobileOpen(false);
              }}
              className={`py-1.5 px-2 rounded-xl text-[11px] font-extrabold transition-colors cursor-pointer truncate ${
                active ? 'bg-ink text-white' : 'text-ink hover:bg-neutral-100'
              }`}
            >
              {PROGRAM_META[prog].shortName}
            </button>
          );
        })}
      </div>

      {/* Main Navigation */}
      <nav className="flex flex-col gap-1.5" aria-label="Navigasi utama">
        {NAV_ITEMS.map((item) => {
          const isActive = activeTab === item.id;
          return (
            <div key={item.id} className="flex flex-col gap-1.5">
              <button
                type="button"
                onClick={() => {
                  onSelectTab(item.id);
                  setMobileOpen(false);
                }}
                className={`w-full flex items-center gap-3 px-3.5 py-2 rounded-2xl border-2 border-ink text-left transition-all duration-100 cursor-pointer ${
                  isActive
                    ? 'bg-ink text-white shadow-brutal-sm translate-x-[1px] translate-y-[1px]'
                    : 'bg-white text-ink shadow-brutal-md hover:-translate-x-[1px] hover:-translate-y-[1px] hover:shadow-brutal'
                }`}
              >
                <span className="shrink-0">{item.icon}</span>
                <span className="min-w-0">
                  <span className="block font-sans font-bold text-sm leading-tight">
                    {item.label}
                  </span>
                  <span
                    className={`block text-[11px] leading-tight mt-0.5 truncate ${
                      isActive ? 'text-neutral-300' : 'text-neutral-500'
                    }`}
                  >
                    {item.sub}
                  </span>
                </span>
              </button>

              {item.id === 'scheduler' && (
                <div
                  className="ml-3.5 pl-2.5 border-l-2 border-ink/75 flex flex-col gap-1.5"
                  role="group"
                  aria-label="Mode Graph Scheduler"
                >
                  {SCHEDULER_SUB_ITEMS.map((sub) => {
                    const isSubActive = activeTab === 'scheduler' && schedulerMode === sub.id;
                    return (
                      <button
                        key={sub.id}
                        type="button"
                        onClick={() => {
                          onSelectSchedulerMode(sub.id);
                          setMobileOpen(false);
                        }}
                        aria-current={isSubActive ? 'page' : undefined}
                        className={`w-full flex items-center justify-between gap-2 px-3 py-1.5 rounded-xl border-2 border-ink text-left text-xs font-extrabold transition-all duration-100 cursor-pointer ${
                          isSubActive
                            ? 'bg-ink text-white shadow-[2px_2px_0px_#111] translate-x-[1px]'
                            : 'bg-white/95 text-ink shadow-brutal-sm hover:bg-white hover:-translate-x-[1px] hover:-translate-y-[1px]'
                        }`}
                      >
                        <span className="inline-flex items-center gap-2 whitespace-nowrap">
                          <span className="shrink-0">{sub.icon}</span>
                          <span>{sub.label}</span>
                        </span>
                        {isSubActive && (
                          <span
                            className="w-2 h-2 rounded-full bg-sunset-pop shrink-0"
                            aria-hidden="true"
                          />
                        )}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          );
        })}
      </nav>

      {/* Live Local Stats Pill */}
      <div className="mt-2.5 bg-white/95 border-2 border-ink rounded-2xl px-3 py-2 shadow-brutal-sm space-y-1.5 text-ink">
        <div className="flex items-center justify-between font-mono text-[9.5px] font-bold uppercase tracking-wider text-neutral-600">
          <span>{PROGRAM_META[activeProgram].shortName}</span>
          <span>Dept: {state.courses.length} sesi</span>
        </div>
        <div className="grid grid-cols-3 gap-1.5 text-center">
          <div className="bg-sage-mist text-accent-fg border border-ink rounded-lg py-1">
            <div className="font-mono font-bold text-sm leading-none">{uniqueCourseCount}</div>
            <div className="text-[10px] font-semibold mt-0.5">MK</div>
          </div>
          <div className="bg-blue-haze text-accent-fg border border-ink rounded-lg py-1">
            <div className="font-mono font-bold text-sm leading-none">{programCourses.length}</div>
            <div className="text-[10px] font-semibold mt-0.5">Sesi</div>
          </div>
          <div className="bg-spring-field text-accent-fg border border-ink rounded-lg py-1">
            <div className="font-mono font-bold text-sm leading-none">{programStudentCount}</div>
            <div className="text-[10px] font-semibold mt-0.5">Mhs</div>
          </div>
        </div>
        <div
          className={`flex items-center justify-center gap-1 rounded-lg border border-ink px-2 py-1 font-mono text-[9.5px] font-extrabold ${
            crossConflicts.total === 0 ? 'bg-sage-mist text-accent-fg' : 'bg-poppy-flame text-white'
          }`}
          title="Status bentrok dosen & ruang antara S1 Statistika dan S1 Sains Data"
        >
          <ShieldCheck className="w-3 h-3 shrink-0" />
          <span className="truncate">
            {crossConflicts.total === 0
              ? 'Lintas Prodi: 0 Bentrok'
              : `Lintas Prodi: ${crossConflicts.total} Bentrok!`}
          </span>
        </div>
      </div>

      {/* Theme Mode Switcher (Light / Dark Ref 2 Palette) */}
      <div
        className="mt-2.5 bg-white/95 border-2 border-ink rounded-2xl p-1 shadow-brutal-sm grid grid-cols-2 gap-1"
        role="group"
        aria-label="Pilih tema warna"
      >
        <button
          type="button"
          onClick={() => onToggleTheme('light')}
          aria-pressed={theme === 'light'}
          className={`inline-flex items-center justify-center gap-1.5 py-1.5 px-2 rounded-xl text-[11px] font-extrabold transition-colors cursor-pointer ${
            theme === 'light' ? 'bg-ink text-white' : 'text-ink hover:bg-neutral-100'
          }`}
        >
          <Sun className="w-3.5 h-3.5" strokeWidth={2.4} />
          Terang
        </button>
        <button
          type="button"
          onClick={() => onToggleTheme('dark')}
          aria-pressed={theme === 'dark'}
          className={`inline-flex items-center justify-center gap-1.5 py-1.5 px-2 rounded-xl text-[11px] font-extrabold transition-colors cursor-pointer ${
            theme === 'dark' ? 'bg-ink text-white' : 'text-ink hover:bg-neutral-100'
          }`}
        >
          <Moon className="w-3.5 h-3.5" strokeWidth={2.4} />
          Gelap
        </button>
      </div>

      {/* Bottom Utility Actions */}
      <div className="mt-auto pt-3 flex flex-col gap-1.5">
        <button
          type="button"
          onClick={() => {
            onOpenCourseManager();
            setMobileOpen(false);
          }}
          className="brutal-btn bg-ink text-white px-3.5 py-2.5 text-xs rounded-2xl w-full"
        >
          <BookOpen className="w-4 h-4" strokeWidth={2.25} />
          Kelola Matkul &amp; Dosen
        </button>

        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={handleExport}
            className="brutal-btn bg-white text-ink px-2.5 py-2 text-xs rounded-2xl"
          >
            <Download className="w-3.5 h-3.5" strokeWidth={2.25} />
            Export
          </button>
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="brutal-btn bg-white text-ink px-2.5 py-2 text-xs rounded-2xl"
          >
            <Upload className="w-3.5 h-3.5" strokeWidth={2.25} />
            Import
          </button>
        </div>

        <button
          type="button"
          onClick={() => setConfirmReset(true)}
          className="brutal-btn bg-white text-poppy-flame px-3 py-2 text-xs rounded-2xl w-full"
        >
          <RotateCcw className="w-3.5 h-3.5" strokeWidth={2.25} />
          Reset Data Default
        </button>

        <p className="text-center font-mono text-[10px] font-semibold text-ink/80 pt-1">
          MATDIS • Kurikulum 2023–2028
        </p>
      </div>

      <input
        ref={fileInputRef}
        type="file"
        accept="application/json,.json"
        className="hidden"
        onChange={handleImportFile}
      />
    </div>
  );

  return (
    <div className="min-h-screen flex flex-col lg:flex-row">
      {/* Mobile Header */}
      <header className="lg:hidden sticky top-0 z-30 bg-sunset-pop border-b-2 border-ink px-4 py-3 flex items-center justify-between shadow-brutal-sm text-ink">
        <div className="bg-white border-2 border-ink rounded-xl px-3 py-1 shadow-brutal-sm -rotate-1">
          <span className="font-sans font-black text-lg tracking-tight text-ink">GrafKuliah</span>
        </div>
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => onToggleTheme()}
            aria-label={theme === 'dark' ? 'Beralih ke mode terang' : 'Beralih ke mode gelap'}
            title={theme === 'dark' ? 'Mode Terang' : 'Mode Gelap'}
            className="brutal-btn bg-white text-ink p-2 rounded-xl"
          >
            {theme === 'dark' ? (
              <Sun className="w-4 h-4" strokeWidth={2.5} />
            ) : (
              <Moon className="w-4 h-4" strokeWidth={2.5} />
            )}
          </button>
          <button
            type="button"
            onClick={onOpenProgramChooser}
            className="font-mono text-[11px] font-bold bg-ink text-white px-2.5 py-1 rounded-full cursor-pointer"
          >
            {PROGRAM_META[activeProgram].shortName}
          </button>
          <button
            type="button"
            onClick={() => setMobileOpen(true)}
            aria-label="Buka menu navigasi"
            className="brutal-btn bg-white text-ink p-2 rounded-xl"
          >
            <Menu className="w-5 h-5" strokeWidth={2.5} />
          </button>
        </div>
      </header>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="lg:hidden fixed inset-0 z-50 flex">
          <div
            className="fixed inset-0 bg-ink/50"
            onClick={() => setMobileOpen(false)}
            aria-hidden="true"
          />
          <div className="relative z-10 w-[290px] max-w-[85vw] p-3 h-full overflow-y-auto">
            <button
              type="button"
              onClick={() => setMobileOpen(false)}
              aria-label="Tutup menu"
              className="absolute top-6 right-6 z-20 brutal-btn bg-white text-ink p-1.5 rounded-xl"
            >
              <X className="w-4 h-4" />
            </button>
            {sidebarContent}
          </div>
        </div>
      )}

      {/* Desktop Floating Sidebar */}
      <aside className="hidden lg:block w-[276px] shrink-0 p-4">
        <div className="sticky top-4 h-[calc(100vh-2rem)]">{sidebarContent}</div>
      </aside>

      {/* Main Content Area */}
      <main className="flex-1 min-w-0 p-4 lg:p-6 lg:pl-2">
        <div className="max-w-[1440px] mx-auto">{children}</div>
      </main>

      {/* Reset Confirmation Modal */}
      {confirmReset && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-ink/60 backdrop-blur-[2px]">
          <div className="brutal-card animate-modal-pop max-w-md w-full p-6">
            <div className="flex items-start gap-3">
              <div className="p-2.5 rounded-xl bg-poppy-flame text-white border-2 border-ink shrink-0">
                <AlertTriangle className="w-5 h-5" />
              </div>
              <div>
                <h3 className="font-sans font-extrabold text-lg">Reset Data Default?</h3>
                <p className="font-serif text-sm text-fg-muted mt-1">
                  Seluruh perubahan katalog mata kuliah (Statistika &amp; Sains Data), data
                  mahasiswa, dan event khusus akan dikembalikan ke dataset awal Departemen
                  Statistika ITS 2023–2028 (jadwal DSATUR bebas bentrok lintas prodi).
                </p>
              </div>
            </div>
            <div className="mt-5 flex justify-end gap-2.5">
              <button
                type="button"
                onClick={() => setConfirmReset(false)}
                className="brutal-btn bg-white text-ink px-4 py-2 text-sm"
              >
                Batal
              </button>
              <button
                type="button"
                onClick={handleConfirmReset}
                className="brutal-btn bg-poppy-flame text-white px-4 py-2 text-sm"
              >
                Ya, Reset Sekarang
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Toast Notification */}
      {toast && (
        <div className="fixed bottom-5 right-5 z-50 max-w-sm">
          <div
            role="status"
            className={`flex items-start gap-2.5 border-2 border-ink rounded-2xl shadow-brutal px-4 py-3 text-sm font-semibold ${
              toast.tone === 'success'
                ? 'bg-sage-mist text-accent-fg'
                : toast.tone === 'warning'
                  ? 'bg-spring-field text-accent-fg'
                  : toast.tone === 'error'
                    ? 'bg-poppy-flame text-white'
                    : 'bg-blue-haze text-accent-fg'
            }`}
          >
            <span className="mt-0.5 shrink-0">
              {toast.tone === 'success' && <CheckCircle2 className="w-4 h-4" />}
              {toast.tone === 'warning' && <AlertTriangle className="w-4 h-4" />}
              {toast.tone === 'error' && <XCircle className="w-4 h-4" />}
              {toast.tone === 'info' && <Info className="w-4 h-4" />}
            </span>
            <span className="flex-1 leading-snug">{toast.text}</span>
            <button
              type="button"
              onClick={dismissToast}
              aria-label="Tutup notifikasi"
              className="opacity-70 hover:opacity-100"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
