import React, { useEffect, useState } from 'react';
import { CalendarPlus, X } from 'lucide-react';
import { useScheduleStore } from '../../store/useScheduleStore';
import type { AcademicYear, SpecialEventCategory, StudyProgram } from '../../types/schedule';

interface SpecialEventModalProps {
  open: boolean;
  activeProgram: StudyProgram;
  defaultDate?: string;
  onClose: () => void;
}

export const SpecialEventModal: React.FC<SpecialEventModalProps> = ({
  open,
  activeProgram,
  defaultDate,
  onClose,
}) => {
  const { addSpecialEvent, notify } = useScheduleStore();
  const todayStr = new Date().toISOString().slice(0, 10);

  const [program, setProgram] = useState<StudyProgram | 'ALL'>(activeProgram);
  const [title, setTitle] = useState('');
  const [date, setDate] = useState(defaultDate || todayStr);
  const [startTime, setStartTime] = useState('09:00');
  const [endTime, setEndTime] = useState('11:00');
  const [category, setCategory] = useState<SpecialEventCategory>('SIDANG_TA');
  const [year, setYear] = useState<AcademicYear | 'ALL'>(4);
  const [room, setRoom] = useState('Ruang Sidang');
  const [notes, setNotes] = useState('');

  useEffect(() => {
    if (open) {
      setProgram(activeProgram);
      setTitle('');
      setDate(defaultDate || todayStr);
      setStartTime('09:00');
      setEndTime('11:00');
      setCategory('SIDANG_TA');
      setYear(4);
      setRoom('Ruang Sidang');
      setNotes('');
    }
  }, [open, activeProgram, defaultDate, todayStr]);

  if (!open) return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !date) {
      notify('Judul dan tanggal event wajib diisi.', 'warning');
      return;
    }
    addSpecialEvent({
      program,
      title: title.trim(),
      date,
      startTime,
      endTime,
      category,
      year,
      room: room.trim() || undefined,
      notes: notes.trim() || undefined,
    });
    notify(`Event "${title.trim()}" ditambahkan ke tanggal ${date}.`, 'success');
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-ink/60 backdrop-blur-[2px]">
      <div className="brutal-card animate-modal-pop w-full max-w-lg overflow-hidden">
        <div className="bg-poppy-flame text-white px-5 py-4 border-b-2 border-ink flex items-center justify-between">
          <div className="flex items-center gap-2">
            <CalendarPlus className="w-5 h-5" />
            <h2 className="font-sans font-extrabold text-lg">Tambah Event Tanggal Khusus</h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup modal event"
            className="brutal-btn bg-white text-ink p-1.5"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-5 space-y-3.5 bg-surface text-fg">
          <div>
            <label className="block text-xs font-bold mb-1">Judul Event *</label>
            <input
              className="brutal-input"
              placeholder="Mis. Sidang Final Project a.n. Budi"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              required
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-bold mb-1">Tanggal *</label>
              <input
                type="date"
                className="brutal-input font-mono text-xs"
                value={date}
                onChange={(e) => setDate(e.target.value)}
                required
              />
            </div>
            <div>
              <label className="block text-xs font-bold mb-1">Mulai</label>
              <input
                type="time"
                className="brutal-input font-mono text-xs"
                value={startTime}
                onChange={(e) => setStartTime(e.target.value)}
              />
            </div>
            <div>
              <label className="block text-xs font-bold mb-1">Selesai</label>
              <input
                type="time"
                className="brutal-input font-mono text-xs"
                value={endTime}
                onChange={(e) => setEndTime(e.target.value)}
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-bold mb-1">Program Studi</label>
              <select
                className="brutal-input text-xs"
                value={program}
                onChange={(e) => setProgram(e.target.value as StudyProgram | 'ALL')}
              >
                <option value="STATISTIKA">S1 Statistika</option>
                <option value="SAINS_DATA">S1 Sains Data</option>
                <option value="ALL">Kedua Prodi</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-bold mb-1">Kategori</label>
              <select
                className="brutal-input"
                value={category}
                onChange={(e) => setCategory(e.target.value as SpecialEventCategory)}
              >
                <option value="SIDANG_TA">Sidang TA / Proposal</option>
                <option value="UTS">UTS</option>
                <option value="UAS">UAS</option>
                <option value="SEMINAR">Seminar / Sosialisasi</option>
                <option value="LAINNYA">Lainnya</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-bold mb-1">Sasaran Tahun</label>
              <select
                className="brutal-input"
                value={year}
                onChange={(e) =>
                  setYear(e.target.value === 'ALL' ? 'ALL' : (Number(e.target.value) as AcademicYear))
                }
              >
                <option value="ALL">Semua Tahun</option>
                <option value={1}>Tahun 1</option>
                <option value={2}>Tahun 2</option>
                <option value={3}>Tahun 3</option>
                <option value={4}>Tahun 4 & TA</option>
              </select>
            </div>
          </div>

          <div>
            <label className="block text-xs font-bold mb-1">Ruangan</label>
            <input
              className="brutal-input"
              placeholder="Ruang Sidang / T-101"
              value={room}
              onChange={(e) => setRoom(e.target.value)}
            />
          </div>

          <div>
            <label className="block text-xs font-bold mb-1">Catatan</label>
            <textarea
              rows={2}
              className="brutal-input resize-none"
              placeholder="Detail penguji, peserta, atau perlengkapan..."
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
            />
          </div>

          <div className="flex justify-end gap-2.5 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="brutal-btn bg-white text-ink px-4 py-2 text-sm"
            >
              Batal
            </button>
            <button
              type="submit"
              className="brutal-btn bg-poppy-flame text-white px-5 py-2 text-sm"
            >
              Simpan Event
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
