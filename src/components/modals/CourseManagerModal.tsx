import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Building2,
  CheckCircle2,
  Edit3,
  Plus,
  Search,
  Trash2,
  Users,
  X,
} from 'lucide-react';
import { findResourceClashesForSection } from '../../algorithms/graphModel';
import {
  ADJUNCT_LECTURERS,
  ALL_LECTURERS,
  canonicalizeLecturerName,
  findLecturerInfo,
  getEligibleCoursesForLecturer,
  getEligibleLecturersForCourse,
  LABORATORIUM_LIST,
  PERMANENT_LECTURERS,
} from '../../data/lecturers';
import { useScheduleStore } from '../../store/useScheduleStore';
import type {
  CourseCategory,
  CourseSection,
  SemesterHalf,
  SemesterNumber,
  StudyProgram,
} from '../../types/schedule';
import {
  DAY_SHORT_MAP,
  formatSectionLecturer,
  formatSemesterHalfShort,
  getSectionLecturers,
  PROGRAM_META,
  RMK_LIST,
  sectionMatchesLecturerQuery,
  YEAR_META,
} from '../../utils/constants';
import { getYearFromSemester } from '../../utils/ipsQuota';

interface CourseManagerModalProps {
  open: boolean;
  activeProgram: StudyProgram;
  onClose: () => void;
}

interface CourseFormState {
  id?: string;
  program: StudyProgram;
  courseCode: string;
  name: string;
  sks: number;
  semester: SemesterNumber;
  category: CourseCategory;
  rmk: string;
  lab: string;
  classLabel: string;
  lecturerHalf1: string;
  lecturerHalf2: string;
  room: string;
  slotId: string;
  isThesis: boolean;
  notes: string;
}

export const CourseManagerModal: React.FC<CourseManagerModalProps> = ({
  open,
  activeProgram,
  onClose,
}) => {
  const { state, slotMap, addCourse, updateCourse, deleteCourse, notify } = useScheduleStore();
  const [modalTab, setModalTab] = useState<'courses' | 'lecturers'>('courses');
  const [search, setSearch] = useState('');
  const [progFilter, setProgFilter] = useState<StudyProgram | 'ALL'>(activeProgram);
  const [semFilter, setSemFilter] = useState<string>('ALL');
  const [labFilter, setLabFilter] = useState<string>('ALL');
  const [editing, setEditing] = useState<boolean>(false);
  const [lecturerSearch, setLecturerSearch] = useState('');

  const makeEmptyForm = (program: StudyProgram): CourseFormState => ({
    program,
    courseCode: '',
    name: '',
    sks: 3,
    semester: program === 'SAINS_DATA' ? 6 : 1,
    category: 'Wajib',
    rmk: '',
    lab: LABORATORIUM_LIST[0]?.namaLab ?? '',
    classLabel: 'Kelas A',
    lecturerHalf1: '',
    lecturerHalf2: '',
    room: 'T-101',
    slotId: state.timeSlots[0]?.id ?? 'SEN-1',
    isThesis: false,
    notes: '',
  });

  const [form, setForm] = useState<CourseFormState>(() => makeEmptyForm(activeProgram));

  useEffect(() => {
    if (open) {
      setProgFilter(activeProgram);
      setEditing(false);
    }
  }, [open, activeProgram]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return state.courses
      .filter((c) => {
        if (progFilter !== 'ALL' && c.program !== progFilter) return false;
        if (semFilter !== 'ALL' && c.semester !== Number(semFilter)) return false;
        if (labFilter !== 'ALL' && c.lab !== labFilter) return false;
        if (!q) return true;
        return (
          c.courseCode.toLowerCase().includes(q) ||
          c.name.toLowerCase().includes(q) ||
          sectionMatchesLecturerQuery(c, q) ||
          c.room.toLowerCase().includes(q) ||
          (c.lab?.toLowerCase().includes(q) ?? false) ||
          (c.rmk?.toLowerCase().includes(q) ?? false)
        );
      })
      .sort(
        (a, b) =>
          a.program.localeCompare(b.program) ||
          a.semester - b.semester ||
          a.courseCode.localeCompare(b.courseCode) ||
          a.classLabel.localeCompare(b.classLabel)
      );
  }, [state.courses, progFilter, search, semFilter, labFilter]);

  const eligiblePoolForForm = useMemo(
    () => (editing && form.name.trim() ? getEligibleLecturersForCourse(form.program, form.name) : []),
    [editing, form.program, form.name]
  );

  const liveClashes = useMemo(() => {
    if (!editing || (!form.lecturerHalf1.trim() && !form.lecturerHalf2.trim() && !form.room.trim())) {
      return [];
    }
    const h1 = canonicalizeLecturerName(form.lecturerHalf1);
    const h2 = canonicalizeLecturerName(form.lecturerHalf2);
    return findResourceClashesForSection(
      {
        id: form.id,
        program: form.program,
        lecturer: formatSectionLecturer(h1 || h2, h1 ? h2 : undefined),
        lecturerHalf1: h1 || undefined,
        lecturerHalf2: h2 || undefined,
        room: form.room,
        slotId: form.slotId,
        semester: form.semester,
      },
      state.courses,
      state.timeSlots
    );
  }, [editing, form, state.courses, state.timeSlots]);

  const coursesByLecturer = useMemo(() => {
    const map = new Map<string, Array<{ course: CourseSection; half: SemesterHalf }>>();
    const push = (name: string, course: CourseSection, half: SemesterHalf) => {
      const key = canonicalizeLecturerName(name).toLowerCase();
      if (!key) return;
      const list = map.get(key) ?? [];
      list.push({ course, half });
      map.set(key, list);
    };
    for (const c of state.courses) {
      const lec = getSectionLecturers(c);
      if (lec.isTeamTeaching) {
        push(lec.half1, c, 'W1_W8');
        push(lec.half2, c, 'W9_W16');
      } else {
        push(lec.half1, c, 'FULL');
      }
    }
    return map;
  }, [state.courses]);

  if (!open) return null;

  const startCreate = () => {
    setForm(makeEmptyForm(activeProgram));
    setEditing(true);
    setModalTab('courses');
  };

  const startEdit = (course: CourseSection) => {
    const lec = getSectionLecturers(course);
    setForm({
      id: course.id,
      program: course.program,
      courseCode: course.courseCode,
      name: course.name,
      sks: course.sks,
      semester: course.semester,
      category: course.category,
      rmk: course.rmk ?? '',
      lab: course.lab ?? '',
      classLabel: course.classLabel,
      lecturerHalf1: lec.half1,
      lecturerHalf2: lec.isTeamTeaching ? lec.half2 : '',
      room: course.room,
      slotId: course.slotId,
      isThesis: Boolean(course.isThesis),
      notes: course.notes ?? '',
    });
    setEditing(true);
    setModalTab('courses');
  };

  const handleLecturerInput = (half: 1 | 2, value: string) => {
    const match = findLecturerInfo(value);
    setForm((prev) => ({
      ...prev,
      ...(half === 1 ? { lecturerHalf1: value } : { lecturerHalf2: value }),
      lab: match && !match.isAdjunct && half === 1 ? match.namaLab : prev.lab,
    }));
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.courseCode.trim() || !form.name.trim()) {
      notify('Kode MK dan Nama Mata Kuliah wajib diisi.', 'warning');
      return;
    }

    const lecturerClash = liveClashes.find((c) => c.sameLecturer);
    if (lecturerClash) {
      const scopeTag = lecturerClash.lecturerOverlapScope
        ? ` (${formatSemesterHalfShort(lecturerClash.lecturerOverlapScope)})`
        : '';
      notify(
        `Bentrok dosen${scopeTag} dengan ${lecturerClash.section.courseCode} (${PROGRAM_META[lecturerClash.section.program].shortName}) di slot ini! Pilih slot waktu lain atau jalankan Graph Coloring.`,
        'warning'
      );
      return;
    }

    const h1 = canonicalizeLecturerName(form.lecturerHalf1) || 'Tim Dosen Statistika ITS';
    const h2Raw = canonicalizeLecturerName(form.lecturerHalf2);
    const h2 = h2Raw && h2Raw.toLowerCase() !== h1.toLowerCase() ? h2Raw : undefined;

    const payload = {
      program: form.program,
      courseCode: form.courseCode.trim().toUpperCase(),
      name: form.name.trim(),
      sks: Math.max(1, Math.min(8, Number(form.sks) || 2)),
      semester: form.semester,
      year: getYearFromSemester(form.semester),
      category: form.category,
      rmk: form.category === 'Pilihan' ? form.rmk || RMK_LIST[0] : undefined,
      lab: form.lab.trim() || undefined,
      classLabel: form.classLabel.trim() || 'Kelas Tunggal',
      lecturer: formatSectionLecturer(h1, h2),
      lecturerHalf1: h1,
      lecturerHalf2: h2,
      room: form.room.trim() || 'T-101',
      slotId: form.slotId,
      isThesis: form.isThesis,
      notes: form.notes.trim() || undefined,
    };

    if (form.id) {
      updateCourse({ ...payload, id: form.id });
      notify(`Sesi ${payload.courseCode} (${payload.classLabel}) diperbarui.`, 'success');
    } else {
      addCourse(payload);
      notify(`Sesi ${payload.courseCode} (${payload.classLabel}) ditambahkan.`, 'success');
    }
    setEditing(false);
  };

  const lq = lecturerSearch.trim().toLowerCase();

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-5 bg-ink/60 backdrop-blur-[2px]">
      <div className="brutal-card animate-modal-pop w-full max-w-5xl max-h-[90vh] flex flex-col overflow-hidden bg-canvas">
        {/* Header */}
        <div className="bg-cool-indigo text-white px-5 py-4 border-b-2 border-ink flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="font-sans font-extrabold text-lg sm:text-xl leading-tight">
              Katalog Mata Kuliah, Dosen &amp; Lab
            </h2>
            <p className="font-mono text-xs text-white/85 mt-0.5">
              {state.courses.length} sesi total • {ALL_LECTURERS.length} dosen (
              {PERMANENT_LECTURERS.length} tetap + {ADJUNCT_LECTURERS.length} adjunct) •{' '}
              {LABORATORIUM_LIST.length} lab • 16 mgg/sem (W1–8 &amp; W9–16)
            </p>
          </div>
          <div className="flex items-center gap-2">
            {!editing && (
              <button
                type="button"
                onClick={startCreate}
                className="brutal-btn bg-sunset-pop text-ink px-3.5 py-2 text-xs sm:text-sm"
              >
                <Plus className="w-4 h-4" />
                Tambah Sesi
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              aria-label="Tutup modal katalog"
              className="brutal-btn bg-white text-ink p-2"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Sub-tabs */}
        {!editing && (
          <div className="grid grid-cols-2 border-b-2 border-ink bg-surface">
            <button
              type="button"
              onClick={() => setModalTab('courses')}
              className={`py-2.5 px-4 text-xs sm:text-sm font-extrabold border-r border-ink cursor-pointer inline-flex items-center justify-center gap-2 ${
                modalTab === 'courses'
                  ? 'bg-spring-field text-accent-fg'
                  : 'text-fg-muted hover:bg-soft-cloud'
              }`}
            >
              <Building2 className="w-4 h-4" />
              Katalog Mata Kuliah ({state.courses.length} sesi)
            </button>
            <button
              type="button"
              onClick={() => setModalTab('lecturers')}
              className={`py-2.5 px-4 text-xs sm:text-sm font-extrabold cursor-pointer inline-flex items-center justify-center gap-2 ${
                modalTab === 'lecturers'
                  ? 'bg-spring-field text-accent-fg'
                  : 'text-fg-muted hover:bg-soft-cloud'
              }`}
            >
              <Users className="w-4 h-4" />
              Daftar Dosen &amp; Lab ({ALL_LECTURERS.length})
            </button>
          </div>
        )}

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-5">
          {editing ? (
            <form onSubmit={handleSubmit} className="brutal-card p-5 space-y-4">
              <div className="flex items-center justify-between border-b-2 border-ink pb-3">
                <h3 className="font-sans font-extrabold text-base">
                  {form.id ? `Edit Sesi: ${form.id}` : 'Tambah Sesi Mata Kuliah Baru'}
                </h3>
                <button
                  type="button"
                  onClick={() => setEditing(false)}
                  className="text-xs font-bold underline cursor-pointer"
                >
                  ← Kembali ke Daftar
                </button>
              </div>

              {liveClashes.length > 0 && (
                <div className="bg-poppy-flame text-white border-2 border-ink rounded-xl p-3 text-xs space-y-1">
                  <div className="font-extrabold flex items-center gap-1.5">
                    <AlertTriangle className="w-4 h-4 shrink-0" />
                    Deteksi Bentrok pada Slot {form.slotId} (Semester{' '}
                    {form.semester % 2 === 1 ? 'Ganjil' : 'Genap'}):
                  </div>
                  <ul className="font-mono text-[11px] pl-5 list-disc">
                    {liveClashes.map((cl) => (
                      <li key={cl.section.id}>
                        {cl.sameLecturer
                          ? `DOSEN SAMA${cl.lecturerOverlapScope ? ` (${formatSemesterHalfShort(cl.lecturerOverlapScope)})` : ''}`
                          : ''}
                        {cl.sameLecturer && cl.sameRoom ? ' & ' : ''}
                        {cl.sameRoom ? 'RUANG SAMA' : ''} dengan{' '}
                        <strong>
                          {cl.section.courseCode} {cl.section.name}
                        </strong>{' '}
                        [{PROGRAM_META[cl.section.program].shortName}]
                        {cl.isCrossProgram ? ' (LINTAS PRODI!)' : ''}
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
                <div>
                  <label className="block text-xs font-bold mb-1">Program Studi *</label>
                  <select
                    className="brutal-input font-semibold"
                    value={form.program}
                    onChange={(e) =>
                      setForm({ ...form, program: e.target.value as StudyProgram })
                    }
                  >
                    <option value="STATISTIKA">S1 Statistika</option>
                    <option value="SAINS_DATA">S1 Sains Data</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-bold mb-1">Kode MK *</label>
                  <input
                    className="brutal-input font-mono"
                    placeholder={form.program === 'SAINS_DATA' ? 'SD234601' : 'SS234101'}
                    value={form.courseCode}
                    onChange={(e) => setForm({ ...form, courseCode: e.target.value })}
                    required
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold mb-1">Nama Mata Kuliah *</label>
                  <input
                    className="brutal-input"
                    placeholder="Deep Learning / Pemrograman Komputer"
                    value={form.name}
                    onChange={(e) => setForm({ ...form, name: e.target.value })}
                    required
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold mb-1">Semester (1–8)</label>
                  <select
                    className="brutal-input"
                    value={form.semester}
                    onChange={(e) =>
                      setForm({ ...form, semester: Number(e.target.value) as SemesterNumber })
                    }
                  >
                    {[1, 2, 3, 4, 5, 6, 7, 8].map((s) => (
                      <option key={s} value={s}>
                        Semester {s} (Tahun {getYearFromSemester(s as SemesterNumber)})
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-bold mb-1">SKS</label>
                  <input
                    type="number"
                    min={1}
                    max={8}
                    className="brutal-input font-mono"
                    value={form.sks}
                    onChange={(e) => setForm({ ...form, sks: Number(e.target.value) })}
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold mb-1">Kategori</label>
                  <select
                    className="brutal-input"
                    value={form.category}
                    onChange={(e) =>
                      setForm({ ...form, category: e.target.value as CourseCategory })
                    }
                  >
                    <option value="Wajib">Wajib</option>
                    <option value="Wajib Universitas">Wajib Universitas</option>
                    <option value="Pilihan">Pilihan</option>
                    <option value="Agama">Agama</option>
                  </select>
                </div>

                <div className="sm:col-span-2 lg:col-span-3 grid grid-cols-1 md:grid-cols-2 gap-3 bg-surface-subtle border-2 border-ink rounded-xl p-3">
                  <div>
                    <label className="block text-xs font-bold mb-1">
                      Dosen Paruh 1 — Minggu 1–8 (W1–W8)
                    </label>
                    <input
                      list="its-lecturers-datalist"
                      className="brutal-input text-xs"
                      placeholder="Ketik atau pilih dosen W1–8..."
                      value={form.lecturerHalf1}
                      onChange={(e) => handleLecturerInput(1, e.target.value)}
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold mb-1">
                      Dosen Paruh 2 — Minggu 9–16 (opsional)
                    </label>
                    <input
                      list="its-lecturers-datalist"
                      className="brutal-input text-xs"
                      placeholder="Kosongkan jika 1 dosen penuh W1–16..."
                      value={form.lecturerHalf2}
                      onChange={(e) => handleLecturerInput(2, e.target.value)}
                    />
                  </div>
                  <datalist id="its-lecturers-datalist">
                    {ALL_LECTURERS.map((lec) => (
                      <option key={lec.nama} value={lec.nama}>
                        {lec.shortLab} ({lec.peranLab})
                      </option>
                    ))}
                  </datalist>
                  <p className="md:col-span-2 text-[10.5px] font-serif text-fg-muted">
                    Umumnya 1 dosen mengajar 8 minggu (total 2 dosen untuk 16 minggu). Konflik graf
                    hanya muncul jika dosen yang sama mengajar di <strong className="text-fg">paruh yang sama</strong>{' '}
                    (W1–8 vs W1–8 atau W9–16 vs W9–16).
                  </p>
                  {eligiblePoolForForm.length > 0 && (
                    <div className="md:col-span-2 pt-2 border-t border-dashed border-ink/40 dark:border-white/20 space-y-1.5">
                      <div className="font-mono text-[10px] font-extrabold uppercase tracking-wider text-cool-indigo dark:text-sky-300">
                        Pool Dosen Pengampu Resmi MK Ini ({eligiblePoolForForm.length} dosen) — klik
                        untuk pasang:
                      </div>
                      <div className="flex flex-wrap gap-1.5">
                        {eligiblePoolForForm.map((name) => {
                          const isH1 =
                            canonicalizeLecturerName(form.lecturerHalf1).toLowerCase() ===
                            name.toLowerCase();
                          const isH2 =
                            canonicalizeLecturerName(form.lecturerHalf2).toLowerCase() ===
                            name.toLowerCase();
                          return (
                            <div
                              key={name}
                              className={`inline-flex items-center gap-1 rounded-lg border border-ink px-2 py-0.5 text-[10.5px] ${
                                isH1 || isH2
                                  ? 'bg-spring-field text-accent-fg font-bold'
                                  : 'bg-surface text-fg'
                              }`}
                            >
                              <span>{name}</span>
                              <button
                                type="button"
                                onClick={() => handleLecturerInput(1, name)}
                                className={`font-mono text-[9px] font-extrabold px-1 rounded border border-ink cursor-pointer ${
                                  isH1
                                    ? 'bg-ink text-white'
                                    : 'bg-blue-haze text-accent-fg hover:bg-sunset-pop hover:text-ink'
                                }`}
                                title="Set sebagai Dosen W1–8"
                              >
                                W1–8
                              </button>
                              <button
                                type="button"
                                onClick={() => handleLecturerInput(2, name)}
                                className={`font-mono text-[9px] font-extrabold px-1 rounded border border-ink cursor-pointer ${
                                  isH2
                                    ? 'bg-ink text-white'
                                    : 'bg-sage-mist text-accent-fg hover:bg-sunset-pop hover:text-ink'
                                }`}
                                title="Set sebagai Dosen W9–16"
                              >
                                W9–16
                              </button>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  )}
                </div>

                <div>
                  <label className="block text-xs font-bold mb-1">Laboratorium</label>
                  <select
                    className="brutal-input text-xs"
                    value={form.lab}
                    onChange={(e) => setForm({ ...form, lab: e.target.value })}
                  >
                    <option value="">-- Tidak spesifik / Lainnya --</option>
                    {LABORATORIUM_LIST.map((lab) => (
                      <option key={lab.namaLab} value={lab.namaLab}>
                        {lab.namaLab}
                      </option>
                    ))}
                    <option value="MK Dasar / TPB ITS">MK Dasar / TPB ITS</option>
                    <option value="MK Wajib Universitas ITS">MK Wajib Universitas ITS</option>
                    <option value="Departemen Statistika ITS">Departemen Statistika ITS</option>
                  </select>
                </div>

                {form.category === 'Pilihan' && (
                  <div className="sm:col-span-2 lg:col-span-3">
                    <label className="block text-xs font-bold mb-1">RMK</label>
                    <select
                      className="brutal-input"
                      value={form.rmk || RMK_LIST[0]}
                      onChange={(e) => setForm({ ...form, rmk: e.target.value })}
                    >
                      {RMK_LIST.map((r) => (
                        <option key={r} value={r}>
                          {r}
                        </option>
                      ))}
                    </select>
                  </div>
                )}

                <div>
                  <label className="block text-xs font-bold mb-1">Kelas</label>
                  <select
                    className="brutal-input"
                    value={form.classLabel}
                    onChange={(e) => setForm({ ...form, classLabel: e.target.value })}
                  >
                    <option value="Kelas A">Kelas A</option>
                    <option value="Kelas B">Kelas B</option>
                    <option value="Kelas C">Kelas C</option>
                    <option value="Kelas Tunggal">Kelas Tunggal</option>
                    <option value="Bimbingan">Bimbingan</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-bold mb-1">Ruangan</label>
                  <input
                    className="brutal-input"
                    placeholder="T-101 / Lab. Komstat & SD"
                    value={form.room}
                    onChange={(e) => setForm({ ...form, room: e.target.value })}
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold mb-1">Slot Waktu</label>
                  <select
                    className="brutal-input font-mono text-xs"
                    value={form.slotId}
                    onChange={(e) => setForm({ ...form, slotId: e.target.value })}
                  >
                    {state.timeSlots.map((slot) => (
                      <option key={slot.id} value={slot.id}>
                        {slot.day} • {slot.label} ({slot.id})
                      </option>
                    ))}
                  </select>
                </div>

                <div className="sm:col-span-2">
                  <label className="block text-xs font-bold mb-1">Catatan (opsional)</label>
                  <input
                    className="brutal-input"
                    placeholder="Keterangan tambahan..."
                    value={form.notes}
                    onChange={(e) => setForm({ ...form, notes: e.target.value })}
                  />
                </div>

                <div className="flex items-end pb-2">
                  <label className="inline-flex items-center gap-2 text-xs font-bold cursor-pointer">
                    <input
                      type="checkbox"
                      checked={form.isThesis}
                      onChange={(e) => setForm({ ...form, isThesis: e.target.checked })}
                      className="w-4 h-4 accent-cool-indigo"
                    />
                    Tandai sebagai TA / KP
                  </label>
                </div>
              </div>

              <div className="flex justify-end gap-2.5 pt-2">
                <button
                  type="button"
                  onClick={() => setEditing(false)}
                  className="brutal-btn bg-white text-ink px-4 py-2 text-sm"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  className="brutal-btn bg-cool-indigo text-white px-5 py-2 text-sm"
                >
                  {form.id ? 'Simpan Perubahan' : 'Tambahkan Sesi'}
                </button>
              </div>
            </form>
          ) : modalTab === 'courses' ? (
            <div className="space-y-4">
              {/* Filter bar */}
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2">
                <div className="lg:col-span-2 relative">
                  <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-fg-muted" />
                  <input
                    className="brutal-input pl-9 text-xs"
                    placeholder="Cari kode, nama MK, dosen, ruang, lab..."
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                  />
                </div>
                <select
                  className="brutal-input text-xs font-semibold"
                  value={progFilter}
                  onChange={(e) => setProgFilter(e.target.value as StudyProgram | 'ALL')}
                >
                  <option value="ALL">Semua Prodi (Gabungan)</option>
                  <option value="STATISTIKA">S1 Statistika</option>
                  <option value="SAINS_DATA">S1 Sains Data</option>
                </select>
                <select
                  className="brutal-input text-xs"
                  value={semFilter}
                  onChange={(e) => setSemFilter(e.target.value)}
                >
                  <option value="ALL">Semua Semester</option>
                  {[1, 2, 3, 4, 5, 6, 7, 8].map((s) => (
                    <option key={s} value={s}>
                      Semester {s}
                    </option>
                  ))}
                </select>
                <select
                  className="brutal-input text-xs"
                  value={labFilter}
                  onChange={(e) => setLabFilter(e.target.value)}
                >
                  <option value="ALL">Semua Lab</option>
                  {LABORATORIUM_LIST.map((lab) => (
                    <option key={lab.namaLab} value={lab.namaLab}>
                      {lab.shortName}
                    </option>
                  ))}
                </select>
              </div>

              <div className="text-xs font-mono font-semibold text-fg-muted">
                Menampilkan {filtered.length} dari {state.courses.length} sesi.
              </div>

              {/* List */}
              <div className="space-y-2">
                {filtered.map((course) => {
                  const slot = slotMap.get(course.slotId);
                  const ym = YEAR_META[course.year];
                  const pm = PROGRAM_META[course.program];
                  const lec = getSectionLecturers(course);
                  const poolCount = getEligibleLecturersForCourse(course.program, course.name).length;
                  return (
                    <div
                      key={course.id}
                      className="bg-surface text-fg border-2 border-ink rounded-xl px-3.5 py-2.5 shadow-brutal-sm flex flex-col sm:flex-row sm:items-center justify-between gap-2"
                    >
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span
                            className={`brutal-badge text-[9.5px] ${pm.softBgClass} text-accent-fg`}
                          >
                            {course.program === 'SAINS_DATA' ? 'SD' : 'STAT'}
                          </span>
                          <span
                            className={`brutal-badge text-[10px] ${ym.bgClass} text-accent-fg`}
                          >
                            Sem {course.semester}
                          </span>
                          <span className="font-mono text-xs font-bold">{course.courseCode}</span>
                          <span className="font-sans font-bold text-sm truncate">
                            {course.name}
                          </span>
                          <span className="brutal-badge text-[10px] bg-surface-subtle text-fg">
                            {course.classLabel}
                          </span>
                          <span className="brutal-badge text-[10px] bg-white text-ink">
                            {course.sks} SKS
                          </span>
                          {poolCount > 2 && (
                            <span
                              className="font-mono text-[9.5px] font-bold bg-surface-subtle border border-ink/40 px-1.5 py-0.5 rounded-full text-fg-muted"
                              title={`Tersedia ${poolCount} dosen pengampu resmi pada JSON untuk MK ini (klik Edit untuk mengganti).`}
                            >
                              Pool {poolCount} dosen
                            </span>
                          )}
                        </div>
                        <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-xs text-fg-muted font-mono">
                          <span>{slot ? `${slot.day}, ${slot.label}` : course.slotId}</span>
                          <span>• {course.room}</span>
                        </div>
                        <div className="mt-1 text-xs text-fg/90">
                          {lec.isTeamTeaching ? (
                            <div className="flex flex-wrap gap-x-3 gap-y-0.5">
                              <span>
                                <span className="font-mono text-[9.5px] font-extrabold bg-blue-haze text-accent-fg border border-ink px-1 rounded mr-1">
                                  W1–8
                                </span>
                                <span className="font-semibold">{lec.half1}</span>
                              </span>
                              <span>
                                <span className="font-mono text-[9.5px] font-extrabold bg-sage-mist text-accent-fg border border-ink px-1 rounded mr-1">
                                  W9–16
                                </span>
                                <span className="font-semibold">{lec.half2}</span>
                              </span>
                            </div>
                          ) : (
                            <span className="font-semibold">
                              {lec.half1}{' '}
                              <span className="font-mono text-[9.5px] font-normal text-fg-muted">
                                (W1–16)
                              </span>
                            </span>
                          )}
                        </div>
                        {course.lab && (
                          <div className="mt-0.5 text-[10.5px] font-semibold text-cool-indigo dark:text-sky-300">
                            {course.lab}
                          </div>
                        )}
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => startEdit(course)}
                          className="brutal-btn bg-blue-haze text-accent-fg px-2.5 py-1.5 text-xs"
                        >
                          <Edit3 className="w-3.5 h-3.5" />
                          Edit
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            deleteCourse(course.id);
                            notify(`Sesi ${course.id} dihapus.`, 'info');
                          }}
                          className="brutal-btn bg-white text-poppy-flame px-2 py-1.5 text-xs"
                          title="Hapus sesi"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  );
                })}
                {filtered.length === 0 && (
                  <div className="brutal-card p-8 text-center text-sm text-fg-muted">
                    Tidak ada sesi mata kuliah yang cocok dengan filter.
                  </div>
                )}
              </div>
            </div>
          ) : (
            /* LECTURERS & LABS DIRECTORY TAB */
            <div className="space-y-4">
              <div className="relative max-w-md">
                <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-fg-muted" />
                <input
                  className="brutal-input pl-9 text-xs"
                  placeholder="Cari nama dosen, lab, atau bidang keahlian..."
                  value={lecturerSearch}
                  onChange={(e) => setLecturerSearch(e.target.value)}
                />
              </div>

              {LABORATORIUM_LIST.map((lab) => {
                const matchingDosen = lab.dosen.filter((d) => {
                  if (!lq) return true;
                  return (
                    d.nama.toLowerCase().includes(lq) ||
                    lab.namaLab.toLowerCase().includes(lq) ||
                    (d.bidangKeahlian?.some((b) => b.toLowerCase().includes(lq)) ?? false)
                  );
                });
                if (matchingDosen.length === 0) return null;

                return (
                  <div key={lab.namaLab} className="brutal-card p-4 space-y-2.5">
                    <div className="flex flex-wrap items-start justify-between gap-2 border-b-2 border-ink pb-2">
                      <div>
                        <h3 className="font-sans font-extrabold text-sm sm:text-base">
                          {lab.namaLab}
                        </h3>
                        <p className="text-xs font-serif text-fg-muted">
                          Kepala Lab: <strong className="text-fg">{lab.kepalaLab ?? 'Belum terverifikasi (parsial)'}</strong>
                        </p>
                      </div>
                      <span className="brutal-badge bg-blue-haze text-accent-fg text-[10px]">
                        {lab.dosen.length} dosen • Ruang: {lab.roomName}
                      </span>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                      {matchingDosen.map((d) => {
                        const taught = coursesByLecturer.get(d.nama.toLowerCase()) ?? [];
                        const eligibleRefs = getEligibleCoursesForLecturer(d.nama);
                        const programs = new Set(taught.map((t) => t.course.program));
                        const isCross = programs.size >= 2;
                        const ganjilCount = taught.filter((t) => t.course.semester % 2 === 1).length;
                        const genapCount = taught.filter((t) => t.course.semester % 2 === 0).length;
                        return (
                          <div
                            key={d.nama}
                            className="bg-surface-subtle text-fg border border-ink rounded-xl p-2.5 text-xs space-y-1"
                          >
                            <div className="flex items-start justify-between gap-2">
                              <span className="font-sans font-bold leading-snug">{d.nama}</span>
                              {d.peranLab === 'Kepala Laboratorium' && (
                                <span className="bg-sunset-pop text-ink border border-ink rounded px-1.5 py-0.5 font-mono text-[9px] font-extrabold shrink-0">
                                  Ka.Lab
                                </span>
                              )}
                            </div>
                            <div className="flex flex-wrap items-center gap-1.5 font-mono text-[10px]">
                              <span className="bg-white text-ink border border-ink rounded px-1.5 py-0.5 font-bold">
                                {taught.length} jadwal (GJ:{ganjilCount} / GP:{genapCount})
                              </span>
                              {eligibleRefs.length > 0 && (
                                <span
                                  className="bg-blue-haze/80 text-accent-fg border border-ink rounded px-1.5 py-0.5 font-semibold"
                                  title={eligibleRefs
                                    .map((r) => `${r.program === 'SAINS_DATA' ? 'SD' : 'STAT'}: ${r.courseName}`)
                                    .join(', ')}
                                >
                                  {eligibleRefs.length} MK resmi S1
                                </span>
                              )}
                              {isCross && (
                                <span className="bg-sage-mist text-accent-fg border border-ink rounded px-1.5 py-0.5 font-bold inline-flex items-center gap-0.5">
                                  <CheckCircle2 className="w-2.5 h-2.5" />
                                  Lintas Prodi
                                </span>
                              )}
                            </div>
                            {taught.length > 0 && (
                              <div className="flex flex-wrap gap-1 pt-0.5">
                                {taught.map(({ course: t, half }) => {
                                  const sl = slotMap.get(t.slotId);
                                  const halfLabel = formatSemesterHalfShort(half);
                                  return (
                                    <span
                                      key={`${t.id}-${half}`}
                                      className={`font-mono text-[9px] border border-ink/50 rounded px-1 py-0.5 ${
                                        half === 'W1_W8'
                                          ? 'bg-blue-haze/75 text-accent-fg'
                                          : half === 'W9_W16'
                                            ? 'bg-sage-mist/80 text-accent-fg'
                                            : 'bg-white text-ink'
                                      }`}
                                      title={`${t.name} (${t.classLabel}) • Sem ${t.semester} • ${halfLabel} • ${sl?.day} ${sl?.label}`}
                                    >
                                      {t.program === 'SAINS_DATA' ? 'SD' : 'ST'}:{t.courseCode}{' '}
                                      {halfLabel} {sl ? `${DAY_SHORT_MAP[sl.day]}` : ''}
                                    </span>
                                  );
                                })}
                              </div>
                            )}
                            {d.bidangKeahlian && d.bidangKeahlian.length > 0 && (
                              <p className="text-[10px] font-serif italic text-fg-muted">
                                Keahlian: {d.bidangKeahlian.join(', ')}
                              </p>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  </div>
                );
              })}

              {/* Adjunct Professors */}
              {ADJUNCT_LECTURERS.some(
                (a) => !lq || a.nama.toLowerCase().includes(lq) || 'adjunct'.includes(lq)
              ) && (
                <div className="brutal-card p-4 space-y-2">
                  <h3 className="font-sans font-extrabold text-sm border-b-2 border-ink pb-1.5">
                    Adjunct Professor (Departemen Statistika ITS)
                  </h3>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-2 text-xs">
                    {ADJUNCT_LECTURERS.filter(
                      (a) => !lq || a.nama.toLowerCase().includes(lq) || 'adjunct'.includes(lq)
                    ).map((adj) => (
                      <div
                        key={adj.nama}
                        className="bg-spring-field/70 text-accent-fg border border-ink rounded-xl p-2.5 flex items-center justify-between gap-2"
                      >
                        <span className="font-bold">{adj.nama}</span>
                        <span className="font-mono text-[10px] bg-white text-ink border border-ink px-1.5 py-0.5 rounded">
                          {adj.peranLab}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
