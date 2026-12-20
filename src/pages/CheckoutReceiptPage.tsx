import React, { useEffect, useMemo, useRef, useState } from 'react';
import { toBlob, toPng } from 'html-to-image';
import {
  AlertTriangle,
  Copy,
  Download,
  Image as ImageIcon,
  MessageSquare,
  Palette,
  Shuffle,
  SlidersHorizontal,
} from 'lucide-react';
import { buildStudentConflictGraph } from '../algorithms/graphModel';
import { TimetableReceipt } from '../components/receipt/TimetableReceipt';
import { DATA_STATISTICS_QUOTES, getNextDataQuote } from '../data/quotes';
import { useScheduleStore } from '../store/useScheduleStore';
import type { DayOfWeek, ReceiptStyle, StudyProgram } from '../types/schedule';
import {
  DAYS_OF_WEEK,
  formatCurrentSemesterShort,
  formatTermDateRangeId,
  getSectionLecturers,
  getSemesterParity,
  getSemesterParityLabel,
  PROGRAM_META,
  SEMESTER_TOTAL_WEEKS,
} from '../utils/constants';
import {
  getMaxSksByIps,
  getMissingRetakeCourses,
  getStudentAssignedSections,
} from '../utils/ipsQuota';

interface CheckoutReceiptPageProps {
  activeProgram: StudyProgram;
  selectedStudentId: string | null;
  onSelectStudent: (id: string) => void;
  onBackToScheduler: () => void;
}

const STYLE_OPTIONS: Array<{
  id: ReceiptStyle;
  name: string;
  refTag: string;
  desc: string;
  swatch: string[];
}> = [
  {
    id: 'poppy',
    name: 'Poppy Timetable',
    refTag: 'Ref 3 • Zine',
    desc: 'Gaya nutrition-label / zine merah Poppy Flame, judul tebal uppercase, garis tipis.',
    swatch: ['#ca0021', '#fdfdfd', '#111111'],
  },
  {
    id: 'mono',
    name: 'Mono Arki Receipt',
    refTag: 'Ref 4 • Thermal',
    desc: 'Monokrom tinta hitam-putih tajam dengan bingkai ganda klasik & ringkasan struk.',
    swatch: ['#111111', '#ffffff', '#71717a'],
  },
  {
    id: 'editorial',
    name: 'Editorial Sheet',
    refTag: 'Ref 5 • Poster',
    desc: 'Header blok Cool Indigo, kolom hari di kiri, daftar ▸ & stempel verifikasi di kanan.',
    swatch: ['#2758a8', '#d6ead9', '#d4d67d'],
  },
];

export const CheckoutReceiptPage: React.FC<CheckoutReceiptPageProps> = ({
  activeProgram,
  selectedStudentId,
  onSelectStudent,
  onBackToScheduler,
}) => {
  const { state, slotMap, updateReceiptSettings, notify } = useScheduleStore();
  const receiptRef = useRef<HTMLDivElement>(null);
  const [exporting, setExporting] = useState(false);

  const programStudents = useMemo(
    () => state.students.filter((s) => s.program === activeProgram),
    [state.students, activeProgram]
  );

  const student = useMemo(() => {
    if (selectedStudentId) {
      const found = programStudents.find((s) => s.id === selectedStudentId);
      if (found) return found;
    }
    return programStudents[0];
  }, [programStudents, selectedStudentId]);

  useEffect(() => {
    if (student && student.id !== selectedStudentId) {
      onSelectStudent(student.id);
    }
  }, [student, selectedStudentId, onSelectStudent]);

  const sections = useMemo(
    () => (student ? getStudentAssignedSections(student, state.courses) : []),
    [student, state.courses]
  );

  const conflictCount = useMemo(
    () => buildStudentConflictGraph(sections, state.timeSlots).edges.length,
    [sections, state.timeSlots]
  );

  const missingRetakes = useMemo(
    () => (student ? getMissingRetakeCourses(student, state.courses) : []),
    [student, state.courses]
  );

  const settings = state.receiptSettings;
  const studentParity = student ? getSemesterParity(student.targetSemester) : 'GANJIL';
  const studentTerm = state.academicTerms[studentParity];
  const isDefaultTermLabel =
    settings.semesterLabel.trim() === '' ||
    settings.semesterLabel.trim() === state.academicTerms.GANJIL.label ||
    settings.semesterLabel.trim() === state.academicTerms.GENAP.label ||
    settings.semesterLabel.trim() === 'Ganjil 2026/2027' ||
    settings.semesterLabel.trim() === 'Genap 2026/2027';
  const effectiveSemesterLabel = isDefaultTermLabel ? studentTerm.label : settings.semesterLabel;
  const effectiveSettings = useMemo(
    () => ({ ...settings, semesterLabel: effectiveSemesterLabel }),
    [settings, effectiveSemesterLabel]
  );

  const rotateQuoteIfEnabled = () => {
    if (settings.autoRotateQuote) {
      updateReceiptSettings({ footerQuote: getNextDataQuote(settings.footerQuote) });
    }
  };

  const handleSelectStyle = (style: ReceiptStyle) => {
    if (settings.autoRotateQuote && style !== settings.style) {
      updateReceiptSettings({
        style,
        footerQuote: getNextDataQuote(settings.footerQuote),
      });
    } else {
      updateReceiptSettings({ style });
    }
  };

  const safeFilename = (raw: string) =>
    raw
      .trim()
      .replace(/[^a-zA-Z0-9_-]+/g, '_')
      .replace(/^_+|_+$/g, '') || 'Mahasiswa';

  const handleDownloadPng = async () => {
    if (!receiptRef.current || !student) return;
    setExporting(true);
    try {
      await document.fonts.ready;
      const dataUrl = await toPng(receiptRef.current, {
        pixelRatio: 3,
        cacheBust: true,
        backgroundColor: '#ffffff',
      });
      const link = document.createElement('a');
      link.download = `Jadwal_${safeFilename(student.nrp)}_${safeFilename(student.name)}.png`;
      link.href = dataUrl;
      link.click();
      rotateQuoteIfEnabled();
      notify(
        settings.autoRotateQuote
          ? `PNG HD 3x diunduh untuk ${student.name}! Quote diperbarui untuk receipt berikutnya.`
          : `PNG HD 3x berhasil diunduh untuk ${student.name}!`,
        'success'
      );
    } catch {
      notify('Gagal mengekspor PNG. Coba ulangi atau gunakan browser modern.', 'error');
    } finally {
      setExporting(false);
    }
  };

  const handleCopyImage = async () => {
    if (!receiptRef.current || !student) return;
    if (!navigator.clipboard || typeof ClipboardItem === 'undefined') {
      notify('Browser ini tidak mendukung Copy Image langsung. Gunakan Download PNG.', 'warning');
      return;
    }
    setExporting(true);
    try {
      await document.fonts.ready;
      const blob = await toBlob(receiptRef.current, {
        pixelRatio: 3,
        cacheBust: true,
        backgroundColor: '#ffffff',
      });
      if (!blob) throw new Error('Empty blob');
      await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })]);
      rotateQuoteIfEnabled();
      notify(
        settings.autoRotateQuote
          ? 'Gambar disalin ke clipboard! Quote diperbarui untuk receipt berikutnya.'
          : 'Gambar jadwal berhasil disalin ke clipboard!',
        'success'
      );
    } catch {
      notify('Gagal menyalin gambar ke clipboard (izin browser). Gunakan Download PNG.', 'warning');
    } finally {
      setExporting(false);
    }
  };

  const handleCopyWhatsApp = async () => {
    if (!student) return;
    const totalSks = sections.reduce((sum, s) => sum + s.sks, 0);
    const maxSks = getMaxSksByIps(student.ips);
    const retakeSet = new Set(student.retakeCourseCodes);

    const byDay = new Map<DayOfWeek, typeof sections>();
    for (const sec of sections) {
      const day = slotMap.get(sec.slotId)?.day ?? 'Senin';
      const list = byDay.get(day) ?? [];
      list.push(sec);
      byDay.set(day, list);
    }

    const lines: string[] = [
      `*JADWAL KULIAH — ${settings.headerTitle || 'S1 STATISTIKA ITS'}*`,
      `${effectiveSemesterLabel} (${formatTermDateRangeId(studentTerm)} • ${SEMESTER_TOTAL_WEEKS} Minggu)`,
      `Nama: *${student.name}*`,
      `NRP: \`${student.nrp}\``,
      `Semester: ${student.targetSemester} (${getSemesterParityLabel(studentParity)}, dari ${formatCurrentSemesterShort(student.currentSemester)}) | IPS: ${student.ips.toFixed(2)} | SKS: *${totalSks}/${maxSks}*`,
      `Status: ${conflictCount === 0 ? '✅ 0 Konflik' : `⚠️ ${conflictCount} Konflik`}`,
      '',
    ];

    for (const day of DAYS_OF_WEEK) {
      const items = byDay.get(day);
      if (!items || items.length === 0) continue;
      items.sort(
        (a, b) =>
          (slotMap.get(a.slotId)?.startMinutes ?? 0) - (slotMap.get(b.slotId)?.startMinutes ?? 0)
      );
      lines.push(`*${day.toUpperCase()}*`);
      for (const sec of items) {
        const slot = slotMap.get(sec.slotId);
        const tag = retakeSet.has(sec.courseCode) ? ' [WAJIB ULANG D]' : '';
        const lec = getSectionLecturers(sec);
        const lecPart = settings.showLecturer
          ? lec.isTeamTeaching
            ? ` | W1–8: ${lec.half1} / W9–16: ${lec.half2}`
            : ` | ${lec.half1}`
          : '';
        lines.push(
          `• ${slot?.label ?? sec.slotId} | ${sec.courseCode} ${sec.name}${tag} (${sec.classLabel}, ${sec.room}, ${sec.sks} SKS${lecPart})`
        );
      }
      lines.push('');
    }

    if (settings.footerQuote) {
      lines.push(`_${settings.footerQuote}_`);
    }

    try {
      await navigator.clipboard.writeText(lines.join('\n').trim());
      rotateQuoteIfEnabled();
      notify(
        settings.autoRotateQuote
          ? 'Ringkasan jadwal WhatsApp disalin! Quote diperbarui untuk receipt berikutnya.'
          : 'Ringkasan jadwal WhatsApp disalin ke clipboard!',
        'success'
      );
    } catch {
      notify('Gagal menyalin teks ke clipboard.', 'error');
    }
  };

  if (!student) {
    return (
      <div className="brutal-card p-8 text-center space-y-3">
        <p className="font-serif text-fg-muted">Belum ada data mahasiswa untuk dicetak.</p>
        <button
          type="button"
          onClick={onBackToScheduler}
          className="brutal-btn bg-cool-indigo text-white px-4 py-2 text-sm"
        >
          Buka Graph Scheduler
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div>
          <span className="brutal-badge bg-poppy-flame text-white text-[11px] uppercase tracking-wider mb-2">
            Export Struk • {PROGRAM_META[activeProgram].name}
          </span>
          <h1 className="font-sans font-black text-3xl sm:text-4xl tracking-tight leading-none">
            Checkout Receipt
          </h1>
          <p className="font-serif text-sm text-fg-muted mt-1.5">
            Pilih gaya timetable bergaya zine/struk, sesuaikan catatan, lalu unduh langsung sebagai
            PNG tajam untuk dibagikan ke mahasiswa.
          </p>
        </div>

        <button
          type="button"
          onClick={onBackToScheduler}
          className="brutal-btn bg-white text-ink px-4 py-2.5 text-xs sm:text-sm self-start md:self-auto"
        >
          ← Ubah Jadwal di Scheduler
        </button>
      </div>

      {missingRetakes.length > 0 && (
        <div className="bg-poppy-flame text-white border-2 border-ink rounded-2xl shadow-brutal p-3.5 flex flex-wrap items-center justify-between gap-3 text-xs sm:text-sm font-bold">
          <div className="flex items-center gap-2">
            <AlertTriangle className="w-5 h-5 shrink-0" />
            <span>
              Peringatan: {student.name} masih memiliki {missingRetakes.length} matkul wajib ulang
              (D) belum masuk jadwal ({missingRetakes.map((m) => m.courseCode).join(', ')}).
            </span>
          </div>
          <button
            type="button"
            onClick={onBackToScheduler}
            className="brutal-btn bg-white text-ink px-3 py-1.5 text-xs"
          >
            Lengkapi Sekarang
          </button>
        </div>
      )}

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
        {/* LEFT: Settings */}
        <div className="xl:col-span-5 space-y-4">
          {/* Student Picker */}
          <div className="brutal-card p-4 space-y-2.5">
            <label className="block font-sans font-extrabold text-sm">
              Pilih Mahasiswa ({PROGRAM_META[activeProgram].shortName})
            </label>
            <select
              className="brutal-input font-semibold"
              value={student.id}
              onChange={(e) => onSelectStudent(e.target.value)}
            >
              {programStudents.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name} — {s.nrp} ({formatCurrentSemesterShort(s.currentSemester)} → Sem{' '}
                  {s.targetSemester} {getSemesterParityLabel(getSemesterParity(s.targetSemester))},
                  IPS {s.ips.toFixed(2)})
                </option>
              ))}
            </select>
          </div>

          {/* 3 Receipt Styles */}
          <div className="brutal-card p-4 space-y-3">
            <div className="flex items-center gap-2">
              <Palette className="w-4 h-4 text-cool-indigo dark:text-sunset-pop" />
              <h2 className="font-sans font-extrabold text-sm">Gaya Timetable Receipt</h2>
            </div>
            <div className="space-y-2">
              {STYLE_OPTIONS.map((opt) => {
                const active = settings.style === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => handleSelectStyle(opt.id)}
                    className={`w-full text-left border-2 border-ink rounded-xl p-3 transition-all cursor-pointer ${
                      active
                        ? 'bg-spring-field text-accent-fg shadow-brutal-sm ring-2 ring-ink dark:ring-white/60'
                        : 'bg-surface-subtle text-fg hover:bg-soft-cloud'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-sans font-extrabold text-sm">{opt.name}</span>
                      <div className="flex items-center gap-1.5">
                        <span className="font-mono text-[10px] font-bold bg-white text-ink border border-ink px-1.5 py-0.5 rounded">
                          {opt.refTag}
                        </span>
                        <div className="flex -space-x-1">
                          {opt.swatch.map((hex) => (
                            <span
                              key={hex}
                              className="w-4 h-4 rounded-full border border-ink"
                              style={{ backgroundColor: hex }}
                            />
                          ))}
                        </div>
                      </div>
                    </div>
                    <p
                      className={`font-serif text-[11px] mt-1 ${
                        active ? 'opacity-90' : 'text-fg-muted'
                      }`}
                    >
                      {opt.desc}
                    </p>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Custom Copy */}
          <div className="brutal-card p-4 space-y-3">
            <div className="flex items-center gap-2">
              <SlidersHorizontal className="w-4 h-4 text-cool-indigo dark:text-sunset-pop" />
              <h2 className="font-sans font-extrabold text-sm">Kustomisasi Teks Receipt</h2>
            </div>

            <div className="space-y-2.5">
              <div>
                <label className="block text-[11px] font-bold mb-0.5">Judul Header</label>
                <input
                  className="brutal-input py-1.5 text-sm uppercase font-bold"
                  value={settings.headerTitle}
                  onChange={(e) => updateReceiptSettings({ headerTitle: e.target.value })}
                />
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <div>
                  <label className="block text-[11px] font-bold mb-0.5">Fakultas / Prodi</label>
                  <input
                    className="brutal-input py-1.5 text-xs"
                    value={settings.facultyLine}
                    onChange={(e) => updateReceiptSettings({ facultyLine: e.target.value })}
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold mb-0.5">Label Semester</label>
                  <input
                    className="brutal-input py-1.5 text-xs"
                    value={effectiveSemesterLabel}
                    onChange={(e) => updateReceiptSettings({ semesterLabel: e.target.value })}
                  />
                </div>
              </div>
              <div>
                <label className="block text-[11px] font-bold mb-0.5">Subtitle (Poppy style)</label>
                <input
                  className="brutal-input py-1.5 text-xs"
                  value={settings.subtitle}
                  onChange={(e) => updateReceiptSettings({ subtitle: e.target.value })}
                />
              </div>
              <div>
                <div className="flex items-center justify-between gap-2 mb-1">
                  <label className="text-[11px] font-bold">
                    Catatan Kaki / Kutipan ({DATA_STATISTICS_QUOTES.length} quote data &amp; statistik)
                  </label>
                  <button
                    type="button"
                    onClick={() =>
                      updateReceiptSettings({
                        footerQuote: getNextDataQuote(settings.footerQuote),
                      })
                    }
                    className="inline-flex items-center gap-1 font-mono text-[10px] font-bold bg-spring-field text-accent-fg border border-ink rounded-lg px-2 py-0.5 hover:bg-sunset-pop hover:text-ink transition-colors cursor-pointer"
                  >
                    <Shuffle className="w-3 h-3" />
                    Acak Quote
                  </button>
                </div>
                <textarea
                  rows={2}
                  className="brutal-input py-1.5 text-xs resize-none"
                  value={settings.footerQuote}
                  onChange={(e) => updateReceiptSettings({ footerQuote: e.target.value })}
                />
              </div>
              <div className="flex flex-col gap-2 pt-1 text-xs font-semibold">
                <label className="inline-flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={settings.autoRotateQuote}
                    onChange={(e) => updateReceiptSettings({ autoRotateQuote: e.target.checked })}
                    className="w-4 h-4 accent-cool-indigo"
                  />
                  Ganti quote otomatis saat ganti tema / ekspor
                </label>
                <div className="flex flex-wrap gap-4">
                  <label className="inline-flex items-center gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={settings.showLecturer}
                      onChange={(e) => updateReceiptSettings({ showLecturer: e.target.checked })}
                      className="w-4 h-4 accent-cool-indigo"
                    />
                    Tampilkan nama dosen
                  </label>
                  <label className="inline-flex items-center gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={settings.showBarcode}
                      onChange={(e) => updateReceiptSettings({ showBarcode: e.target.checked })}
                      className="w-4 h-4 accent-cool-indigo"
                    />
                    Tampilkan barcode NRP
                  </label>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* RIGHT: Export Bar + Preview Stage */}
        <div className="xl:col-span-7 space-y-4">
          <div className="brutal-card p-3.5 flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              disabled={exporting}
              onClick={handleDownloadPng}
              className="brutal-btn bg-poppy-flame text-white px-4 py-2.5 text-xs sm:text-sm flex-1 min-w-[180px]"
            >
              <Download className="w-4 h-4" />
              {exporting ? 'Merender PNG...' : 'Download PNG (HD 3x)'}
            </button>
            <button
              type="button"
              disabled={exporting}
              onClick={handleCopyImage}
              className="brutal-btn bg-cool-indigo text-white px-4 py-2.5 text-xs sm:text-sm"
            >
              <ImageIcon className="w-4 h-4" />
              Copy Image
            </button>
            <button
              type="button"
              onClick={handleCopyWhatsApp}
              className="brutal-btn bg-sage-mist text-accent-fg px-4 py-2.5 text-xs sm:text-sm"
            >
              <MessageSquare className="w-4 h-4" />
              <Copy className="w-3.5 h-3.5 -ml-1" />
              Salin Teks WA
            </button>
          </div>

          {/* Preview Canvas */}
          <div
            className="brutal-card p-5 sm:p-8 flex justify-center overflow-x-auto bg-[#e5e7eb] dark:bg-[#352216]"
            style={{
              backgroundImage: 'radial-gradient(var(--dot-color) 1.3px, transparent 1.3px)',
              backgroundSize: '18px 18px',
            }}
          >
            <div className="shadow-[8px_8px_0px_#111111] shrink-0">
              <TimetableReceipt
                receiptRef={receiptRef}
                student={student}
                sections={sections}
                slotMap={slotMap}
                conflictCount={conflictCount}
                settings={effectiveSettings}
                termConfig={studentTerm}
              />
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
