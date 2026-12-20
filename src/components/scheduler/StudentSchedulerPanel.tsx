import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Info,
  Lock,
  Plus,
  Route,
  Search,
  Sparkles,
  Trash2,
  Unlock,
  UserPlus,
  Wand2,
  X,
} from 'lucide-react';
import {
  checkBipartiteBFS,
  findAlternativeSectionBFS,
  findConflictComponentsBFS,
  type BfsSwapResult,
} from '../../algorithms/bfsAnalysis';
import {
  DEFAULT_PREFERENCES,
  optimizeScheduleDijkstra,
  type DijkstraOptimizationResult,
  type OptimizationPreferences,
} from '../../algorithms/dijkstraOptimizer';
import { buildStudentConflictGraph } from '../../algorithms/graphModel';
import { solveMaxSksConflictFree, type IndependentSetResult } from '../../algorithms/independentSet';
import { LABORATORIUM_LIST } from '../../data/lecturers';
import { useScheduleStore } from '../../store/useScheduleStore';
import type {
  ActiveSemesterParity,
  CompletedSemester,
  CourseSection,
  SemesterParity,
  StudentRecord,
  StudyProgram,
} from '../../types/schedule';
import {
  DAY_SHORT_MAP,
  formatCurrentSemesterShort,
  formatDurationId,
  formatTermDateRangeId,
  getDayIndex,
  getGraphColor,
  getOppositeParity,
  getSectionLecturers,
  getSemesterParity,
  getSemesterParityLabel,
  getSemestersForParity,
  getTargetSemester,
  PROGRAM_META,
  RMK_LIST,
  sectionMatchesLecturerQuery,
  SEMESTER_TOTAL_WEEKS,
  YEAR_META,
} from '../../utils/constants';
import {
  canAssignCourse,
  getDeferredRetakeCourses,
  getIpsTierLabel,
  getMaxSksByIps,
  getMissingRetakeCourses,
  getStudentAssignedSections,
  getUniqueCourseCatalog,
  getYearFromSemester,
  isUpperSemesterAllowed,
} from '../../utils/ipsQuota';
import { GraphVisualizer } from '../graph/GraphVisualizer';

interface StudentSchedulerPanelProps {
  activeProgram: StudyProgram;
  selectedStudentId: string | null;
  onSelectStudent: (id: string) => void;
  onOpenCheckout: (studentId: string) => void;
}

type InspectorTab = 'bfs' | 'dijkstra' | 'independent';

export const StudentSchedulerPanel: React.FC<StudentSchedulerPanelProps> = ({
  activeProgram,
  selectedStudentId,
  onSelectStudent,
  onOpenCheckout,
}) => {
  const { state, slotMap, addStudent, updateStudent, deleteStudent, notify } = useScheduleStore();
  const programMeta = PROGRAM_META[activeProgram];

  const programCourses = useMemo(
    () => state.courses.filter((c) => c.program === activeProgram),
    [state.courses, activeProgram]
  );

  const programStudents = useMemo(
    () => state.students.filter((s) => s.program === activeProgram),
    [state.students, activeProgram]
  );

  // Pemisah daftar mahasiswa berdasarkan periode target (Ganjil vs Genap)
  const [studentParityFilter, setStudentParityFilter] = useState<SemesterParity>('ALL');

  const parityStudentCounts = useMemo(() => {
    let ganjil = 0;
    let genap = 0;
    for (const s of programStudents) {
      if (getSemesterParity(s.targetSemester) === 'GANJIL') ganjil++;
      else genap++;
    }
    return { ganjil, genap, all: programStudents.length };
  }, [programStudents]);

  const visibleStudents = useMemo(() => {
    if (studentParityFilter === 'ALL') return programStudents;
    return programStudents.filter(
      (s) => getSemesterParity(s.targetSemester) === studentParityFilter
    );
  }, [programStudents, studentParityFilter]);

  const activeStudent: StudentRecord | undefined = useMemo(() => {
    const pool = visibleStudents.length > 0 ? visibleStudents : programStudents;
    if (selectedStudentId) {
      const found = pool.find((s) => s.id === selectedStudentId);
      if (found) return found;
    }
    return pool[0];
  }, [visibleStudents, programStudents, selectedStudentId]);

  useEffect(() => {
    if (activeStudent && activeStudent.id !== selectedStudentId) {
      onSelectStudent(activeStudent.id);
    }
  }, [activeStudent, selectedStudentId, onSelectStudent]);

  const targetSemester = activeStudent?.targetSemester ?? 1;
  const targetParity: ActiveSemesterParity = getSemesterParity(targetSemester);
  const oppositeParity: ActiveSemesterParity = getOppositeParity(targetParity);
  const targetTerm = state.academicTerms[targetParity];

  // New student mini modal (currentSemester = semester saat ini, target = currentSemester + 1)
  const [newStuOpen, setNewStuOpen] = useState(false);
  const [newStuForm, setNewStuForm] = useState<{
    name: string;
    nrp: string;
    ips: number;
    currentSemester: CompletedSemester;
  }>({
    name: '',
    nrp: `${programMeta.nrpPrefix}261099`,
    ips: 3.1,
    currentSemester: 2,
  });

  const openNewStudentModal = () => {
    setNewStuForm((prev) => ({
      ...prev,
      nrp: `${programMeta.nrpPrefix}261099`,
      currentSemester: studentParityFilter === 'GENAP' ? 1 : 2,
    }));
    setNewStuOpen(true);
  };

  useEffect(() => {
    setNewStuForm((prev) => ({ ...prev, nrp: `${PROGRAM_META[activeProgram].nrpPrefix}261099` }));
    setCatSem('ALL');
    setCatRmk('ALL');
    setBfsTargetCode('');
  }, [activeProgram]);

  // Retake selector toggle
  const [retakePickerOpen, setRetakePickerOpen] = useState(false);
  const [retakeSearch, setRetakeSearch] = useState('');

  // Catalog filters (otomatis terkunci ke periode target Ganjil/Genap mahasiswa)
  const [catSearch, setCatSearch] = useState('');
  const [showOtherParityCatalog, setShowOtherParityCatalog] = useState(false);
  const [catSem, setCatSem] = useState<string>('ALL');
  const [catRmk, setCatRmk] = useState<string>('ALL');

  // Independent set candidate mode
  const [candidateMode, setCandidateMode] = useState(false);
  const [candidateCodes, setCandidateCodes] = useState<string[]>([]);

  // Inspector state
  const [inspectorTab, setInspectorTab] = useState<InspectorTab>('bfs');
  const [bfsScope, setBfsScope] = useState<'assigned' | 'semester'>('semester');
  const [bfsColorView, setBfsColorView] = useState<'component' | 'bipartite'>('bipartite');
  const [bfsTargetCode, setBfsTargetCode] = useState<string>('');
  const [bfsSwapResult, setBfsSwapResult] = useState<BfsSwapResult | null>(null);

  // Dijkstra state
  const [prefs, setPrefs] = useState<OptimizationPreferences>(DEFAULT_PREFERENCES);
  const [dijkstraResult, setDijkstraResult] = useState<DijkstraOptimizationResult | null>(null);
  const [showDistTable, setShowDistTable] = useState(false);

  // Independent Set state
  const [isResult, setIsResult] = useState<IndependentSetResult | null>(null);

  // Checkout confirmation when D retakes missing
  const [checkoutWarnOpen, setCheckoutWarnOpen] = useState(false);

  // Reset algorithm results when switching student or target parity
  useEffect(() => {
    setBfsSwapResult(null);
    setDijkstraResult(null);
    setIsResult(null);
    setCandidateCodes([]);
    setCatSem('ALL');
    setBfsTargetCode('');
  }, [activeStudent?.id, targetParity]);

  const uniqueCatalog = useMemo(() => getUniqueCourseCatalog(programCourses), [programCourses]);
  const parityUniqueCatalog = useMemo(
    () => uniqueCatalog.filter((c) => getSemesterParity(c.semester) === targetParity),
    [uniqueCatalog, targetParity]
  );

  const assignedSections = useMemo(
    () => (activeStudent ? getStudentAssignedSections(activeStudent, programCourses) : []),
    [activeStudent, programCourses]
  );

  const sortedAssigned = useMemo(() => {
    return [...assignedSections].sort((a, b) => {
      const sa = slotMap.get(a.slotId);
      const sb = slotMap.get(b.slotId);
      const da = sa ? getDayIndex(sa.day) : 99;
      const db = sb ? getDayIndex(sb.day) : 99;
      return da - db || (sa?.startMinutes ?? 0) - (sb?.startMinutes ?? 0);
    });
  }, [assignedSections, slotMap]);

  const totalSks = useMemo(
    () => assignedSections.reduce((sum, s) => sum + s.sks, 0),
    [assignedSections]
  );
  const maxSks = activeStudent ? getMaxSksByIps(activeStudent.ips) : 20;
  const sksRatio = Math.min(100, Math.round((totalSks / maxSks) * 100));
  const overQuota = totalSks > maxSks;

  const missingRetakes = useMemo(
    () => (activeStudent ? getMissingRetakeCourses(activeStudent, programCourses, true) : []),
    [activeStudent, programCourses]
  );

  const deferredRetakes = useMemo(
    () => (activeStudent ? getDeferredRetakeCourses(activeStudent, programCourses) : []),
    [activeStudent, programCourses]
  );

  const activeParityRetakeCodes = useMemo(() => {
    if (!activeStudent) return [];
    const byCode = new Map(uniqueCatalog.map((c) => [c.courseCode, c]));
    return activeStudent.retakeCourseCodes.filter((code) => {
      const info = byCode.get(code);
      return info ? getSemesterParity(info.semester) === targetParity : false;
    });
  }, [activeStudent, uniqueCatalog, targetParity]);

  const eligibleRetakeCatalog = useMemo(() => {
    if (!activeStudent) return [];
    const q = retakeSearch.trim().toLowerCase();
    return uniqueCatalog.filter((c) => {
      if (c.semester >= activeStudent.targetSemester) return false;
      if (!q) return true;
      return c.courseCode.toLowerCase().includes(q) || c.name.toLowerCase().includes(q);
    });
  }, [uniqueCatalog, activeStudent, retakeSearch]);

  const filteredCatalog = useMemo(() => {
    if (!activeStudent) return [];
    const q = catSearch.trim().toLowerCase();
    const retakeSet = new Set(activeStudent.retakeCourseCodes);

    return programCourses
      .filter((c) => {
        const sameParity = getSemesterParity(c.semester) === targetParity;
        if (!showOtherParityCatalog && !sameParity) return false;
        if (catSem !== 'ALL' && c.semester !== Number(catSem)) return false;
        if (catRmk !== 'ALL') {
          if (activeProgram === 'STATISTIKA' && c.rmk !== catRmk) return false;
          if (activeProgram === 'SAINS_DATA' && c.lab !== catRmk) return false;
        }
        if (!q) return true;
        return (
          c.courseCode.toLowerCase().includes(q) ||
          c.name.toLowerCase().includes(q) ||
          c.room.toLowerCase().includes(q) ||
          sectionMatchesLecturerQuery(c, q) ||
          (c.lab?.toLowerCase().includes(q) ?? false) ||
          (c.rmk?.toLowerCase().includes(q) ?? false)
        );
      })
      .sort((a, b) => {
        const ap = getSemesterParity(a.semester) === targetParity ? 0 : 1;
        const bp = getSemesterParity(b.semester) === targetParity ? 0 : 1;
        if (ap !== bp) return ap - bp;
        const ar = retakeSet.has(a.courseCode) ? 0 : 1;
        const br = retakeSet.has(b.courseCode) ? 0 : 1;
        if (ar !== br) return ar - br;
        const ac = a.semester === activeStudent.targetSemester ? 0 : 1;
        const bc = b.semester === activeStudent.targetSemester ? 0 : 1;
        if (ac !== bc) return ac - bc;
        return (
          a.semester - b.semester ||
          a.courseCode.localeCompare(b.courseCode) ||
          a.classLabel.localeCompare(b.classLabel)
        );
      });
  }, [
    programCourses,
    activeProgram,
    activeStudent,
    targetParity,
    showOtherParityCatalog,
    catSearch,
    catSem,
    catRmk,
  ]);

  // Student conflict graph for assigned schedule (to detect live conflicts)
  const assignedConflictGraph = useMemo(
    () => buildStudentConflictGraph(assignedSections, state.timeSlots),
    [assignedSections, state.timeSlots]
  );

  const targetSemesterSections = useMemo(
    () => (activeStudent ? programCourses.filter((c) => c.semester === activeStudent.targetSemester) : []),
    [programCourses, activeStudent]
  );

  // BFS Inspector Graph
  const bfsSections = useMemo(() => {
    if (!activeStudent) return [];
    if (bfsScope === 'assigned') return assignedSections;
    return targetSemesterSections;
  }, [bfsScope, assignedSections, targetSemesterSections, activeStudent]);

  const bfsGraph = useMemo(
    () => buildStudentConflictGraph(bfsSections, state.timeSlots),
    [bfsSections, state.timeSlots]
  );
  const bfsComponents = useMemo(() => findConflictComponentsBFS(bfsGraph), [bfsGraph]);
  const bipartiteResult = useMemo(() => checkBipartiteBFS(bfsGraph), [bfsGraph]);

  const bfsComponentColorMap = useMemo(() => {
    const map: Record<string, number> = {};
    bfsComponents.forEach((comp, idx) => {
      for (const id of comp.nodeIds) map[id] = idx;
    });
    return map;
  }, [bfsComponents]);

  const oddCycleSet = useMemo(() => new Set(bipartiteResult.oddCycle), [bipartiteResult.oddCycle]);

  const handleCreateStudent = (e: React.FormEvent) => {
    e.preventDefault();
    const created = addStudent({ ...newStuForm, program: activeProgram });
    const createdParity = getSemesterParity(created.targetSemester);
    if (studentParityFilter !== 'ALL' && studentParityFilter !== createdParity) {
      setStudentParityFilter(createdParity);
    }
    onSelectStudent(created.id);
    setNewStuOpen(false);
    setNewStuForm({
      name: '',
      nrp: `${programMeta.nrpPrefix}261099`,
      ips: 3.1,
      currentSemester: 2,
    });
    notify(
      `Profil "${created.name}" dibuat (${formatCurrentSemesterShort(created.currentSemester)} → Sem ${created.targetSemester} ${getSemesterParityLabel(createdParity)}).`,
      'success'
    );
  };

  const patchStudent = (patch: Partial<StudentRecord>) => {
    if (!activeStudent) return;
    const nextCurrent = patch.currentSemester ?? activeStudent.currentSemester;
    const nextTarget = getTargetSemester(nextCurrent);
    const nextParity = getSemesterParity(nextTarget);
    const semesterChanged =
      patch.currentSemester !== undefined && patch.currentSemester !== activeStudent.currentSemester;

    const cleanedRetakes = semesterChanged
      ? activeStudent.retakeCourseCodes.filter((code) => {
          const sample = uniqueCatalog.find((c) => c.courseCode === code);
          return !sample || sample.semester < nextTarget;
        })
      : (patch.retakeCourseCodes ?? activeStudent.retakeCourseCodes);

    let nextAssigned = patch.assignedSectionIds ?? activeStudent.assignedSectionIds;
    if (semesterChanged) {
      const courseById = new Map(programCourses.map((c) => [c.id, c]));
      const kept = nextAssigned.filter((id) => {
        const sec = courseById.get(id);
        if (!sec) return false;
        if (getSemesterParity(sec.semester) !== nextParity) return false;
        if (!isUpperSemesterAllowed(nextTarget) && sec.semester > nextTarget) return false;
        return true;
      });
      const droppedCount = nextAssigned.length - kept.length;
      nextAssigned = kept;
      if (studentParityFilter !== 'ALL' && studentParityFilter !== nextParity) {
        setStudentParityFilter(nextParity);
      }
      if (droppedCount > 0) {
        notify(
          `Target berpindah ke Sem ${nextTarget} (${getSemesterParityLabel(nextParity)}). ${droppedCount} MK yang tidak sesuai periode/level dilepas otomatis.`,
          'info'
        );
      }
    }

    updateStudent({
      ...activeStudent,
      ...patch,
      currentSemester: nextCurrent,
      targetSemester: nextTarget,
      year: getYearFromSemester(nextTarget),
      retakeCourseCodes: cleanedRetakes,
      assignedSectionIds: nextAssigned,
    });
  };

  const toggleRetakeCode = (code: string) => {
    if (!activeStudent) return;
    const exists = activeStudent.retakeCourseCodes.includes(code);
    const next = exists
      ? activeStudent.retakeCourseCodes.filter((c) => c !== code)
      : [...activeStudent.retakeCourseCodes, code];
    patchStudent({ retakeCourseCodes: next });
  };

  const handleAssignSection = (section: CourseSection) => {
    if (!activeStudent) return;
    const check = canAssignCourse(activeStudent, section, programCourses, state.timeSlots);
    if (!check.allowed) {
      notify(check.message ?? 'Tidak dapat menambahkan mata kuliah ini.', 'warning');
      return;
    }
    patchStudent({
      assignedSectionIds: [...activeStudent.assignedSectionIds, section.id],
    });
    notify(`${section.courseCode} (${section.classLabel}) ditambahkan.`, 'success');
  };

  const handleSwitchParallelSection = (section: CourseSection) => {
    if (!activeStudent) return;
    const withoutSame = assignedSections.filter((s) => s.courseCode !== section.courseCode);
    const tempStudent: StudentRecord = {
      ...activeStudent,
      assignedSectionIds: withoutSame.map((s) => s.id),
    };
    const check = canAssignCourse(tempStudent, section, programCourses, state.timeSlots);
    if (!check.allowed) {
      notify(check.message ?? 'Gagal pindah kelas.', 'warning');
      return;
    }
    patchStudent({ assignedSectionIds: [...tempStudent.assignedSectionIds, section.id] });
    notify(`Dipindah ke ${section.courseCode} (${section.classLabel}).`, 'success');
  };

  const handleRemoveSection = (sectionId: string) => {
    if (!activeStudent) return;
    patchStudent({
      assignedSectionIds: activeStudent.assignedSectionIds.filter((id) => id !== sectionId),
    });
  };

  const handleRunBfsSwap = (courseCode: string) => {
    if (!activeStudent || !courseCode) return;
    const targetSample = programCourses.find((c) => c.courseCode === courseCode);
    if (targetSample && getSemesterParity(targetSample.semester) !== targetParity) {
      notify(
        `${courseCode} adalah MK ${getSemesterParityLabel(getSemesterParity(targetSample.semester))} dan tidak ditawarkan pada target Sem ${activeStudent.targetSemester} (${getSemesterParityLabel(targetParity)}).`,
        'warning'
      );
      return;
    }
    if (
      targetSample &&
      !isUpperSemesterAllowed(activeStudent.targetSemester) &&
      targetSample.semester > activeStudent.targetSemester
    ) {
      notify('Target Semester 1 & 2 tidak boleh mengambil mata kuliah semester atas.', 'warning');
      return;
    }
    setBfsTargetCode(courseCode);
    setInspectorTab('bfs');
    const res = findAlternativeSectionBFS(assignedSections, courseCode, programCourses, state.timeSlots);
    setBfsSwapResult(res);
    notify(res.message, res.found ? 'success' : 'warning');
  };

  const handleApplyBfsSwap = () => {
    if (!activeStudent || !bfsSwapResult || !bfsSwapResult.found) return;
    const nextSks = bfsSwapResult.resultingSections.reduce((sum, s) => sum + s.sks, 0);
    if (nextSks > maxSks) {
      notify(
        `Swap menghasilkan ${nextSks} SKS, melebihi kuota IPS (${maxSks} SKS). Lepas 1 matkul dulu.`,
        'warning'
      );
      return;
    }
    patchStudent({ assignedSectionIds: bfsSwapResult.resultingSections.map((s) => s.id) });
    notify('Rekomendasi swap BFS berhasil diterapkan!', 'success');
    setBfsSwapResult(null);
  };

  const handleAutoInsertRetakes = () => {
    if (!activeStudent || missingRetakes.length === 0) return;
    let working = [...assignedSections];
    const added: string[] = [];
    const failed: string[] = [];

    for (const retake of missingRetakes) {
      const currentSks = working.reduce((sum, s) => sum + s.sks, 0);
      if (currentSks + retake.sks > maxSks) {
        failed.push(`${retake.courseCode} (kuota SKS kurang)`);
        continue;
      }
      const res = findAlternativeSectionBFS(working, retake.courseCode, programCourses, state.timeSlots);
      if (res.found) {
        working = res.resultingSections;
        added.push(retake.courseCode);
      } else {
        failed.push(`${retake.courseCode} (bentrok slot)`);
      }
    }

    if (added.length > 0) {
      patchStudent({ assignedSectionIds: working.map((s) => s.id) });
    }
    if (failed.length === 0) {
      notify(`Seluruh ${added.length} matkul wajib ulang (D) berhasil dimasukkan!`, 'success');
    } else if (added.length > 0) {
      notify(`Berhasil: ${added.join(', ')}. Gagal: ${failed.join(', ')}.`, 'warning');
    } else {
      notify(`Belum bisa masuk otomatis: ${failed.join(', ')}. Coba kurangi matkul lain.`, 'error');
    }
  };

  const handleRunDijkstra = () => {
    if (!activeStudent) return;
    const res = optimizeScheduleDijkstra(assignedSections, programCourses, state.timeSlots, prefs);
    setDijkstraResult(res);
    notify(res.message, res.found ? 'success' : 'warning');
  };

  const handleRunIndependentSet = () => {
    if (!activeStudent) return;
    const allowedCodes = new Set([...candidateCodes, ...activeParityRetakeCodes]);
    if (allowedCodes.size === 0) {
      notify('Pilih minimal 1 mata kuliah kandidat terlebih dahulu.', 'warning');
      return;
    }
    const candidates = programCourses.filter((c) => {
      if (!allowedCodes.has(c.courseCode)) return false;
      if (getSemesterParity(c.semester) !== targetParity) return false;
      if (
        !isUpperSemesterAllowed(activeStudent.targetSemester) &&
        c.semester > activeStudent.targetSemester
      ) {
        return false;
      }
      return true;
    });
    const res = solveMaxSksConflictFree(
      candidates,
      state.timeSlots,
      maxSks,
      activeParityRetakeCodes
    );
    setIsResult(res);
    notify(res.message, res.unplacedMandatoryCodes.length === 0 ? 'success' : 'warning');
  };

  const toggleCandidateCode = (code: string) => {
    setCandidateCodes((prev) =>
      prev.includes(code) ? prev.filter((c) => c !== code) : [...prev, code]
    );
  };

  const handleProceedCheckout = () => {
    if (!activeStudent) return;
    if (missingRetakes.length > 0) {
      setCheckoutWarnOpen(true);
    } else {
      onOpenCheckout(activeStudent.id);
    }
  };

  const newStudentModal = newStuOpen ? (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-ink/60 backdrop-blur-[2px]">
      <div className="brutal-card animate-modal-pop w-full max-w-md overflow-hidden">
        <div className="bg-sunset-pop text-ink border-b-2 border-ink px-5 py-3.5 flex items-center justify-between">
          <h3 className="font-sans font-extrabold text-base">
            Tambah Mahasiswa ({programMeta.shortName})
          </h3>
          <button
            type="button"
            onClick={() => setNewStuOpen(false)}
            className="brutal-btn bg-white text-ink p-1"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
        <form onSubmit={handleCreateStudent} className="p-5 space-y-3 bg-surface text-fg">
          <div>
            <label className="block text-xs font-bold mb-1">Nama Lengkap *</label>
            <input
              className="brutal-input"
              placeholder="Mis. Dimas Pratama"
              value={newStuForm.name}
              onChange={(e) => setNewStuForm({ ...newStuForm, name: e.target.value })}
              required
            />
          </div>
          <div>
            <label className="block text-xs font-bold mb-1">NRP *</label>
            <input
              className="brutal-input font-mono"
              placeholder={`${programMeta.nrpPrefix}241099`}
              value={newStuForm.nrp}
              onChange={(e) => setNewStuForm({ ...newStuForm, nrp: e.target.value })}
              required
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-bold mb-1">IPS (0.00–4.00)</label>
              <input
                type="number"
                step="0.01"
                min={0}
                max={4}
                className="brutal-input font-mono"
                value={newStuForm.ips}
                onChange={(e) => setNewStuForm({ ...newStuForm, ips: Number(e.target.value) })}
              />
            </div>
            <div>
              <label className="block text-xs font-bold mb-1">Semester Saat Ini</label>
              <select
                className="brutal-input text-xs"
                value={newStuForm.currentSemester}
                onChange={(e) =>
                  setNewStuForm({
                    ...newStuForm,
                    currentSemester: Number(e.target.value) as CompletedSemester,
                  })
                }
              >
                <option value={0}>Maba (0) → Masuk Sem 1</option>
                {[1, 2, 3, 4, 5, 6, 7].map((s) => (
                  <option key={s} value={s}>
                    Sem {s} → Masuk Sem {s + 1}
                  </option>
                ))}
                <option value={8}>Sem 8 → Perpanjangan Sem 8</option>
              </select>
            </div>
          </div>
          {(() => {
            const previewTarget = getTargetSemester(newStuForm.currentSemester);
            const previewParity = getSemesterParity(previewTarget);
            return (
              <div className="text-[11px] font-mono bg-surface-subtle text-fg border border-ink rounded-lg p-2.5 space-y-1">
                <div>
                  Target assign:{' '}
                  <strong>
                    Semester {previewTarget} ({getSemesterParityLabel(previewParity)} •{' '}
                    {SEMESTER_TOTAL_WEEKS} mgg)
                  </strong>
                </div>
                <div>
                  Kuota otomatis: <strong>{getMaxSksByIps(newStuForm.ips)} SKS</strong> • Ambil
                  atas: <strong>{previewTarget >= 3 ? 'Diizinkan' : 'Terkunci'}</strong>
                </div>
              </div>
            );
          })()}
          <div className="flex justify-end gap-2 pt-1">
            <button
              type="button"
              onClick={() => setNewStuOpen(false)}
              className="brutal-btn bg-white text-ink px-4 py-2 text-xs"
            >
              Batal
            </button>
            <button
              type="submit"
              className="brutal-btn bg-cool-indigo text-white px-4 py-2 text-xs"
            >
              Simpan Profil
            </button>
          </div>
        </form>
      </div>
    </div>
  ) : null;

  if (!activeStudent) {
    return (
      <>
        <div className="brutal-card p-8 text-center space-y-3">
          <p className="font-serif text-fg-muted">
            Belum ada data mahasiswa tersimpan untuk {programMeta.name}.
          </p>
          <button
            type="button"
            onClick={openNewStudentModal}
            className="brutal-btn bg-cool-indigo text-white px-4 py-2 text-sm"
          >
            <UserPlus className="w-4 h-4" />
            Buat Mahasiswa Pertama
          </button>
        </div>
        {newStudentModal}
      </>
    );
  }

  return (
    <div className="space-y-4">
      {/* Student Selector Strip + Pemisah Periode Ganjil / Genap */}
      <div className="brutal-card p-3.5 space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b-2 border-dashed border-neutral-200 dark:border-white/15">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-[11px] font-extrabold uppercase tracking-wider text-fg-muted mr-1">
              Periode Assign:
            </span>
            {(
              [
                { id: 'ALL', label: `Semua (${parityStudentCounts.all})` },
                { id: 'GANJIL', label: `Masuk Ganjil • S1,3,5,7 (${parityStudentCounts.ganjil})` },
                { id: 'GENAP', label: `Masuk Genap • S2,4,6,8 (${parityStudentCounts.genap})` },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setStudentParityFilter(tab.id)}
                className={`px-2.5 py-1 rounded-lg border-2 border-ink text-[11px] font-extrabold cursor-pointer transition-all ${
                  studentParityFilter === tab.id
                    ? tab.id === 'GENAP'
                      ? 'bg-sage-mist text-accent-fg shadow-[1px_1px_0px_#111]'
                      : tab.id === 'GANJIL'
                        ? 'bg-blue-haze text-accent-fg shadow-[1px_1px_0px_#111]'
                        : 'bg-ink text-white shadow-[1px_1px_0px_#111]'
                    : 'bg-surface-subtle text-fg hover:bg-soft-cloud'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={openNewStudentModal}
              className="brutal-btn bg-sunset-pop text-ink px-3 py-1.5 text-xs"
            >
              <UserPlus className="w-3.5 h-3.5" />
              + Mahasiswa Baru
            </button>
            {programStudents.length > 1 && (
              <button
                type="button"
                onClick={() => {
                  deleteStudent(activeStudent.id);
                  notify(`Profil "${activeStudent.name}" dihapus.`, 'info');
                }}
                className="brutal-btn bg-white text-poppy-flame p-1.5"
                title="Hapus mahasiswa ini"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <span className="text-xs font-extrabold uppercase tracking-wider text-fg-muted mr-1">
            Mahasiswa:
          </span>
          {(visibleStudents.length > 0 ? visibleStudents : programStudents).map((stu) => {
            const active = stu.id === activeStudent.id;
            const stuParity = getSemesterParity(stu.targetSemester);
            const stuMissing = getMissingRetakeCourses(stu, programCourses, true).length;
            const fromTag = stu.currentSemester === 0 ? 'M' : `S${stu.currentSemester}`;
            return (
              <button
                key={stu.id}
                type="button"
                onClick={() => onSelectStudent(stu.id)}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border-2 border-ink text-xs font-bold cursor-pointer transition-all ${
                  active
                    ? 'bg-ink text-white shadow-brutal-sm'
                    : 'bg-surface-subtle text-fg hover:bg-soft-cloud'
                }`}
              >
                <span>{stu.name}</span>
                <span className={`font-mono text-[10px] ${active ? 'text-sunset-pop' : 'text-fg-muted'}`}>
                  {fromTag}→S{stu.targetSemester}
                </span>
                <span
                  className={`font-mono text-[8.5px] font-extrabold px-1 py-[1px] rounded border border-ink ${
                    stuParity === 'GANJIL'
                      ? 'bg-blue-haze text-accent-fg'
                      : 'bg-sage-mist text-accent-fg'
                  }`}
                >
                  {stuParity === 'GANJIL' ? 'GJ' : 'GP'}
                </span>
                {stuMissing > 0 && (
                  <span
                    className="w-2 h-2 rounded-full bg-poppy-flame border border-white"
                    title="Ada matkul nilai D periode ini belum diambil"
                  />
                )}
              </button>
            );
          })}
          {visibleStudents.length === 0 && (
            <span className="text-[11px] font-serif italic text-fg-muted">
              Belum ada mahasiswa untuk periode {getSemesterParityLabel(studentParityFilter as ActiveSemesterParity)} (menampilkan semua).
            </span>
          )}
        </div>
      </div>

      {/* Main 2-column Workspace */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-4 items-start">
        {/* LEFT COLUMN: Profile + Retake + Assigned */}
        <div className="xl:col-span-5 space-y-4">
          {/* Profile Card */}
          <div className="brutal-card p-4 space-y-3">
            <div className="flex items-center justify-between border-b-2 border-ink pb-2">
              <h2 className="font-sans font-extrabold text-base">Profil & Kuota IPS</h2>
              <span
                className={`brutal-badge text-[10px] ${YEAR_META[activeStudent.year].bgClass} text-accent-fg`}
              >
                {YEAR_META[activeStudent.year].label}
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <div className="sm:col-span-2">
                <label className="block text-[11px] font-bold mb-0.5">Nama Mahasiswa</label>
                <input
                  className="brutal-input py-1.5 text-sm"
                  value={activeStudent.name}
                  onChange={(e) => patchStudent({ name: e.target.value })}
                />
              </div>
              <div>
                <label className="block text-[11px] font-bold mb-0.5">NRP</label>
                <input
                  className="brutal-input py-1.5 text-sm font-mono"
                  value={activeStudent.nrp}
                  onChange={(e) => patchStudent({ nrp: e.target.value })}
                />
              </div>
              <div>
                <div className="flex items-center justify-between mb-0.5">
                  <label className="text-[11px] font-bold">Semester Saat Ini</label>
                  {activeStudent.currentSemester < 7 && (
                    <button
                      type="button"
                      onClick={() =>
                        patchStudent({
                          currentSemester: (activeStudent.currentSemester + 1) as CompletedSemester,
                        })
                      }
                      className="font-mono text-[9.5px] font-extrabold text-cool-indigo dark:text-sunset-pop underline cursor-pointer"
                      title="Majukan semester saat ini ke semester berikutnya"
                    >
                      Naik Sem →
                    </button>
                  )}
                </div>
                <select
                  className="brutal-input py-1.5 text-xs font-semibold"
                  value={activeStudent.currentSemester}
                  onChange={(e) =>
                    patchStudent({
                      currentSemester: Number(e.target.value) as CompletedSemester,
                    })
                  }
                >
                  <option value={0}>Mahasiswa Baru (0)</option>
                  {[1, 2, 3, 4, 5, 6, 7, 8].map((s) => (
                    <option key={s} value={s}>
                      Semester {s} ({s % 2 === 1 ? 'Ganjil' : 'Genap'})
                    </option>
                  ))}
                </select>
              </div>
              <div
                className={`sm:col-span-2 border-2 border-ink rounded-xl px-3 py-2 flex flex-wrap items-center justify-between gap-2 text-xs ${
                  targetParity === 'GANJIL'
                    ? 'bg-blue-haze/80 text-accent-fg'
                    : 'bg-sage-mist/85 text-accent-fg'
                }`}
              >
                <div className="flex flex-wrap items-center gap-1.5 font-bold">
                  <span className="font-mono text-[11px] bg-white text-ink border border-ink px-1.5 py-0.5 rounded">
                    {formatCurrentSemesterShort(activeStudent.currentSemester)}
                  </span>
                  <ArrowRight className="w-3.5 h-3.5 shrink-0" />
                  <span>
                    {activeStudent.currentSemester === 8
                      ? 'Perpanjangan Sem 8'
                      : `Masuk Semester ${activeStudent.targetSemester}`}
                  </span>
                  <span className="font-mono text-[10px] font-extrabold bg-ink text-white px-2 py-0.5 rounded-full">
                    {targetParity} • {SEMESTER_TOTAL_WEEKS} MGG
                  </span>
                </div>
                <span className="font-mono text-[10px] font-semibold opacity-90">
                  {targetTerm.label} ({formatTermDateRangeId(targetTerm)})
                </span>
              </div>
              <div className="sm:col-span-2">
                <div className="flex items-center justify-between mb-0.5">
                  <label className="text-[11px] font-bold">IPS Terakhir (0.00 – 4.00)</label>
                  <div className="flex items-center gap-1">
                    {[2.85, 3.25, 3.78].map((preset) => (
                      <button
                        key={preset}
                        type="button"
                        onClick={() => patchStudent({ ips: preset })}
                        className="font-mono text-[10px] font-bold px-1.5 py-0.5 border border-ink rounded bg-surface-subtle text-fg hover:bg-blue-haze hover:text-accent-fg cursor-pointer"
                      >
                        {preset.toFixed(2)}
                      </button>
                    ))}
                  </div>
                </div>
                <input
                  type="number"
                  step="0.01"
                  min={0}
                  max={4}
                  className="brutal-input py-1.5 text-sm font-mono"
                  value={activeStudent.ips}
                  onChange={(e) => patchStudent({ ips: Number(e.target.value) })}
                />
              </div>
            </div>

            {/* SKS Quota Meter */}
            <div className="bg-surface-subtle border-2 border-ink rounded-xl p-3 space-y-1.5">
              <div className="flex items-center justify-between text-xs font-bold">
                <span>{getIpsTierLabel(activeStudent.ips)}</span>
                <span className={`font-mono text-sm ${overQuota ? 'text-poppy-flame dark:text-rose-400' : 'text-fg'}`}>
                  {totalSks} / {maxSks} SKS
                </span>
              </div>
              <div className="w-full h-3.5 bg-white dark:bg-[#2d1c12] border-2 border-ink rounded-full overflow-hidden">
                <div
                  className={`h-full transition-all duration-200 ${
                    overQuota ? 'bg-poppy-flame' : sksRatio >= 90 ? 'bg-sunset-pop' : 'bg-cool-indigo'
                  }`}
                  style={{ width: `${sksRatio}%` }}
                />
              </div>
              <div className="flex items-center justify-between pt-1">
                {isUpperSemesterAllowed(activeStudent.targetSemester) ? (
                  <span className="inline-flex items-center gap-1 text-[11px] font-bold text-emerald-800 dark:text-white bg-sage-mist border border-ink px-2 py-0.5 rounded-full">
                    <Unlock className="w-3 h-3" />
                    Ambil Atas Diizinkan (Target Sem 3+)
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1 text-[11px] font-bold text-white bg-poppy-flame border border-ink px-2 py-0.5 rounded-full">
                    <Lock className="w-3 h-3" />
                    Ambil Atas Terkunci (Target Sem 1–2)
                  </span>
                )}
                {overQuota && (
                  <span className="font-mono text-[10px] font-extrabold text-poppy-flame dark:text-rose-400">
                    Kelebihan {totalSks - maxSks} SKS!
                  </span>
                )}
              </div>
            </div>
          </div>

          {/* Retake (Nilai D) Panel */}
          <div className="brutal-card p-4 space-y-3">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="font-sans font-extrabold text-sm">Wajib Mengulang (Nilai D)</h3>
                <p className="text-[11px] text-fg-muted">
                  Prioritas utama di BFS, Dijkstra & Independent Set.
                </p>
              </div>
              {activeStudent.targetSemester > 1 && (
                <button
                  type="button"
                  onClick={() => setRetakePickerOpen((o) => !o)}
                  className="brutal-btn bg-white text-ink px-2.5 py-1 text-xs"
                >
                  {retakePickerOpen ? 'Tutup' : '+ Tandai MK'}
                </button>
              )}
            </div>

            {activeStudent.targetSemester === 1 ? (
              <p className="text-xs font-serif italic text-fg-muted bg-surface-subtle border border-dashed border-ink rounded-xl p-2.5">
                Mahasiswa baru (masuk Semester 1) belum memiliki mata kuliah sebelumnya untuk diulang.
              </p>
            ) : (
              <>
                {activeStudent.retakeCourseCodes.length > 0 && (
                  <div className="flex flex-wrap gap-1.5">
                    {activeStudent.retakeCourseCodes.map((code) => {
                      const info = uniqueCatalog.find((c) => c.courseCode === code);
                      const isTaken = assignedSections.some((s) => s.courseCode === code);
                      const isOfferedNow = info
                        ? getSemesterParity(info.semester) === targetParity
                        : false;
                      return (
                        <span
                          key={code}
                          className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full border-2 border-ink text-[11px] font-bold ${
                            isTaken
                              ? 'bg-sage-mist text-accent-fg'
                              : isOfferedNow
                                ? 'bg-poppy-flame text-white'
                                : 'bg-spring-field text-accent-fg'
                          }`}
                          title={
                            isTaken
                              ? 'Sudah masuk jadwal'
                              : isOfferedNow
                                ? `Ditawarkan di periode ${getSemesterParityLabel(targetParity)}`
                                : `Ditunda ke periode ${getSemesterParityLabel(oppositeParity)}`
                          }
                        >
                          {isTaken ? '✓' : isOfferedNow ? '!' : '⏳'} {code}{' '}
                          {info ? `• ${info.name}` : ''}
                          {!isTaken && !isOfferedNow && (
                            <span className="font-mono text-[9px] bg-white text-ink border border-ink px-1 rounded">
                              {getSemesterParityLabel(oppositeParity)}
                            </span>
                          )}
                          <button
                            type="button"
                            onClick={() => toggleRetakeCode(code)}
                            aria-label={`Hapus ${code} dari daftar ulang`}
                            className="ml-0.5 hover:opacity-75 cursor-pointer"
                          >
                            <X className="w-3 h-3" />
                          </button>
                        </span>
                      );
                    })}
                  </div>
                )}

                {deferredRetakes.length > 0 && (
                  <div className="bg-spring-field/75 text-accent-fg border border-ink rounded-xl px-2.5 py-2 text-[11px] font-semibold flex items-start gap-1.5">
                    <Info className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                    <span>
                      {deferredRetakes.length} MK nilai D ({deferredRetakes.map((m) => m.courseCode).join(', ')})
                      berasal dari periode{' '}
                      <strong>{getSemesterParityLabel(oppositeParity)}</strong>, sehingga ditunda
                      hingga periode tersebut.
                    </span>
                  </div>
                )}

                {missingRetakes.length > 0 && (
                  <div className="bg-poppy-flame text-white border-2 border-ink rounded-xl p-3 shadow-brutal-sm space-y-2">
                    <div className="flex items-start gap-2 text-xs font-bold">
                      <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                      <span>
                        {missingRetakes.length} matkul nilai D belum masuk jadwal:{' '}
                        {missingRetakes.map((m) => `${m.courseCode} (${m.name})`).join(', ')}.
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={handleAutoInsertRetakes}
                      className="brutal-btn bg-white text-ink px-3 py-1.5 text-xs w-full"
                    >
                      <Wand2 className="w-3.5 h-3.5" />
                      Auto-Masukkan Matkul Ulang (D)
                    </button>
                  </div>
                )}

                {retakePickerOpen && (
                  <div className="bg-surface-subtle border-2 border-ink rounded-xl p-2.5 space-y-2">
                    <input
                      className="brutal-input py-1 text-xs"
                      placeholder={`Cari MK Sem 1–${activeStudent.targetSemester - 1}...`}
                      value={retakeSearch}
                      onChange={(e) => setRetakeSearch(e.target.value)}
                    />
                    <div className="max-h-40 overflow-y-auto space-y-1 pr-1">
                      {eligibleRetakeCatalog.map((mk) => {
                        const checked = activeStudent.retakeCourseCodes.includes(mk.courseCode);
                        const mkParity = getSemesterParity(mk.semester);
                        const matches = mkParity === targetParity;
                        return (
                          <label
                            key={mk.courseCode}
                            className="flex items-center gap-2 text-xs px-2 py-1 rounded-lg hover:bg-soft-cloud cursor-pointer"
                          >
                            <input
                              type="checkbox"
                              checked={checked}
                              onChange={() => toggleRetakeCode(mk.courseCode)}
                              className="accent-poppy-flame w-3.5 h-3.5"
                            />
                            <span className="font-mono font-bold text-[11px]">{mk.courseCode}</span>
                            <span className="truncate flex-1">{mk.name}</span>
                            <span
                              className={`font-mono text-[9px] font-bold px-1 rounded border border-ink ${
                                matches ? 'bg-sage-mist text-accent-fg' : 'bg-surface text-fg-muted'
                              }`}
                            >
                              S{mk.semester} {mkParity === 'GANJIL' ? 'GJ' : 'GP'}
                            </span>
                            <span className="font-mono text-[10px] text-fg-muted">{mk.sks}</span>
                          </label>
                        );
                      })}
                    </div>
                  </div>
                )}
              </>
            )}
          </div>

          {/* Assigned Schedule Card */}
          <div className="brutal-card p-4 space-y-3">
            <div className="flex items-center justify-between border-b-2 border-ink pb-2 gap-2">
              <div>
                <h3 className="font-sans font-extrabold text-sm">
                  Jadwal Target Sem {activeStudent.targetSemester} ({sortedAssigned.length} MK)
                </h3>
                <p className="font-mono text-[10px] text-fg-muted">
                  {targetTerm.label} • {SEMESTER_TOTAL_WEEKS} minggu (W1–8 &amp; W9–16)
                </p>
              </div>
              <span
                className={`brutal-badge text-[10px] ${
                  assignedConflictGraph.edges.length === 0
                    ? 'bg-sage-mist text-accent-fg'
                    : 'bg-poppy-flame text-white'
                }`}
              >
                {assignedConflictGraph.edges.length === 0 ? (
                  <>
                    <CheckCircle2 className="w-3 h-3" />0 Konflik
                  </>
                ) : (
                  <>
                    <AlertTriangle className="w-3 h-3" />
                    {assignedConflictGraph.edges.length} Konflik!
                  </>
                )}
              </span>
            </div>

            <div className="space-y-2 max-h-[340px] overflow-y-auto pr-1">
              {sortedAssigned.map((sec) => {
                const slot = slotMap.get(sec.slotId);
                const isRetake = activeStudent.retakeCourseCodes.includes(sec.courseCode);
                const isUpper = sec.semester > activeStudent.targetSemester;
                const hasConflict = (assignedConflictGraph.adjacency.get(sec.id)?.length ?? 0) > 0;
                const lec = getSectionLecturers(sec);
                return (
                  <div
                    key={sec.id}
                    className={`border-2 rounded-xl px-3 py-2 flex items-start justify-between gap-2 ${
                      hasConflict
                        ? 'border-poppy-flame bg-red-50 dark:bg-poppy-flame/25'
                        : 'border-ink bg-surface-subtle'
                    }`}
                  >
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-1">
                        <span className="bg-ink text-white font-mono text-[10px] font-bold px-1.5 py-0.5 rounded">
                          {slot ? `${DAY_SHORT_MAP[slot.day]} ${slot.label}` : sec.slotId}
                        </span>
                        <span className="font-mono text-[11px] font-bold">{sec.courseCode}</span>
                        <span className="font-mono text-[10px] text-fg-muted">{sec.sks} SKS</span>
                        {isRetake && (
                          <span className="bg-poppy-flame text-white text-[9px] font-extrabold px-1.5 py-0.5 rounded-full">
                            WAJIB ULANG • D
                          </span>
                        )}
                        {isUpper && (
                          <span className="bg-blue-breeze text-accent-fg border border-ink text-[9px] font-extrabold px-1.5 py-0.5 rounded-full">
                            Ambil Atas
                          </span>
                        )}
                      </div>
                      <p className="font-sans font-bold text-xs mt-1 truncate">{sec.name}</p>
                      <p className="font-mono text-[10px] text-fg-muted">
                        {sec.classLabel} • {sec.room}
                      </p>
                      <p className="text-[10px] text-fg-muted mt-0.5 leading-snug">
                        {lec.isTeamTeaching ? (
                          <>
                            <span className="font-mono font-bold text-fg">W1–8:</span> {lec.half1}{' '}
                            <span className="opacity-60">|</span>{' '}
                            <span className="font-mono font-bold text-fg">W9–16:</span> {lec.half2}
                          </>
                        ) : (
                          lec.half1
                        )}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleRemoveSection(sec.id)}
                      aria-label={`Lepas ${sec.name}`}
                      className="p-1 rounded-lg border border-ink bg-white hover:bg-red-100 text-poppy-flame shrink-0 cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                );
              })}
              {sortedAssigned.length === 0 && (
                <div className="text-center py-6 text-xs text-fg-muted font-serif border-2 border-dashed border-ink/40 rounded-xl">
                  Belum ada mata kuliah diambil. Pilih dari katalog di sebelah kanan.
                </div>
              )}
            </div>

            <button
              type="button"
              onClick={handleProceedCheckout}
              className="brutal-btn bg-cobalt-pulse text-white w-full py-2.5 text-sm"
            >
              Simpan & Buka Checkout Receipt
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* RIGHT COLUMN: Catalog + Graph Analysis Tabs */}
        <div className="xl:col-span-7 space-y-4">
          {/* Course Catalog Picker */}
          <div className="brutal-card p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <div className="flex flex-wrap items-center gap-1.5">
                  <h2 className="font-sans font-extrabold text-base">
                    Katalog Pemilih Mata Kuliah
                  </h2>
                  <span
                    className={`brutal-badge text-[10px] ${
                      targetParity === 'GANJIL'
                        ? 'bg-blue-haze text-accent-fg'
                        : 'bg-sage-mist text-accent-fg'
                    }`}
                  >
                    Periode {getSemesterParityLabel(targetParity)} • S
                    {getSemestersForParity(targetParity).join(',')}
                  </span>
                </div>
                <p className="text-[11px] text-fg-muted mt-0.5">
                  Hanya MK periode {getSemesterParityLabel(targetParity)} (16 mgg) yang dapat
                  di-assign untuk target Sem {activeStudent.targetSemester}. Wajib Ulang (D) di atas.
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  const next = !candidateMode;
                  setCandidateMode(next);
                  if (next) setInspectorTab('independent');
                }}
                className={`brutal-btn px-3 py-1.5 text-xs ${
                  candidateMode
                    ? 'bg-spring-field text-accent-fg'
                    : 'bg-white text-ink'
                }`}
              >
                <Sparkles className="w-3.5 h-3.5" />
                {candidateMode
                  ? `Mode Kandidat (${candidateCodes.length})`
                  : 'Auto-Select (Independent Set)'}
              </button>
            </div>

            {activeProgram === 'SAINS_DATA' && activeStudent.targetSemester >= 6 && (
              <div className="bg-spring-field/75 text-accent-fg border border-ink rounded-xl px-3 py-2 text-[11px] font-semibold flex items-center gap-1.5">
                <Info className="w-3.5 h-3.5 shrink-0" />
                <span>
                  Dataset S1 Sains Data saat ini memuat Semester I–V. Tambah MK Semester VI–VIII &amp;
                  Pilihan melalui <em>Kelola Matkul</em> jika diperlukan.
                </span>
              </div>
            )}

            {/* Filters */}
            <div className="grid grid-cols-1 sm:grid-cols-4 gap-2 items-center">
              <div className="sm:col-span-2 relative">
                <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-fg-muted pointer-events-none" />
                <input
                  className="brutal-input pl-9 py-1.5 text-xs"
                  placeholder="Cari kode / nama MK / dosen / ruang..."
                  value={catSearch}
                  onChange={(e) => setCatSearch(e.target.value)}
                />
              </div>
              <select
                className="brutal-input py-1.5 text-xs"
                value={catSem}
                onChange={(e) => setCatSem(e.target.value)}
              >
                <option value="ALL">
                  {showOtherParityCatalog
                    ? 'Semua Semester (1–8)'
                    : `Semua Sem ${getSemesterParityLabel(targetParity)}`}
                </option>
                {(showOtherParityCatalog
                  ? ([1, 2, 3, 4, 5, 6, 7, 8] as const)
                  : getSemestersForParity(targetParity)
                ).map((s) => (
                  <option key={s} value={s}>
                    Semester {s} ({s % 2 === 1 ? 'Ganjil' : 'Genap'})
                  </option>
                ))}
              </select>
              <label className="inline-flex items-center gap-1.5 bg-surface-subtle text-fg border-2 border-ink rounded-xl px-2.5 py-1.5 text-[11px] font-bold cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={showOtherParityCatalog}
                  onChange={(e) => {
                    setShowOtherParityCatalog(e.target.checked);
                    setCatSem('ALL');
                  }}
                  className="w-3.5 h-3.5 accent-cool-indigo shrink-0"
                />
                <span className="truncate">
                  Lihat {getSemesterParityLabel(oppositeParity)} (kunci)
                </span>
              </label>
            </div>
            <select
              className="brutal-input py-1.5 text-xs"
              value={catRmk}
              onChange={(e) => setCatRmk(e.target.value)}
            >
              {activeProgram === 'STATISTIKA' ? (
                <>
                  <option value="ALL">Semua RMK (Wajib + Pilihan)</option>
                  {RMK_LIST.map((r) => (
                    <option key={r} value={r}>
                      RMK: {r}
                    </option>
                  ))}
                </>
              ) : (
                <>
                  <option value="ALL">Semua Laboratorium</option>
                  {LABORATORIUM_LIST.map((lab) => (
                    <option key={lab.namaLab} value={lab.namaLab}>
                      {lab.namaLab}
                    </option>
                  ))}
                </>
              )}
            </select>

            {/* Scrollable Catalog List */}
            <div className="max-h-[380px] overflow-y-auto space-y-2 pr-1">
              {filteredCatalog.map((sec) => {
                const slot = slotMap.get(sec.slotId);
                const check = canAssignCourse(activeStudent, sec, programCourses, state.timeSlots);
                const lec = getSectionLecturers(sec);
                const isWrongParity = check.reason === 'WRONG_SEMESTER_PARITY';
                const isCheckedCand =
                  !isWrongParity &&
                  (candidateCodes.includes(sec.courseCode) ||
                    activeParityRetakeCodes.includes(sec.courseCode));

                return (
                  <div
                    key={sec.id}
                    className={`border-2 rounded-xl px-3 py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2 transition-colors ${
                      isWrongParity
                        ? 'border-ink/40 bg-surface-subtle opacity-65'
                        : check.reason === 'ALREADY_ASSIGNED'
                          ? 'border-ink bg-sage-mist/60 dark:bg-sage-mist/35'
                          : check.isRetake
                            ? 'border-poppy-flame bg-red-50/40 dark:bg-poppy-flame/20'
                            : check.reason === 'TIME_CONFLICT'
                              ? 'border-poppy-flame/80 bg-surface'
                              : 'border-ink bg-surface hover:bg-soft-cloud'
                    }`}
                  >
                    <div className="flex items-start gap-2.5 min-w-0">
                      {candidateMode && (
                        <input
                          type="checkbox"
                          checked={isCheckedCand}
                          disabled={
                            isWrongParity || activeParityRetakeCodes.includes(sec.courseCode)
                          }
                          onChange={() => toggleCandidateCode(sec.courseCode)}
                          className="mt-1 w-4 h-4 accent-cool-indigo shrink-0"
                        />
                      )}
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-1">
                          <span
                            className={`px-1.5 py-0.5 rounded border border-ink font-mono text-[10px] font-bold ${YEAR_META[sec.year].bgClass} text-accent-fg`}
                          >
                            S{sec.semester}
                          </span>
                          <span className="font-mono text-xs font-bold">{sec.courseCode}</span>
                          <span className="font-sans font-bold text-xs sm:text-sm truncate">
                            {sec.name}
                          </span>
                          <span className="font-mono text-[10px] font-bold bg-surface-subtle text-fg border border-ink px-1.5 py-0.5 rounded">
                            {sec.classLabel}
                          </span>
                          <span className="font-mono text-[10px] font-bold">{sec.sks} SKS</span>
                          {check.isRetake && (
                            <span
                              className={`text-[9px] font-extrabold px-1.5 py-0.5 rounded-full ${
                                isWrongParity
                                  ? 'bg-spring-field text-accent-fg border border-ink'
                                  : 'bg-poppy-flame text-white'
                              }`}
                            >
                              {isWrongParity
                                ? `ULANG D (${getSemesterParityLabel(getSemesterParity(sec.semester)).toUpperCase()})`
                                : 'WAJIB ULANG (D)'}
                            </span>
                          )}
                          {!isWrongParity &&
                            check.isUpperSemester &&
                            check.reason !== 'UPPER_SEMESTER_LOCKED' && (
                              <span className="bg-blue-breeze text-accent-fg border border-ink text-[9px] font-extrabold px-1.5 py-0.5 rounded-full">
                                Ambil Atas
                              </span>
                            )}
                          {sec.category === 'Agama' && sec.notes && (
                            <span title={sec.notes} className="text-cool-indigo dark:text-sky-300 cursor-help">
                              <Info className="w-3.5 h-3.5" />
                            </span>
                          )}
                        </div>
                        <div className="mt-0.5 font-mono text-[11px] text-fg-muted flex flex-wrap gap-x-2">
                          <span>{slot ? `${slot.day}, ${slot.label}` : sec.slotId}</span>
                          <span>• {sec.room}</span>
                          {sec.rmk && (
                            <span className="font-sans text-[10px] font-semibold text-cool-indigo dark:text-sky-300">
                              • {sec.rmk}
                            </span>
                          )}
                        </div>
                        <div className="mt-0.5 text-[10.5px] text-fg/85 leading-snug">
                          {lec.isTeamTeaching ? (
                            <div className="flex flex-wrap gap-x-2 gap-y-0.5">
                              <span>
                                <span className="font-mono text-[9.5px] font-extrabold bg-blue-haze/85 text-accent-fg border border-ink px-1 rounded mr-1">
                                  W1–8
                                </span>
                                {lec.half1}
                              </span>
                              <span>
                                <span className="font-mono text-[9.5px] font-extrabold bg-sage-mist/90 text-accent-fg border border-ink px-1 rounded mr-1">
                                  W9–16
                                </span>
                                {lec.half2}
                              </span>
                            </div>
                          ) : (
                            <span>
                              {lec.half1}{' '}
                              <span className="font-mono text-[9px] text-fg-muted">(W1–16)</span>
                            </span>
                          )}
                        </div>
                        {check.reason === 'TIME_CONFLICT' && check.conflictingSection && (
                          <div className="mt-1 text-[11px] font-bold text-poppy-flame dark:text-rose-300">
                            ⚠ Bentrok dengan {check.conflictingSection.name} (
                            {check.conflictingSection.classLabel})
                          </div>
                        )}
                      </div>
                    </div>

                    {/* Action Button */}
                    <div className="flex items-center gap-1.5 shrink-0 self-end sm:self-center">
                      {check.reason === 'ALREADY_ASSIGNED' ? (
                        <button
                          type="button"
                          onClick={() => handleRemoveSection(sec.id)}
                          className="brutal-btn bg-ink text-white px-2.5 py-1 text-[11px]"
                        >
                          ✓ Lepas
                        </button>
                      ) : check.allowed ? (
                        <button
                          type="button"
                          onClick={() => handleAssignSection(sec)}
                          className={`brutal-btn px-2.5 py-1 text-[11px] ${
                            check.isRetake
                              ? 'bg-poppy-flame text-white'
                              : 'bg-cool-indigo text-white'
                          }`}
                        >
                          <Plus className="w-3.5 h-3.5" />
                          Ambil
                        </button>
                      ) : check.reason === 'TIME_CONFLICT' ? (
                        <button
                          type="button"
                          onClick={() => handleRunBfsSwap(sec.courseCode)}
                          className="brutal-btn bg-poppy-flame text-white px-2.5 py-1 text-[11px]"
                        >
                          <Wand2 className="w-3 h-3" />
                          Cari Solusi BFS
                        </button>
                      ) : check.reason === 'DUPLICATE_COURSE' ? (
                        <button
                          type="button"
                          onClick={() => handleSwitchParallelSection(sec)}
                          className="brutal-btn bg-blue-haze text-accent-fg px-2.5 py-1 text-[11px]"
                          title="Pindah ke kelas paralel ini"
                        >
                          Pindah Kelas
                        </button>
                      ) : check.reason === 'WRONG_SEMESTER_PARITY' ? (
                        <span
                          title={check.message}
                          className="inline-flex items-center gap-1 bg-surface-subtle border border-ink/50 px-2 py-1 rounded-lg text-[10px] font-bold text-fg-muted"
                        >
                          <Lock className="w-3 h-3" />
                          Beda Periode
                        </span>
                      ) : check.reason === 'UPPER_SEMESTER_LOCKED' ? (
                        <span
                          title={check.message}
                          className="inline-flex items-center gap-1 bg-surface-subtle border border-ink px-2 py-1 rounded-lg text-[10px] font-bold text-fg-muted"
                        >
                          <Lock className="w-3 h-3" />
                          Terkunci
                        </span>
                      ) : (
                        <span
                          title={check.message}
                          className="inline-flex items-center bg-surface-subtle border border-ink/50 px-2 py-1 rounded-lg text-[10px] font-bold text-fg-muted"
                        >
                          {check.reason === 'SKS_EXCEEDED' ? 'SKS Penuh' : 'Sudah Agama'}
                        </span>
                      )}
                    </div>
                  </div>
                );
              })}
              {filteredCatalog.length === 0 && (
                <div className="p-6 text-center text-xs text-fg-muted">
                  Tidak ada sesi mata kuliah yang cocok.
                </div>
              )}
            </div>
          </div>

          {/* Graph Analysis & Optimization Tabs */}
          <div className="brutal-card overflow-hidden">
            <div className="grid grid-cols-3 border-b-2 border-ink bg-surface-subtle">
              {(
                [
                  { id: 'bfs', label: 'BFS Inspector' },
                  { id: 'dijkstra', label: 'Dijkstra Optimizer' },
                  { id: 'independent', label: 'Independent Set' },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setInspectorTab(tab.id)}
                  className={`py-2.5 px-2 text-xs sm:text-sm font-extrabold border-r last:border-r-0 border-ink transition-colors cursor-pointer ${
                    inspectorTab === tab.id
                      ? 'bg-sunset-pop text-ink'
                      : 'bg-surface-subtle text-fg-muted hover:bg-soft-cloud'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            <div className="p-4">
              {/* TAB 1: BFS INSPECTOR */}
              {inspectorTab === 'bfs' && (
                <div className="space-y-4">
                  {/* Minimum Swap Solver */}
                  <div className="bg-blue-haze/50 dark:bg-blue-haze/30 border-2 border-ink rounded-xl p-3 space-y-2.5">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                      <div>
                        <h4 className="font-sans font-extrabold text-xs uppercase tracking-wider">
                          BFS Minimum-Swap Solver (Kelas Paralel)
                        </h4>
                        <p className="text-[11px] text-fg/85">
                          Cari perubahan kelas paling sedikit agar matkul target bisa masuk tanpa bentrok.
                        </p>
                      </div>
                    </div>
                    <div className="flex flex-col sm:flex-row gap-2">
                      <select
                        className="brutal-input py-1.5 text-xs flex-1"
                        value={bfsTargetCode}
                        onChange={(e) => setBfsTargetCode(e.target.value)}
                      >
                        <option value="">
                          -- Pilih MK {getSemesterParityLabel(targetParity)} yang ingin dimasukkan --
                        </option>
                        {parityUniqueCatalog.map((mk) => (
                          <option key={mk.courseCode} value={mk.courseCode}>
                            S{mk.semester} • {mk.courseCode} — {mk.name} ({mk.sks} SKS)
                          </option>
                        ))}
                      </select>
                      <button
                        type="button"
                        disabled={!bfsTargetCode}
                        onClick={() => handleRunBfsSwap(bfsTargetCode)}
                        className="brutal-btn bg-ink text-white px-3.5 py-1.5 text-xs shrink-0"
                      >
                        <Wand2 className="w-3.5 h-3.5" />
                        Cari Minimum-Swap
                      </button>
                    </div>

                    {bfsSwapResult && (
                      <div
                        className={`border-2 border-ink rounded-xl p-3 text-xs space-y-2 ${
                          bfsSwapResult.found
                            ? 'bg-sage-mist text-accent-fg'
                            : 'bg-red-50 dark:bg-poppy-flame/25 text-fg'
                        }`}
                      >
                        <div className="flex items-start justify-between gap-2 font-bold">
                          <span>{bfsSwapResult.message}</span>
                          <span className="font-mono text-[10px] bg-white text-ink border border-ink px-1.5 py-0.5 rounded shrink-0">
                            {bfsSwapResult.exploredStates} state
                          </span>
                        </div>
                        {bfsSwapResult.found && bfsSwapResult.swaps.length > 0 && (
                          <ul className="space-y-1 font-mono text-[11px] text-ink">
                            {bfsSwapResult.swaps.map((sw) => (
                              <li key={sw.courseCode} className="bg-white border border-ink rounded-lg px-2.5 py-1">
                                {sw.isAddition ? (
                                  <>
                                    + Tambah <strong>{sw.courseCode}</strong> → {sw.toSection.classLabel} (
                                    {slotMap.get(sw.toSection.slotId)?.day}{' '}
                                    {slotMap.get(sw.toSection.slotId)?.label})
                                  </>
                                ) : (
                                  <>
                                    ⇄ Pindah <strong>{sw.courseCode}</strong>: {sw.fromSection?.classLabel} →{' '}
                                    {sw.toSection.classLabel} (
                                    {slotMap.get(sw.toSection.slotId)?.day}{' '}
                                    {slotMap.get(sw.toSection.slotId)?.label})
                                  </>
                                )}
                              </li>
                            ))}
                          </ul>
                        )}
                        {bfsSwapResult.found && (
                          <button
                            type="button"
                            onClick={handleApplyBfsSwap}
                            className="brutal-btn bg-cool-indigo text-white px-3 py-1.5 text-xs"
                          >
                            Terapkan Solusi Swap BFS
                          </button>
                        )}
                      </div>
                    )}
                  </div>

                  {/* Components & Bipartite Inspector */}
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => setBfsScope('assigned')}
                        className={`px-2.5 py-1 rounded-lg border border-ink text-[11px] font-bold cursor-pointer ${
                          bfsScope === 'assigned' ? 'bg-ink text-white' : 'bg-white text-ink'
                        }`}
                      >
                        Jadwal Terambil ({assignedSections.length})
                      </button>
                      <button
                        type="button"
                        onClick={() => setBfsScope('semester')}
                        className={`px-2.5 py-1 rounded-lg border border-ink text-[11px] font-bold cursor-pointer ${
                          bfsScope === 'semester' ? 'bg-ink text-white' : 'bg-white text-ink'
                        }`}
                      >
                        Paket Sem {activeStudent.targetSemester} ({targetSemesterSections.length})
                      </button>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => setBfsColorView('bipartite')}
                        className={`px-2.5 py-1 rounded-lg border border-ink text-[11px] font-bold cursor-pointer ${
                          bfsColorView === 'bipartite'
                            ? 'bg-blue-breeze text-accent-fg'
                            : 'bg-white text-ink'
                        }`}
                      >
                        Bipartite 2-Warna
                      </button>
                      <button
                        type="button"
                        onClick={() => setBfsColorView('component')}
                        className={`px-2.5 py-1 rounded-lg border border-ink text-[11px] font-bold cursor-pointer ${
                          bfsColorView === 'component'
                            ? 'bg-blue-breeze text-accent-fg'
                            : 'bg-white text-ink'
                        }`}
                      >
                        Cluster Komponen
                      </button>
                    </div>
                  </div>

                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 font-mono text-xs">
                    <div className="bg-surface-subtle border-2 border-ink rounded-xl p-2.5">
                      <div className="text-[10px] font-bold text-fg-muted">Komponen (BFS)</div>
                      <div className="text-lg font-extrabold">{bfsComponents.length}</div>
                    </div>
                    <div className="bg-surface-subtle border-2 border-ink rounded-xl p-2.5">
                      <div className="text-[10px] font-bold text-fg-muted">Sisi Konflik</div>
                      <div className="text-lg font-extrabold">{bfsGraph.edges.length}</div>
                    </div>
                    <div
                      className={`col-span-2 sm:col-span-1 border-2 border-ink rounded-xl p-2.5 text-accent-fg ${
                        bipartiteResult.isBipartite ? 'bg-sage-mist' : 'bg-spring-field'
                      }`}
                    >
                      <div className="text-[10px] font-bold opacity-85">Bipartite (2-Shift)?</div>
                      <div className="text-sm font-extrabold mt-0.5">
                        {bipartiteResult.isBipartite ? 'YA (Bipartite)' : 'TIDAK (Odd Cycle)'}
                      </div>
                    </div>
                  </div>

                  {!bipartiteResult.isBipartite && bipartiteResult.oddCycle.length > 0 && (
                    <div className="bg-red-50 dark:bg-poppy-flame/25 border-2 border-poppy-flame rounded-xl px-3 py-2 text-[11px] font-mono">
                      <strong className="text-poppy-flame dark:text-rose-300">Odd Cycle terdeteksi:</strong>{' '}
                      {bipartiteResult.oddCycle.join(' → ')}
                    </div>
                  )}

                  <GraphVisualizer
                    graph={bfsGraph}
                    colorMap={
                      bfsColorView === 'bipartite' ? bipartiteResult.colorMap : bfsComponentColorMap
                    }
                    highlightNodeIds={bfsColorView === 'bipartite' ? oddCycleSet : undefined}
                    customNodeColor={
                      bfsColorView === 'bipartite'
                        ? (_id, c) => (c === 0 ? '#cbe8ff' : c === 1 ? '#ff891f' : '#ffffff')
                        : (_id, c) => getGraphColor(c)
                    }
                    height={300}
                    groupPrefix="SEM"
                    emptyMessage="Tambahkan mata kuliah untuk melihat graf konflik mahasiswa."
                  />

                  {bfsComponents.length > 0 && (
                    <div className="space-y-1.5 max-h-36 overflow-y-auto pr-1">
                      {bfsComponents.map((comp) => (
                        <div
                          key={comp.id}
                          className="bg-surface-subtle border border-ink rounded-lg px-2.5 py-1.5 text-[11px] font-mono"
                        >
                          <span className="font-extrabold">Cluster #{comp.id}</span> (
                          {comp.nodeIds.length} simpul, {comp.edgeCount} sisi):{' '}
                          {comp.layers.map((layer, idx) => (
                            <span key={idx} className="mr-2">
                              <span className="font-bold text-cool-indigo dark:text-sky-300">L{idx}</span>:[
                              {layer.join(', ')}]
                            </span>
                          ))}
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {/* TAB 2: DIJKSTRA OPTIMIZER */}
              {inspectorTab === 'dijkstra' && (
                <div className="space-y-3.5">
                  <p className="font-serif text-xs text-fg-muted">
                    Membangun <strong className="text-fg">Layered Weighted DAG</strong> (bobot sisi non-negatif) dari
                    kombinasi kelas paralel untuk menemukan jalur jadwal dengan total penalti terendah.
                  </p>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
                    {(
                      [
                        { key: 'minimizeGaps', label: 'Minimalkan Jeda Kosong (mnt / 30)' },
                        { key: 'avoidEarlyMorning', label: 'Hindari Jam Pagi 07:30 (+4/kelas)' },
                        { key: 'balanceDailyLoad', label: 'Seimbangkan Beban ≤ 3 MK/hari (+6)' },
                        { key: 'preferCompactDays', label: 'Padatkan Jumlah Hari Aktif (+3/hari)' },
                      ] as const
                    ).map((item) => (
                      <label
                        key={item.key}
                        className="flex items-center gap-2 bg-surface-subtle border-2 border-ink rounded-xl px-3 py-2 font-semibold cursor-pointer"
                      >
                        <input
                          type="checkbox"
                          checked={prefs[item.key]}
                          onChange={(e) => setPrefs({ ...prefs, [item.key]: e.target.checked })}
                          className="w-4 h-4 accent-cool-indigo"
                        />
                        {item.label}
                      </label>
                    ))}
                  </div>

                  <button
                    type="button"
                    disabled={assignedSections.length === 0}
                    onClick={handleRunDijkstra}
                    className="brutal-btn bg-cool-indigo text-white px-4 py-2 text-xs sm:text-sm"
                  >
                    <Route className="w-4 h-4" />
                    Jalankan Dijkstra Optimizer
                  </button>

                  {dijkstraResult && (
                    <div className="space-y-3 pt-1">
                      <div className="bg-spring-field text-accent-fg border-2 border-ink rounded-xl p-3 text-xs font-bold flex flex-wrap items-center justify-between gap-2">
                        <span>{dijkstraResult.message}</span>
                        <span className="font-mono text-[10px] bg-white text-ink border border-ink px-2 py-0.5 rounded">
                          {dijkstraResult.visitedNodes} node • {dijkstraResult.edgesEvaluated} edge •{' '}
                          {dijkstraResult.durationMs} ms
                        </span>
                      </div>

                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 font-mono text-xs">
                        <div className="bg-surface-subtle border-2 border-ink rounded-xl p-2.5">
                          <div className="text-[10px] text-fg-muted font-bold">Total Cost</div>
                          <div className="font-extrabold text-sm mt-0.5">
                            {dijkstraResult.originalMetrics.totalCost} →{' '}
                            <span className="text-emerald-700 dark:text-emerald-400">
                              {dijkstraResult.optimalMetrics.totalCost}
                            </span>
                          </div>
                        </div>
                        <div className="bg-surface-subtle border-2 border-ink rounded-xl p-2.5">
                          <div className="text-[10px] text-fg-muted font-bold">Total Jeda</div>
                          <div className="font-extrabold text-sm mt-0.5">
                            {formatDurationId(dijkstraResult.originalMetrics.totalGapMinutes)} →{' '}
                            <span className="text-emerald-700 dark:text-emerald-400">
                              {formatDurationId(dijkstraResult.optimalMetrics.totalGapMinutes)}
                            </span>
                          </div>
                        </div>
                        <div className="bg-surface-subtle border-2 border-ink rounded-xl p-2.5">
                          <div className="text-[10px] text-fg-muted font-bold">Jam Pagi</div>
                          <div className="font-extrabold text-sm mt-0.5">
                            {dijkstraResult.originalMetrics.earlyMorningCount} →{' '}
                            <span className="text-emerald-700 dark:text-emerald-400">
                              {dijkstraResult.optimalMetrics.earlyMorningCount}
                            </span>
                          </div>
                        </div>
                        <div className="bg-surface-subtle border-2 border-ink rounded-xl p-2.5">
                          <div className="text-[10px] text-fg-muted font-bold">Hari Aktif</div>
                          <div className="font-extrabold text-sm mt-0.5">
                            {dijkstraResult.originalMetrics.activeDaysCount} →{' '}
                            <span className="text-cool-indigo dark:text-sky-300">
                              {dijkstraResult.optimalMetrics.activeDaysCount}
                            </span>
                          </div>
                        </div>
                      </div>

                      {dijkstraResult.changedCourses.length > 0 && (
                        <div className="space-y-1.5">
                          <div className="text-xs font-extrabold">Perubahan Kelas Paralel:</div>
                          {dijkstraResult.changedCourses.map((ch) => (
                            <div
                              key={ch.courseCode}
                              className="bg-sage-mist text-accent-fg border border-ink rounded-lg px-3 py-1.5 text-[11px] font-mono"
                            >
                              <strong>{ch.courseCode}</strong> ({ch.courseName}):{' '}
                              {ch.from.classLabel} ({slotMap.get(ch.from.slotId)?.day}{' '}
                              {slotMap.get(ch.from.slotId)?.label.slice(0, 5)}) →{' '}
                              <strong>{ch.to.classLabel}</strong> ({slotMap.get(ch.to.slotId)?.day}{' '}
                              {slotMap.get(ch.to.slotId)?.label.slice(0, 5)})
                            </div>
                          ))}
                          <button
                            type="button"
                            onClick={() => {
                              patchStudent({ assignedSectionIds: dijkstraResult.optimalSectionIds });
                              notify('Rekomendasi Dijkstra diterapkan ke jadwal mahasiswa!', 'success');
                            }}
                            className="brutal-btn bg-ink text-white px-4 py-2 text-xs mt-1"
                          >
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            Terapkan Rekomendasi Dijkstra
                          </button>
                        </div>
                      )}

                      {dijkstraResult.dailyTransitions.length > 0 && (
                        <div className="space-y-1">
                          <div className="text-xs font-extrabold">Daily Transition Edges (Optimal):</div>
                          <div className="grid grid-cols-1 gap-1 font-mono text-[11px]">
                            {dijkstraResult.dailyTransitions.map((tr, i) => (
                              <div
                                key={i}
                                className="bg-surface-subtle border border-ink rounded-lg px-2.5 py-1 flex flex-wrap justify-between gap-2"
                              >
                                <span>
                                  <strong>{tr.day}:</strong> {tr.fromLabel} → {tr.toLabel}
                                </span>
                                <span className="font-bold text-cool-indigo dark:text-sky-300">
                                  jeda {tr.gapMinutes} mnt (w={tr.weight})
                                </span>
                              </div>
                            ))}
                          </div>
                        </div>
                      )}

                      {/* Distance Table Toggle */}
                      <div>
                        <button
                          type="button"
                          onClick={() => setShowDistTable((v) => !v)}
                          className="inline-flex items-center gap-1 text-xs font-bold underline cursor-pointer"
                        >
                          {showDistTable ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
                          {showDistTable ? 'Sembunyikan' : 'Lihat'} Distance Table Dijkstra (
                          {dijkstraResult.distanceTable.length} state)
                        </button>
                        {showDistTable && (
                          <div className="mt-2 max-h-48 overflow-auto border-2 border-ink rounded-xl">
                            <table className="w-full text-[11px] font-mono">
                              <thead className="bg-ink text-white sticky top-0">
                                <tr>
                                  <th className="px-2 py-1 text-left">Node</th>
                                  <th className="px-2 py-1 text-left">Transisi</th>
                                  <th className="px-2 py-1 text-right">w</th>
                                  <th className="px-2 py-1 text-right">dist</th>
                                </tr>
                              </thead>
                              <tbody>
                                {dijkstraResult.distanceTable.map((row, idx) => (
                                  <tr key={idx} className="border-t border-neutral-200 dark:border-white/10 odd:bg-surface-subtle">
                                    <td className="px-2 py-1 font-bold">{row.nodeKey}</td>
                                    <td className="px-2 py-1">{row.actionLabel}</td>
                                    <td className="px-2 py-1 text-right">{row.edgeWeight}</td>
                                    <td className="px-2 py-1 text-right font-bold">
                                      {row.cumulativeDistance}
                                    </td>
                                  </tr>
                                ))}
                              </tbody>
                            </table>
                          </div>
                        )}
                      </div>
                    </div>
                  )}
                </div>
              )}

              {/* TAB 3: INDEPENDENT SET */}
              {inspectorTab === 'independent' && (
                <div className="space-y-3">
                  <p className="font-serif text-xs text-fg-muted">
                    Mencari <strong className="text-fg">Maximum Weight Independent Set</strong> (branch-and-bound)
                    dengan batas kuota IPS <strong className="text-fg">{maxSks} SKS</strong>. Seluruh matkul{' '}
                    <span className="font-bold text-poppy-flame dark:text-rose-300">Wajib Ulang (D)</span> otomatis
                    di-pin dengan prioritas tertinggi.
                  </p>

                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setCandidateMode(true);
                        const pkg = uniqueCatalog
                          .filter((c) => c.semester === activeStudent.targetSemester)
                          .map((c) => c.courseCode);
                        setCandidateCodes(Array.from(new Set([...candidateCodes, ...pkg])));
                      }}
                      className="brutal-btn bg-white text-ink px-3 py-1.5 text-xs"
                    >
                      + Tambah Paket Sem {activeStudent.targetSemester}
                    </button>
                    <button
                      type="button"
                      onClick={() => setCandidateCodes([])}
                      className="brutal-btn bg-white text-ink px-3 py-1.5 text-xs"
                    >
                      Bersihkan Kandidat
                    </button>
                  </div>

                  <div className="bg-surface-subtle border-2 border-ink rounded-xl p-2.5 flex flex-wrap gap-1.5 min-h-[48px]">
                    {activeParityRetakeCodes.map((code) => (
                      <span
                        key={`pin-${code}`}
                        className="bg-poppy-flame text-white border border-ink rounded-full px-2 py-0.5 text-[10px] font-mono font-bold"
                      >
                        📌 {code} (D)
                      </span>
                    ))}
                    {candidateCodes
                      .filter((c) => !activeParityRetakeCodes.includes(c))
                      .map((code) => (
                        <span
                          key={code}
                          className="inline-flex items-center gap-1 bg-white text-ink border border-ink rounded-full px-2 py-0.5 text-[10px] font-mono font-bold"
                        >
                          {code}
                          <button
                            type="button"
                            onClick={() => toggleCandidateCode(code)}
                            className="cursor-pointer"
                          >
                            <X className="w-2.5 h-2.5" />
                          </button>
                        </span>
                      ))}
                    {candidateCodes.length === 0 && activeStudent.retakeCourseCodes.length === 0 && (
                      <span className="text-[11px] text-fg-muted font-serif italic">
                        Aktifkan Mode Kandidat di katalog atas untuk mencentang mata kuliah.
                      </span>
                    )}
                  </div>

                  <button
                    type="button"
                    onClick={handleRunIndependentSet}
                    className="brutal-btn bg-cool-indigo text-white px-4 py-2 text-xs sm:text-sm"
                  >
                    <Sparkles className="w-4 h-4" />
                    Hitung Kombinasi SKS Maksimal
                  </button>

                  {isResult && (
                    <div className="bg-sage-mist text-accent-fg border-2 border-ink rounded-xl p-3 space-y-2 text-xs">
                      <div className="flex items-start justify-between gap-2 font-bold">
                        <span>{isResult.message}</span>
                        <span className="font-mono text-[10px] bg-white text-ink border border-ink px-2 py-0.5 rounded shrink-0">
                          {isResult.exploredBranches} cabang
                        </span>
                      </div>
                      <div className="flex flex-wrap gap-1.5 font-mono text-[11px] text-ink">
                        {isResult.selectedSections.map((sec) => (
                          <span
                            key={sec.id}
                            className="bg-white border border-ink rounded-lg px-2 py-0.5"
                          >
                            {sec.courseCode} ({sec.classLabel}, {sec.sks} SKS)
                          </span>
                        ))}
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          patchStudent({ assignedSectionIds: isResult.selectedSectionIds });
                          notify('Hasil Independent Set diterapkan ke jadwal mahasiswa!', 'success');
                        }}
                        className="brutal-btn bg-ink text-white px-3.5 py-1.5 text-xs"
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        Terapkan ke Jadwal Mahasiswa
                      </button>
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>
        </div>
      </div>

      {newStudentModal}

      {/* Checkout Warning Modal if D-grade retakes missing */}
      {checkoutWarnOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-ink/60 backdrop-blur-[2px]">
          <div className="brutal-card animate-modal-pop max-w-md w-full p-5 space-y-4">
            <div className="flex items-start gap-3">
              <div className="p-2 rounded-xl bg-poppy-flame text-white border-2 border-ink shrink-0">
                <AlertTriangle className="w-5 h-5" />
              </div>
              <div>
                <h3 className="font-sans font-extrabold text-base">
                  Matkul Wajib Ulang (D) Belum Lengkap!
                </h3>
                <p className="font-serif text-xs text-fg-muted mt-1">
                  Mahasiswa <strong className="text-fg">{activeStudent.name}</strong> masih memiliki mata kuliah nilai D
                  yang belum masuk ke jadwal:
                </p>
                <ul className="mt-2 space-y-1 font-mono text-xs text-poppy-flame dark:text-rose-300 font-bold">
                  {missingRetakes.map((m) => (
                    <li key={m.courseCode}>
                      • {m.courseCode} — {m.name} ({m.sks} SKS)
                    </li>
                  ))}
                </ul>
              </div>
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setCheckoutWarnOpen(false)}
                className="brutal-btn bg-white text-ink px-3.5 py-2 text-xs"
              >
                Lengkapi Dulu
              </button>
              <button
                type="button"
                onClick={() => {
                  setCheckoutWarnOpen(false);
                  onOpenCheckout(activeStudent.id);
                }}
                className="brutal-btn bg-poppy-flame text-white px-3.5 py-2 text-xs"
              >
                Tetap Lanjut Checkout →
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
