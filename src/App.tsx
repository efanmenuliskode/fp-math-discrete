import React, { useCallback, useEffect, useState } from 'react';
import { AppShell } from './components/layout/AppShell';
import { CourseManagerModal } from './components/modals/CourseManagerModal';
import { ProgramChooserModal } from './components/modals/ProgramChooserModal';
import { CheckoutReceiptPage } from './pages/CheckoutReceiptPage';
import { GraphSchedulerPage } from './pages/GraphSchedulerPage';
import { MasterCalendarPage } from './pages/MasterCalendarPage';
import { UserGuidePage } from './pages/UserGuidePage';
import { ScheduleProvider, useScheduleStore } from './store/useScheduleStore';
import type { AppTab, SchedulerMode, StudyProgram } from './types/schedule';
import { PROGRAM_META } from './utils/constants';

const PROGRAM_STORAGE_KEY = 'grafkuliah_active_program';
const PROGRAM_PROMPTED_SESSION_KEY = 'grafkuliah_program_prompted';
const THEME_STORAGE_KEY = 'grafkuliah_theme';

export type ThemeMode = 'light' | 'dark';

const GrafKuliahApp: React.FC = () => {
  const { state, updateReceiptSettings, notify } = useScheduleStore();

  const [theme, setTheme] = useState<ThemeMode>(() => {
    try {
      return window.localStorage.getItem(THEME_STORAGE_KEY) === 'dark' ? 'dark' : 'light';
    } catch {
      return 'light';
    }
  });

  useEffect(() => {
    document.documentElement.classList.toggle('dark', theme === 'dark');
    try {
      window.localStorage.setItem(THEME_STORAGE_KEY, theme);
    } catch {
      // ignore storage restrictions
    }
  }, [theme]);

  const handleToggleTheme = useCallback((next?: ThemeMode) => {
    setTheme((prev) => next ?? (prev === 'dark' ? 'light' : 'dark'));
  }, []);

  const [activeProgram, setActiveProgram] = useState<StudyProgram>(() => {
    try {
      const saved = window.localStorage.getItem(PROGRAM_STORAGE_KEY);
      return saved === 'SAINS_DATA' ? 'SAINS_DATA' : 'STATISTIKA';
    } catch {
      return 'STATISTIKA';
    }
  });

  const [hasPrompted, setHasPrompted] = useState<boolean>(() => {
    try {
      return window.sessionStorage.getItem(PROGRAM_PROMPTED_SESSION_KEY) === '1';
    } catch {
      return false;
    }
  });

  const [programChooserOpen, setProgramChooserOpen] = useState<boolean>(() => !hasPrompted);
  const [activeTab, setActiveTab] = useState<AppTab>('calendar');
  const [schedulerMode, setSchedulerMode] = useState<SchedulerMode>('master');
  const [selectedStudentId, setSelectedStudentId] = useState<string | null>(null);
  const [courseManagerOpen, setCourseManagerOpen] = useState(false);

  // Sync browser tab title & default receipt header when switching program (without overwriting custom titles)
  useEffect(() => {
    document.title = `GrafKuliah — ${PROGRAM_META[activeProgram].name} ITS`;
  }, [activeProgram]);

  const handleSelectProgram = useCallback(
    (program: StudyProgram, fromModal = false) => {
      const prevMeta = PROGRAM_META[activeProgram];
      const nextMeta = PROGRAM_META[program];

      setActiveProgram(program);
      setSelectedStudentId(null);
      setHasPrompted(true);
      setProgramChooserOpen(false);

      try {
        window.localStorage.setItem(PROGRAM_STORAGE_KEY, program);
        window.sessionStorage.setItem(PROGRAM_PROMPTED_SESSION_KEY, '1');
      } catch {
        // ignore storage restrictions
      }

      // Auto-sync receipt header/faculty only if it still matches a program default
      const curTitle = state.receiptSettings.headerTitle.trim().toUpperCase();
      const isDefaultTitle =
        curTitle === prevMeta.headerTitle ||
        curTitle === PROGRAM_META.STATISTIKA.headerTitle ||
        curTitle === PROGRAM_META.SAINS_DATA.headerTitle;

      const curFaculty = state.receiptSettings.facultyLine.trim();
      const isDefaultFaculty =
        curFaculty === prevMeta.facultyLine ||
        curFaculty === PROGRAM_META.STATISTIKA.facultyLine ||
        curFaculty === PROGRAM_META.SAINS_DATA.facultyLine ||
        curFaculty === 'Departemen Statistika • FSAD ITS';

      if (isDefaultTitle || isDefaultFaculty) {
        updateReceiptSettings({
          ...(isDefaultTitle ? { headerTitle: nextMeta.headerTitle } : {}),
          ...(isDefaultFaculty ? { facultyLine: nextMeta.facultyLine } : {}),
        });
      }

      if (fromModal || program !== activeProgram) {
        notify(
          `Program studi aktif: ${nextMeta.name}. Jadwal dosen & ruang lintas prodi tetap dijaga 0 bentrok.`,
          'info'
        );
      }
    },
    [activeProgram, notify, state.receiptSettings.facultyLine, state.receiptSettings.headerTitle, updateReceiptSettings]
  );

  const handleSelectSchedulerMode = useCallback((mode: SchedulerMode) => {
    setSchedulerMode(mode);
    setActiveTab('scheduler');
  }, []);

  return (
    <AppShell
      activeTab={activeTab}
      schedulerMode={schedulerMode}
      activeProgram={activeProgram}
      theme={theme}
      onToggleTheme={handleToggleTheme}
      onSelectTab={setActiveTab}
      onSelectSchedulerMode={handleSelectSchedulerMode}
      onSelectProgram={(p) => handleSelectProgram(p, false)}
      onOpenProgramChooser={() => setProgramChooserOpen(true)}
      onOpenCourseManager={() => setCourseManagerOpen(true)}
    >
      {activeTab === 'calendar' && (
        <MasterCalendarPage
          activeProgram={activeProgram}
          onOpenCourseManager={() => setCourseManagerOpen(true)}
          onGoToScheduler={() => handleSelectSchedulerMode('master')}
        />
      )}

      {activeTab === 'scheduler' && (
        <GraphSchedulerPage
          activeProgram={activeProgram}
          mode={schedulerMode}
          selectedStudentId={selectedStudentId}
          onSelectStudent={setSelectedStudentId}
          onOpenCheckout={(studentId) => {
            setSelectedStudentId(studentId);
            setActiveTab('receipt');
          }}
        />
      )}

      {activeTab === 'receipt' && (
        <CheckoutReceiptPage
          activeProgram={activeProgram}
          selectedStudentId={selectedStudentId}
          onSelectStudent={setSelectedStudentId}
          onBackToScheduler={() => {
            setSchedulerMode('student');
            setActiveTab('scheduler');
          }}
        />
      )}

      {activeTab === 'guide' && <UserGuidePage />}

      <CourseManagerModal
        open={courseManagerOpen}
        activeProgram={activeProgram}
        onClose={() => setCourseManagerOpen(false)}
      />

      <ProgramChooserModal
        open={programChooserOpen}
        dismissible={hasPrompted}
        activeProgram={activeProgram}
        onChoose={(p) => handleSelectProgram(p, true)}
        onClose={() => setProgramChooserOpen(false)}
      />
    </AppShell>
  );
};

export const App: React.FC = () => {
  return (
    <ScheduleProvider>
      <GrafKuliahApp />
    </ScheduleProvider>
  );
};

export default App;
