import React, { useEffect, useMemo, useState } from 'react';
import {
  CheckCircle2,
  FastForward,
  Lock,
  Pause,
  Play,
  RotateCcw,
  ShieldCheck,
  SkipBack,
  SkipForward,
  Sparkles,
  Trophy,
} from 'lucide-react';
import {
  runDsaturColoring,
  runGreedyColoring,
  runWelshPowellColoring,
  type ColoringAlgorithm,
  type ColoringResult,
} from '../../algorithms/coloring';
import {
  buildForbiddenColorsFromLocked,
  buildMasterConflictGraph,
  countCrossProgramConflicts,
} from '../../algorithms/graphModel';
import { getBalancedColoringSlots } from '../../data/defaultCourses';
import { useScheduleStore } from '../../store/useScheduleStore';
import type { SemesterParity, StudyProgram } from '../../types/schedule';
import { DAY_SHORT_MAP, getGraphColor, matchesParity, PROGRAM_META } from '../../utils/constants';
import { GraphVisualizer } from '../graph/GraphVisualizer';

interface MasterColoringPanelProps {
  activeProgram: StudyProgram;
}

export const MasterColoringPanel: React.FC<MasterColoringPanelProps> = ({ activeProgram }) => {
  const { state, applySlotAssignments, notify } = useScheduleStore();
  const [parity, setParity] = useState<SemesterParity>('GANJIL');
  const [scope, setScope] = useState<'active' | 'combined'>('active');
  const [activeAlgo, setActiveAlgo] = useState<ColoringAlgorithm>('DSATUR');
  const [results, setResults] = useState<Partial<Record<ColoringAlgorithm, ColoringResult>>>({});
  const [semFocus, setSemFocus] = useState<string>('ALL');

  // Step-by-step playback state
  const [stepCursor, setStepCursor] = useState<number>(0);
  const [isPlaying, setIsPlaying] = useState<boolean>(false);
  const [speed, setSpeed] = useState<1 | 3 | 10>(3);

  const balancedSlots = useMemo(
    () => getBalancedColoringSlots(state.timeSlots),
    [state.timeSlots]
  );

  const otherProgram: StudyProgram = activeProgram === 'STATISTIKA' ? 'SAINS_DATA' : 'STATISTIKA';

  const parityCoursesAll = useMemo(
    () => state.courses.filter((c) => matchesParity(c.semester, parity)),
    [state.courses, parity]
  );

  const scopedCourses = useMemo(
    () =>
      scope === 'combined'
        ? parityCoursesAll
        : parityCoursesAll.filter((c) => c.program === activeProgram),
    [parityCoursesAll, scope, activeProgram]
  );

  const lockedOtherCourses = useMemo(
    () => (scope === 'active' ? parityCoursesAll.filter((c) => c.program === otherProgram) : []),
    [parityCoursesAll, scope, otherProgram]
  );

  const forbiddenColors = useMemo(
    () =>
      scope === 'active'
        ? buildForbiddenColorsFromLocked(scopedCourses, lockedOtherCourses, balancedSlots)
        : {},
    [scope, scopedCourses, lockedOtherCourses, balancedSlots]
  );

  const lockedConstraintNodeCount = useMemo(
    () => Object.keys(forbiddenColors).length,
    [forbiddenColors]
  );

  const graph = useMemo(() => buildMasterConflictGraph(scopedCourses), [scopedCourses]);

  const crossEdgeCount = useMemo(
    () => graph.edges.filter((e) => e.isCrossProgram).length,
    [graph]
  );

  const liveCrossConflicts = useMemo(
    () => countCrossProgramConflicts(parityCoursesAll, state.timeSlots),
    [parityCoursesAll, state.timeSlots]
  );

  // Auto-run comparison initially or when scope/parity/courses change so view is always alive
  useEffect(() => {
    const greedy = runGreedyColoring(graph, balancedSlots, { forbiddenColors });
    const wp = runWelshPowellColoring(graph, balancedSlots, { forbiddenColors });
    const dsatur = runDsaturColoring(graph, balancedSlots, { forbiddenColors });
    setResults({ GREEDY: greedy, WELSH_POWELL: wp, DSATUR: dsatur });
    setStepCursor(graph.nodes.length);
    setIsPlaying(false);
    setSemFocus('ALL');
  }, [graph, balancedSlots, forbiddenColors]);

  const activeResult = results[activeAlgo];
  const totalSteps = activeResult?.steps.length ?? 0;

  useEffect(() => {
    if (!isPlaying || !activeResult) return;
    if (stepCursor >= totalSteps) {
      setIsPlaying(false);
      return;
    }
    const intervalMs = speed === 1 ? 650 : speed === 3 ? 190 : 55;
    const timer = window.setTimeout(() => {
      setStepCursor((c) => Math.min(totalSteps, c + 1));
    }, intervalMs);
    return () => window.clearTimeout(timer);
  }, [isPlaying, stepCursor, totalSteps, speed, activeResult]);

  const runSingle = (algo: ColoringAlgorithm) => {
    const opts = { forbiddenColors };
    const res =
      algo === 'GREEDY'
        ? runGreedyColoring(graph, balancedSlots, opts)
        : algo === 'WELSH_POWELL'
          ? runWelshPowellColoring(graph, balancedSlots, opts)
          : runDsaturColoring(graph, balancedSlots, opts);
    setResults((prev) => ({ ...prev, [algo]: res }));
    setActiveAlgo(algo);
    setStepCursor(res.steps.length);
    setIsPlaying(false);
    notify(`${res.label} selesai: χ = ${res.colorsUsed} slot, ${res.conflicts} konflik.`, 'success');
  };

  const runCompareAll = () => {
    const opts = { forbiddenColors };
    const greedy = runGreedyColoring(graph, balancedSlots, opts);
    const wp = runWelshPowellColoring(graph, balancedSlots, opts);
    const dsatur = runDsaturColoring(graph, balancedSlots, opts);
    setResults({ GREEDY: greedy, WELSH_POWELL: wp, DSATUR: dsatur });
    // Highlight the best (fewest colors, tie-break DSATUR)
    const best = [dsatur, wp, greedy].sort((a, b) => a.colorsUsed - b.colorsUsed)[0];
    setActiveAlgo(best.algorithm);
    setStepCursor(best.steps.length);
    setIsPlaying(false);
    notify(
      `Perbandingan selesai! Greedy: ${greedy.colorsUsed}, Welsh-Powell: ${wp.colorsUsed}, DSATUR: ${dsatur.colorsUsed} warna.`,
      'info'
    );
  };

  // Partial color map based on stepCursor
  const displayedColorMap = useMemo(() => {
    if (!activeResult) return {};
    if (stepCursor >= totalSteps) return activeResult.colorMap;
    const map: Record<string, number> = {};
    for (let i = 0; i < stepCursor; i++) {
      const step = activeResult.steps[i];
      map[step.nodeId] = step.assignedColor;
    }
    return map;
  }, [activeResult, stepCursor, totalSteps]);

  const currentStep =
    activeResult && stepCursor > 0 && stepCursor <= totalSteps
      ? activeResult.steps[stepCursor - 1]
      : null;

  const slotLabelsByColor = useMemo(() => {
    const map: Record<number, string> = {};
    balancedSlots.forEach((slot, idx) => {
      map[idx] = `${DAY_SHORT_MAP[slot.day]} ${slot.label.slice(0, 5)}`;
    });
    return map;
  }, [balancedSlots]);

  const availableSemesters = useMemo(
    () => Array.from(new Set(scopedCourses.map((c) => c.semester))).sort((a, b) => a - b),
    [scopedCourses]
  );

  const visibleNodeIds = useMemo(() => {
    if (semFocus === 'ALL') return undefined;
    const sem = Number(semFocus);
    return new Set(scopedCourses.filter((c) => c.semester === sem).map((c) => c.id));
  }, [semFocus, scopedCourses]);

  const minColors = useMemo(() => {
    const vals = Object.values(results)
      .filter((r): r is ColoringResult => Boolean(r))
      .map((r) => r.colorsUsed);
    return vals.length > 0 ? Math.min(...vals) : null;
  }, [results]);

  const colorCounts = useMemo(() => {
    const counts = new Map<number, number>();
    for (const c of Object.values(displayedColorMap)) {
      counts.set(c, (counts.get(c) ?? 0) + 1);
    }
    return Array.from(counts.entries()).sort((a, b) => a[0] - b[0]);
  }, [displayedColorMap]);

  const handleApplyToCalendar = () => {
    if (!activeResult) return;
    applySlotAssignments(activeResult.slotAssignment);
    const scopeText =
      scope === 'combined'
        ? 'gabungan S1 Statistika & S1 Sains Data'
        : `${PROGRAM_META[activeProgram].name} (0 bentrok lintas prodi)`;
    notify(
      `Jadwal ${scopeText} hasil ${activeResult.label} (${activeResult.colorsUsed} slot) diterapkan ke Master Calendar!`,
      'success'
    );
  };

  return (
    <div className="space-y-4">
      {/* Controls Bar */}
      <div className="brutal-card p-4 space-y-3">
        <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs font-extrabold uppercase tracking-wider text-fg-muted mr-1">
              Periode:
            </span>
            {(
              [
                { id: 'GANJIL', label: 'Ganjil • 16 Mgg (1,3,5,7)' },
                { id: 'GENAP', label: 'Genap • 16 Mgg (2,4,6,8)' },
                { id: 'ALL', label: 'Semua (Terpisah)' },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setParity(opt.id)}
                className={`px-3 py-1.5 rounded-xl border-2 border-ink text-xs font-bold cursor-pointer ${
                  parity === opt.id
                    ? 'bg-ink text-white shadow-brutal-sm'
                    : 'bg-surface-subtle text-fg hover:bg-soft-cloud'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {(
              [
                { id: 'GREEDY', label: 'Greedy' },
                { id: 'WELSH_POWELL', label: 'Welsh-Powell' },
                { id: 'DSATUR', label: 'DSATUR' },
              ] as const
            ).map((algo) => (
              <button
                key={algo.id}
                type="button"
                onClick={() => runSingle(algo.id)}
                className={`brutal-btn px-3 py-1.5 text-xs ${
                  activeAlgo === algo.id ? 'bg-sunset-pop text-ink' : 'bg-white text-ink'
                }`}
              >
                {algo.label}
              </button>
            ))}
            <button
              type="button"
              onClick={runCompareAll}
              className="brutal-btn bg-cool-indigo text-white px-3.5 py-1.5 text-xs"
            >
              <Sparkles className="w-3.5 h-3.5" />
              Bandingkan Ketiganya
            </button>
          </div>
        </div>

        {/* Cross-program Scope Switcher */}
        <div className="pt-2.5 border-t-2 border-dashed border-neutral-200 dark:border-white/15 flex flex-wrap items-center justify-between gap-2 text-xs">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs font-extrabold uppercase tracking-wider text-fg-muted">
              Cakupan Prodi:
            </span>
            <button
              type="button"
              onClick={() => setScope('active')}
              className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full border-2 border-ink text-xs font-bold cursor-pointer ${
                scope === 'active' ? 'bg-cobalt-pulse text-white shadow-brutal-sm' : 'bg-white text-ink'
              }`}
            >
              <Lock className="w-3 h-3" />
              {PROGRAM_META[activeProgram].name} (Kunci {PROGRAM_META[otherProgram].shortName})
            </button>
            <button
              type="button"
              onClick={() => setScope('combined')}
              className={`px-3 py-1 rounded-full border-2 border-ink text-xs font-bold cursor-pointer ${
                scope === 'combined' ? 'bg-cobalt-pulse text-white shadow-brutal-sm' : 'bg-white text-ink'
              }`}
            >
              Gabungan 2 Prodi (STAT + SD)
            </button>
          </div>

          <span
            className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-xl border border-ink font-mono text-[10.5px] font-bold ${
              liveCrossConflicts.total === 0
                ? 'bg-sage-mist text-accent-fg'
                : 'bg-poppy-flame text-white'
            }`}
          >
            <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
            {scope === 'active'
              ? `${lockedConstraintNodeCount} sesi terikat slot dosen/ruang ${PROGRAM_META[otherProgram].shortName} • ${liveCrossConflicts.total} bentrok`
              : `${crossEdgeCount} sisi dosen/ruang lintas prodi • ${liveCrossConflicts.total} bentrok`}
          </span>
        </div>
      </div>

      {/* Comparison Metric Cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
        {(['GREEDY', 'WELSH_POWELL', 'DSATUR'] as ColoringAlgorithm[]).map((algo) => {
          const res = results[algo];
          const isSelected = activeAlgo === algo;
          const isWinner = res && minColors !== null && res.colorsUsed === minColors;
          return (
            <button
              key={algo}
              type="button"
              onClick={() => {
                if (res) {
                  setActiveAlgo(algo);
                  setStepCursor(res.steps.length);
                  setIsPlaying(false);
                }
              }}
              className={`text-left border-2 border-ink rounded-2xl p-4 transition-all cursor-pointer ${
                isSelected
                  ? 'bg-spring-field text-accent-fg shadow-brutal -translate-y-0.5 ring-2 ring-ink dark:ring-white/60'
                  : 'bg-surface text-fg shadow-brutal-sm hover:bg-soft-cloud'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="font-sans font-extrabold text-base">
                  {algo === 'GREEDY'
                    ? 'Sequential Greedy'
                    : algo === 'WELSH_POWELL'
                      ? 'Welsh-Powell'
                      : 'DSATUR'}
                </span>
                {isWinner && (
                  <span className="brutal-badge bg-ink text-sunset-pop text-[10px]">
                    <Trophy className="w-3 h-3" />
                    Terhemat
                  </span>
                )}
              </div>
              <p className={`text-[11px] font-serif mt-0.5 ${isSelected ? 'opacity-90' : 'text-fg-muted'}`}>
                {algo === 'GREEDY'
                  ? 'Urutan input, pilih warna terkecil bebas tetangga.'
                  : algo === 'WELSH_POWELL'
                    ? 'Urut derajat menurun, sapu independent set per warna.'
                    : 'Pilih saturasi warna tetangga tertinggi (dinamis).'}
              </p>

              {res && (
                <div className="mt-3 grid grid-cols-3 gap-2 font-mono text-ink">
                  <div className="bg-white/95 border border-ink rounded-xl p-2 text-center">
                    <div className="text-[10px] text-neutral-600 font-bold">Slot (χ)</div>
                    <div className="text-lg font-extrabold leading-tight">{res.colorsUsed}</div>
                  </div>
                  <div className="bg-white/95 border border-ink rounded-xl p-2 text-center">
                    <div className="text-[10px] text-neutral-600 font-bold">Konflik</div>
                    <div
                      className={`text-lg font-extrabold leading-tight ${
                        res.conflicts === 0 ? 'text-emerald-700' : 'text-poppy-flame'
                      }`}
                    >
                      {res.conflicts}
                    </div>
                  </div>
                  <div className="bg-white/95 border border-ink rounded-xl p-2 text-center">
                    <div className="text-[10px] text-neutral-600 font-bold">Waktu</div>
                    <div className="text-sm font-extrabold leading-tight pt-1">
                      {res.durationMs} ms
                    </div>
                  </div>
                </div>
              )}
            </button>
          );
        })}
      </div>

      {/* Interactive Visualizer + Playback */}
      <div className="brutal-card p-4 space-y-3">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-sans font-extrabold text-sm">
              Visualisasi Graf ({activeResult?.label})
            </span>
            <select
              className="brutal-input py-1 text-xs w-auto"
              value={semFocus}
              onChange={(e) => setSemFocus(e.target.value)}
              aria-label="Fokus semester pada graf"
            >
              <option value="ALL">Tampilkan Semua ({scopedCourses.length} simpul)</option>
              {availableSemesters.map((s) => (
                <option key={s} value={s}>
                  Fokus Semester {s}
                </option>
              ))}
            </select>
          </div>

          <button
            type="button"
            onClick={handleApplyToCalendar}
            disabled={!activeResult}
            className="brutal-btn bg-cobalt-pulse text-white px-4 py-2 text-xs sm:text-sm"
          >
            <CheckCircle2 className="w-4 h-4" />
            Terapkan {activeResult?.label} ke Master Calendar
          </button>
        </div>

        {/* Step-by-step Playback Controls */}
        <div className="bg-surface-subtle border-2 border-ink rounded-xl p-3 flex flex-col md:flex-row md:items-center gap-3">
          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => {
                setIsPlaying(false);
                setStepCursor(0);
              }}
              className="brutal-btn bg-white text-ink p-1.5 rounded-lg"
              title="Mulai dari awal"
            >
              <RotateCcw className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => {
                setIsPlaying(false);
                setStepCursor((c) => Math.max(0, c - 1));
              }}
              className="brutal-btn bg-white text-ink p-1.5 rounded-lg"
              title="Langkah sebelumnya"
            >
              <SkipBack className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => {
                if (stepCursor >= totalSteps) setStepCursor(0);
                setIsPlaying((p) => !p);
              }}
              className="brutal-btn bg-sunset-pop text-ink px-3 py-1.5 rounded-lg text-xs"
            >
              {isPlaying ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
              {isPlaying ? 'Jeda' : 'Animasi'}
            </button>
            <button
              type="button"
              onClick={() => {
                setIsPlaying(false);
                setStepCursor((c) => Math.min(totalSteps, c + 1));
              }}
              className="brutal-btn bg-white text-ink p-1.5 rounded-lg"
              title="Langkah berikutnya"
            >
              <SkipForward className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => {
                setIsPlaying(false);
                setStepCursor(totalSteps);
              }}
              className="brutal-btn bg-white text-ink p-1.5 rounded-lg"
              title="Lompat ke selesai"
            >
              <FastForward className="w-3.5 h-3.5" />
            </button>
          </div>

          <div className="flex-1 flex items-center gap-2.5 min-w-0">
            <input
              type="range"
              min={0}
              max={totalSteps}
              value={stepCursor}
              onChange={(e) => {
                setIsPlaying(false);
                setStepCursor(Number(e.target.value));
              }}
              className="flex-1 accent-cool-indigo dark:accent-sunset-pop cursor-pointer"
              aria-label="Slider langkah pewarnaan graf"
            />
            <span className="font-mono text-xs font-extrabold whitespace-nowrap">
              {stepCursor} / {totalSteps}
            </span>
          </div>

          <div className="flex items-center gap-1 shrink-0">
            {([1, 3, 10] as const).map((sp) => (
              <button
                key={sp}
                type="button"
                onClick={() => setSpeed(sp)}
                className={`px-2 py-1 rounded-lg border border-ink font-mono text-[10px] font-bold cursor-pointer ${
                  speed === sp ? 'bg-ink text-white' : 'bg-white text-ink'
                }`}
              >
                {sp}x
              </button>
            ))}
          </div>
        </div>

        {/* Active Step Explanation */}
        {currentStep && stepCursor < totalSteps && (
          <div className="bg-blue-haze text-accent-fg border-2 border-ink rounded-xl px-3.5 py-2.5 text-xs flex flex-wrap items-center gap-2">
            <span className="bg-ink text-white font-mono font-bold px-2 py-0.5 rounded">
              Step #{currentStep.stepIndex}
            </span>
            <span className="font-mono font-extrabold">{currentStep.nodeId}</span>
            <span className="opacity-95">{currentStep.reason}</span>
          </div>
        )}

        {/* SVG Graph */}
        <GraphVisualizer
          graph={graph}
          colorMap={displayedColorMap}
          activeNodeId={stepCursor < totalSteps ? currentStep?.nodeId : null}
          visibleNodeIds={visibleNodeIds}
          slotLabelsByColor={slotLabelsByColor}
          height={470}
          groupPrefix="SEM"
        />

        {/* Edge Legend */}
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-[11px] font-semibold text-fg/90 pt-1">
          <span className="font-mono font-bold uppercase text-fg-muted">Arti Sisi (E):</span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-5 h-0.5 bg-neutral-700 dark:bg-[#cbb29b] inline-block" />
            Wajib Semester Sama
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-5 h-0.5 border-t-2 border-dashed border-cool-indigo dark:border-sky-300 inline-block" />
            Pilihan RMK Sama
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-5 h-0.5 bg-sunset-pop inline-block" />
            Dosen Sama (paruh W1–8 / W9–16 sama)
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-5 h-0.5 border-t-2 border-dotted border-neutral-600 dark:border-[#b5977e] inline-block" />
            Ruang Sama
          </span>
        </div>

        {/* Slot Color Mapping Pills */}
        {colorCounts.length > 0 && (
          <div className="pt-2 border-t-2 border-dashed border-neutral-200 dark:border-white/15">
            <div className="font-mono text-[10px] font-bold uppercase tracking-wider text-fg-muted mb-1.5">
              Pemetaan Warna → Slot Waktu ({colorCounts.length} slot terpakai dari{' '}
              {balancedSlots.length} tersedia)
            </div>
            <div className="flex flex-wrap gap-1.5">
              {colorCounts.map(([colorIdx, count]) => (
                <span
                  key={colorIdx}
                  style={{ backgroundColor: getGraphColor(colorIdx) }}
                  className="inline-flex items-center gap-1 border border-ink rounded-lg px-2 py-0.5 font-mono text-[10px] font-bold text-ink"
                >
                  <span>C{colorIdx + 1}:</span>
                  <span>{slotLabelsByColor[colorIdx] ?? `Slot ${colorIdx + 1}`}</span>
                  <span className="bg-white/85 px-1 rounded text-[9px]">{count}</span>
                </span>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
