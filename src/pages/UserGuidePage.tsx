import React, { useState } from 'react';
import {
  BookOpen,
  CalendarDays,
  CheckCircle2,
  Compass,
  Database,
  HelpCircle,
  Lightbulb,
  Network,
  Receipt,
  ShieldCheck,
  Sparkles,
  Users,
} from 'lucide-react';
import { SEMESTER_TOTAL_WEEKS } from '../utils/constants';

type GuideSectionId =
  | 'all'
  | 'sidebar'
  | 'calendar'
  | 'master'
  | 'student'
  | 'receipt'
  | 'data';

const SECTION_TABS: Array<{ id: GuideSectionId; label: string }> = [
  { id: 'all', label: 'Semua Panduan' },
  { id: 'sidebar', label: '1. Navigasi & Sidebar' },
  { id: 'calendar', label: '2. Master Calendar' },
  { id: 'master', label: '3. Jadwal Master' },
  { id: 'student', label: '4. Mode Mahasiswa' },
  { id: 'receipt', label: '5. Checkout Receipt' },
  { id: 'data', label: '6. Data & Aturan' },
];

interface StepItem {
  title: string;
  detail: string;
}

const QUICK_START_STEPS = [
  {
    num: '01',
    title: 'Pilih Prodi & Tema',
    desc: 'Pilih S1 Statistika atau S1 Sains Data di sidebar kiri. Atur tema Terang atau Gelap sesuai kenyamanan mata.',
    bgClass: 'bg-sage-mist',
    icon: <Compass className="w-5 h-5" />,
  },
  {
    num: '02',
    title: 'Pantau Master Calendar',
    desc: 'Lihat jadwal 16 minggu/semester, filter per tahun/RMK/lab, lalu klik tanggal apa saja untuk melihat detail harian.',
    bgClass: 'bg-blue-haze',
    icon: <CalendarDays className="w-5 h-5" />,
  },
  {
    num: '03',
    title: 'Susun di Graph Scheduler',
    desc: 'Gunakan sub-tab Jadwal Master (Graph Coloring) atau Mode Mahasiswa (KRS, BFS, Dijkstra, Independent Set).',
    bgClass: 'bg-blue-breeze',
    icon: <Network className="w-5 h-5" />,
  },
  {
    num: '04',
    title: 'Cetak Checkout Receipt',
    desc: 'Pilih gaya struk jadwal (Poppy, Mono, atau Editorial), kustomisasi teks, lalu unduh PNG HD 3x atau salin teks WA.',
    bgClass: 'bg-spring-field',
    icon: <Receipt className="w-5 h-5" />,
  },
];

const SIDEBAR_STEPS: StepItem[] = [
  {
    title: 'Berpindah Program Studi (Statistika ↔ Sains Data)',
    detail:
      'Gunakan tombol switcher "Statistika | Sains Data" di bagian atas sidebar, atau klik kartu logo "GrafKuliah" untuk membuka dialog pemilihan prodi beserta ringkasan jumlah MK dan dosen.',
  },
  {
    title: 'Memahami Menu Navigasi Utama & Sub-Tab',
    detail:
      'Sidebar memuat 4 halaman utama: Master Calendar, Graph Scheduler, Checkout Receipt, dan Panduan. Tepat di bawah Graph Scheduler terdapat 2 sub-tab langsung — "Jadwal Master" dan "Mode Mahasiswa" — agar Anda bisa berpindah mode kapan saja dari halaman mana pun.',
  },
  {
    title: 'Membaca Kartu Statistik & Status Lintas Prodi',
    detail:
      'Kotak statistik di tengah sidebar menampilkan jumlah MK unik, total sesi kelas, jumlah profil mahasiswa pada prodi aktif, serta indikator "Lintas Prodi: 0 Bentrok" yang memantau bentrok dosen dan ruang antara Statistika & Sains Data.',
  },
  {
    title: 'Mengganti Mode Warna (Terang / Gelap)',
    detail:
      'Klik tombol "Terang" atau "Gelap" di sidebar (atau ikon matahari/bulan di header mobile). Preferensi tema otomatis tersimpan di browser Anda.',
  },
];

const CALENDAR_STEPS: StepItem[] = [
  {
    title: 'Pilih Periode Semester & Tanggal Mulai W1',
    detail:
      'Di panel filter atas, pilih "Ganjil (1, 3, 5, 7)", "Genap (2, 4, 6, 8)", atau "Ganjil & Genap". Anda dapat mengubah tanggal "Mulai W1" untuk menggeser rentang 16 minggu aktif (W1–W8 Paruh 1 + UTS, W9–W16 Paruh 2 + UAS), serta klik kotak W1–W16 untuk langsung melompat ke bulan terkait.',
  },
  {
    title: 'Gunakan Slicer Tahun, RMK/Lab, dan Pencarian',
    detail:
      'Mode "Semua Tahun (Ringkas)" menampilkan jumlah matkul per hari secara ringkas. Klik "Tahun 1", "Tahun 2", "Tahun 3", "Tahun 4 & TA", pilih RMK/Lab, atau ketik kata kunci (kode MK, nama matkul, dosen, ruang) untuk menampilkan detail sesi langsung di setiap kotak tanggal.',
  },
  {
    title: 'Klik Tanggal untuk Melihat Floating Box Detail Hari',
    detail:
      'Klik tanggal mana saja pada kalender untuk membuka floating box di tengah layar. Di dalamnya Anda dapat memfilter ulang per tahun (klik chip T1–T4 atau dropdown), filter ruangan, mencari dosen/MK, melihat dosen yang aktif pada paruh minggu tersebut (W1–8 AKTIF atau W9–16 AKTIF), lalu tutup dengan tombol "Tutup", klik area luar, atau tekan tombol Esc.',
  },
  {
    title: 'Tambahkan Event Tanggal Khusus',
    detail:
      'Klik "+ Event Khusus" di pojok kanan atas halaman (atau "+ Event" di dalam detail hari) untuk mencatat Sidang TA, UTS, UAS, Seminar, atau agenda lainnya beserta jam, ruangan, dan catatan.',
  },
];

const MASTER_SCHEDULER_STEPS: StepItem[] = [
  {
    title: 'Buka Sub-Tab "Jadwal Master" di Sidebar',
    detail:
      'Klik sub-tab "Jadwal Master" tepat di bawah "Graph Scheduler" di sidebar kiri untuk masuk ke engine Graph Coloring jadwal departemen.',
  },
  {
    title: 'Pilih Periode & Cakupan Prodi',
    detail:
      'Pilih periode (Ganjil/Genap/Semua) lalu tentukan Cakupan Prodi: pilih mode "Kunci prodi lain" bila hanya ingin menyusun ulang prodi aktif tanpa mengganggu jadwal prodi sebelah (tetap 0 bentrok lintas prodi), atau "Gabungan 2 Prodi (STAT + SD)" untuk menyusun keduanya sekaligus.',
  },
  {
    title: 'Jalankan & Bandingkan 3 Algoritma Graph Coloring',
    detail:
      'Klik "Greedy", "Welsh-Powell", "DSATUR", atau tekan "Bandingkan Ketiganya". Kartu perbandingan akan menandai algoritma dengan penggunaan slot waktu (χ) paling hemat, jumlah konflik, dan waktu komputasi.',
  },
  {
    title: 'Inspeksi Graf & Jalankan Animasi Pewarnaan',
    detail:
      'Arahkan kursor atau klik simpul (lingkaran) pada graf untuk melihat detail MK, dosen W1–8 & W9–16, ruang, dan alasan sisi konflik. Gunakan tombol "Animasi", slider, dan kecepatan (1x/3x/10x) untuk melihat urutan pewarnaan langkah demi langkah, atau filter "Fokus Semester" agar graf lebih ringkas.',
  },
  {
    title: 'Terapkan Hasil ke Master Calendar',
    detail:
      'Setelah memilih algoritma yang diinginkan (klik kartu algoritmanya), tekan tombol "Terapkan ... ke Master Calendar" untuk memperbarui slot waktu jadwal utama.',
  },
];

const STUDENT_SCHEDULER_STEPS: StepItem[] = [
  {
    title: 'Buka Sub-Tab "Mode Mahasiswa" di Sidebar',
    detail:
      'Klik sub-tab "Mode Mahasiswa" di bawah "Graph Scheduler" pada sidebar kiri.',
  },
  {
    title: 'Pilih atau Buat Profil Mahasiswa',
    detail:
      'Pilih nama mahasiswa pada daftar di bagian atas (bisa difilter "Masuk Ganjil" atau "Masuk Genap"), atau klik "+ Mahasiswa Baru" untuk membuat profil baru lengkap dengan Nama, NRP, IPS, dan Semester Saat Ini.',
  },
  {
    title: 'Atur Semester Saat Ini & IPS Terakhir',
    detail:
      'Ubah "Semester Saat Ini" (sistem otomatis menetapkan target semester berikutnya beserta paritas Ganjil/Genap) dan isi "IPS Terakhir" (atau klik preset 2.85 / 3.25 / 3.78). Kuota SKS dan izin "Ambil Atas" akan dihitung otomatis.',
  },
  {
    title: 'Tandai Mata Kuliah Wajib Mengulang (Nilai D)',
    detail:
      'Jika mahasiswa memiliki nilai D pada semester sebelumnya, klik "+ Tandai MK" di panel "Wajib Mengulang (Nilai D)" dan centang mata kuliah terkait. Klik "Auto-Masukkan Matkul Ulang (D)" agar sistem memasukkannya secara otomatis dengan prioritas utama.',
  },
  {
    title: 'Ambil Kelas dari Katalog Pemilih Mata Kuliah',
    detail:
      'Di panel kanan atas, cari atau filter mata kuliah lalu klik "+ Ambil". Jika sudah mengambil kelas lain dari MK yang sama, klik "Pindah Kelas". Jika bentrok jam, klik "Cari Solusi BFS" untuk mencari perpindahan kelas paralel dengan jumlah swap paling sedikit.',
  },
  {
    title: 'Optimasi KRS via BFS, Dijkstra, & Independent Set',
    detail:
      'Gunakan 3 tab analisis di kanan bawah: (1) "BFS Inspector" untuk Minimum-Swap kelas paralel & cek graf bipartite/komponen; (2) "Dijkstra Optimizer" untuk meminimalkan jeda kosong, jam pagi 07:30, beban harian, atau jumlah hari aktif lalu klik "Terapkan Rekomendasi Dijkstra"; (3) "Independent Set" dengan mengaktifkan "Auto-Select (Independent Set)", mencentang kandidat MK, lalu klik "Hitung Kombinasi SKS Maksimal".',
  },
];

const RECEIPT_STEPS: StepItem[] = [
  {
    title: 'Masuk ke Checkout Receipt',
    detail:
      'Klik tombol "Simpan & Buka Checkout Receipt" dari bagian bawah jadwal mahasiswa, atau langsung klik tab "Checkout Receipt" di sidebar.',
  },
  {
    title: 'Pilih Mahasiswa & Gaya Timetable',
    detail:
      'Pilih profil mahasiswa, lalu pilih 1 dari 3 gaya desain: "Poppy Timetable" (gaya zine merah), "Mono Arki Receipt" (monokrom thermal klasik), atau "Editorial Sheet" (poster jadwal biru indigo).',
  },
  {
    title: 'Kustomisasi Teks, Kutipan & Opsi Tampilan',
    detail:
      'Sesuaikan Judul Header, Fakultas/Prodi, Label Semester, Subtitle, atau klik "Acak Quote" untuk mengganti kutipan data & statistik. Centang/hapus centang "Tampilkan nama dosen" dan "Tampilkan barcode NRP" sesuai kebutuhan.',
  },
  {
    title: 'Unduh PNG HD atau Bagikan ke WhatsApp',
    detail:
      'Klik "Download PNG (HD 3x)" untuk menyimpan gambar tajam beresolusi tinggi, "Copy Image" untuk menyalin gambar langsung ke clipboard, atau "Salin Teks WA" untuk menyalin ringkasan jadwal siap kirim ke WhatsApp.',
  },
];

const DATA_STEPS: StepItem[] = [
  {
    title: 'Kelola Katalog Mata Kuliah, Dosen & Laboratorium',
    detail:
      'Klik "Kelola Matkul & Dosen" di sidebar (atau "Kelola Matkul" di Master Calendar). Anda dapat menambah sesi baru, mengedit dosen Paruh 1 (W1–8) & Paruh 2 (W9–16) dengan deteksi bentrok live, memilih dari pool dosen pengampu resmi, serta menelusuri tab "Daftar Dosen & Lab".',
  },
  {
    title: 'Backup & Pindah Perangkat (Export / Import JSON)',
    detail:
      'Semua perubahan tersimpan otomatis secara lokal di browser Anda (localStorage). Klik "Export" di sidebar untuk mengunduh file backup .json, dan klik "Import" untuk memulihkan data kapan saja.',
  },
  {
    title: 'Reset Data Default',
    detail:
      'Jika ingin kembali ke kondisi awal yang bersih, klik "Reset Data Default" di bagian bawah sidebar lalu konfirmasi untuk memulihkan dataset awal Kurikulum Statistika & Sains Data ITS 2023–2028 (jadwal DSATUR 0 bentrok).',
  },
];

const FAQ_ITEMS = [
  {
    q: 'Di mana tombol untuk masuk ke Mode Mahasiswa?',
    a: 'Lihat sidebar di sebelah kiri tepat di bawah menu "Graph Scheduler". Terdapat dua sub-tab yang selalu muncul: "Jadwal Master" dan "Mode Mahasiswa". Anda bisa langsung mengklik "Mode Mahasiswa" dari halaman mana pun.',
  },
  {
    q: 'Kenapa beberapa tanggal di kalender bertuliskan "Di luar 16 mgg" dan tidak menampilkan kuliah?',
    a: 'Perkuliahan rutin hanya aktif dalam rentang 16 minggu per semester sesuai tanggal "Mulai W1". Tanggal di luar 16 minggu otomatis dianggap masa libur/non-kuliah, tetapi tetap bisa diberi Event Khusus (mis. Sidang TA atau Seminar).',
  },
  {
    q: 'Kenapa mata kuliah semester Genap/atas terkunci di Mode Mahasiswa?',
    a: 'Sistem mengikuti aturan akademik: mahasiswa dengan target semester Ganjil (1, 3, 5, 7) hanya dapat mengambil MK periode Ganjil (begitu pula Genap 2, 4, 6, 8). Selain itu, mahasiswa target Semester 1 dan 2 belum diizinkan mengambil MK semester atas ("Ambil Atas" aktif mulai target Semester 3+).',
  },
  {
    q: 'Apakah perubahan jadwal hilang jika halaman di-refresh?',
    a: 'Tidak. Seluruh perubahan mata kuliah, profil mahasiswa, event khusus, pengaturan struk, dan pilihan tema Terang/Gelap tersimpan otomatis di localStorage browser Anda. Untuk cadangan jangka panjang, gunakan tombol Export JSON di sidebar.',
  },
];

const StepList: React.FC<{ steps: StepItem[]; badgeBgClass: string }> = ({
  steps,
  badgeBgClass,
}) => (
  <ol className="space-y-3">
    {steps.map((step, idx) => (
      <li
        key={step.title}
        className="flex items-start gap-3 bg-surface-subtle border-2 border-ink rounded-xl p-3.5"
      >
        <span
          className={`w-7 h-7 rounded-lg border-2 border-ink font-mono text-xs font-black flex items-center justify-center shrink-0 shadow-[1px_1px_0px_#111] ${badgeBgClass}`}
        >
          {idx + 1}
        </span>
        <div className="min-w-0">
          <h3 className="font-sans font-extrabold text-sm leading-snug">{step.title}</h3>
          <p className="font-serif text-xs text-fg-muted mt-1 leading-relaxed">{step.detail}</p>
        </div>
      </li>
    ))}
  </ol>
);

export const UserGuidePage: React.FC = () => {
  const [activeSection, setActiveSection] = useState<GuideSectionId>('all');

  const showSection = (id: Exclude<GuideSectionId, 'all'>) =>
    activeSection === 'all' || activeSection === id;

  return (
    <div className="space-y-5">
      {/* Page Header */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div>
          <span className="brutal-badge bg-sage-mist text-accent-fg text-[11px] uppercase tracking-wider mb-2">
            <BookOpen className="w-3.5 h-3.5" />
            Panduan Pengguna • GrafKuliah ITS
          </span>
          <h1 className="font-sans font-black text-3xl sm:text-4xl tracking-tight leading-none">
            Cara Menggunakan Aplikasi
          </h1>
          <p className="font-serif text-sm text-fg-muted mt-1.5 max-w-3xl">
            Baru pertama kali menggunakan GrafKuliah? Ikuti alur 4 langkah cepat di bawah ini atau
            pilih bagian tertentu untuk melihat petunjuk langkah demi langkah setiap fitur.
          </p>
        </div>
      </div>

      {/* 4-Step Quick Start Roadmap */}
      <section aria-label="Alur Cepat 4 Langkah">
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3">
          {QUICK_START_STEPS.map((card) => (
            <div
              key={card.num}
              className={`brutal-card-sm p-4 ${card.bgClass} text-accent-fg flex flex-col justify-between gap-2.5`}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="bg-ink text-white font-mono text-xs font-black px-2 py-0.5 rounded-lg">
                  LANGKAH {card.num}
                </span>
                <span className="w-8 h-8 rounded-xl bg-white text-ink border-2 border-ink flex items-center justify-center shadow-[1px_1px_0px_#111] shrink-0">
                  {card.icon}
                </span>
              </div>
              <div>
                <h2 className="font-sans font-black text-base leading-snug">{card.title}</h2>
                <p className="font-serif text-xs opacity-90 mt-1 leading-relaxed">{card.desc}</p>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* Topic Filter Bar */}
      <div className="brutal-card p-3.5">
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-xs font-extrabold uppercase tracking-wider text-fg-muted mr-1">
            Fokus Bagian:
          </span>
          {SECTION_TABS.map((tab) => {
            const isActive = activeSection === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveSection(tab.id)}
                className={`px-3 py-1.5 rounded-xl border-2 border-ink text-xs font-extrabold transition-all cursor-pointer ${
                  isActive
                    ? 'bg-ink text-white shadow-brutal-sm'
                    : 'bg-surface-subtle text-fg hover:bg-soft-cloud'
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Section 1: Navigasi & Sidebar */}
      {showSection('sidebar') && (
        <section className="brutal-card overflow-hidden">
          <div className="bg-sunset-pop text-ink border-b-2 border-ink px-5 py-3.5 flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2.5">
              <span className="w-9 h-9 rounded-xl bg-white text-ink border-2 border-ink shadow-brutal-sm flex items-center justify-center shrink-0">
                <Compass className="w-5 h-5" />
              </span>
              <div>
                <h2 className="font-sans font-black text-lg leading-tight">
                  1. Mengenal Navigasi &amp; Sidebar
                </h2>
                <p className="text-xs font-semibold text-ink/80">
                  Langkah awal sebelum mulai menyusun atau memeriksa jadwal
                </p>
              </div>
            </div>
            <span className="brutal-badge bg-white text-ink text-[10px]">
              Sidebar Kiri • Selalu Tersedia
            </span>
          </div>
          <div className="p-5 space-y-3">
            <StepList steps={SIDEBAR_STEPS} badgeBgClass="bg-sunset-pop text-ink" />
          </div>
        </section>
      )}

      {/* Section 2: Master Calendar */}
      {showSection('calendar') && (
        <section className="brutal-card overflow-hidden">
          <div className="bg-sage-mist text-accent-fg border-b-2 border-ink px-5 py-3.5 flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2.5">
              <span className="w-9 h-9 rounded-xl bg-white text-ink border-2 border-ink shadow-brutal-sm flex items-center justify-center shrink-0">
                <CalendarDays className="w-5 h-5" />
              </span>
              <div>
                <h2 className="font-sans font-black text-lg leading-tight">
                  2. Master Calendar (Jadwal Bulanan &amp; Event)
                </h2>
                <p className="text-xs font-semibold opacity-90">
                  Melihat gambaran besar jadwal {SEMESTER_TOTAL_WEEKS} minggu, detail harian, dan event khusus
                </p>
              </div>
            </div>
            <span className="brutal-badge bg-white text-ink text-[10px]">
              Tab: Master Calendar
            </span>
          </div>
          <div className="p-5 space-y-3.5">
            <StepList steps={CALENDAR_STEPS} badgeBgClass="bg-sage-mist text-accent-fg" />
            <div className="bg-spring-field/75 text-accent-fg border-2 border-ink rounded-xl px-4 py-3 text-xs flex items-start gap-2.5">
              <Lightbulb className="w-4 h-4 shrink-0 mt-0.5" />
              <p className="leading-relaxed">
                <strong>Tips Cepat:</strong> Jika kalender terasa padat, klik salah satu chip{' '}
                <strong>Tahun 1–4</strong> pada Slicer Tahun atau pilih <strong>RMK / Lab</strong>{' '}
                tertentu. Kalender otomatis beralih dari mode ringkas ke mode detail per sesi.
              </p>
            </div>
          </div>
        </section>
      )}

      {/* Section 3: Graph Scheduler — Jadwal Master */}
      {showSection('master') && (
        <section className="brutal-card overflow-hidden">
          <div className="bg-blue-haze text-accent-fg border-b-2 border-ink px-5 py-3.5 flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2.5">
              <span className="w-9 h-9 rounded-xl bg-white text-ink border-2 border-ink shadow-brutal-sm flex items-center justify-center shrink-0">
                <Network className="w-5 h-5" />
              </span>
              <div>
                <h2 className="font-sans font-black text-lg leading-tight">
                  3. Graph Scheduler — Jadwal Master (Graph Coloring)
                </h2>
                <p className="text-xs font-semibold opacity-90">
                  Menyusun slot waktu kuliah tingkat departemen agar 0 bentrok dosen, ruang, &amp; semester
                </p>
              </div>
            </div>
            <span className="brutal-badge bg-white text-ink text-[10px]">
              Sidebar: Graph Scheduler → Jadwal Master
            </span>
          </div>
          <div className="p-5 space-y-3.5">
            <StepList steps={MASTER_SCHEDULER_STEPS} badgeBgClass="bg-blue-haze text-accent-fg" />
            <div className="bg-surface-subtle border-2 border-ink rounded-xl p-3.5 text-xs space-y-1.5">
              <div className="font-mono text-[10.5px] font-extrabold uppercase tracking-wider text-fg-muted">
                Cara Membaca Visualisasi Graf Konflik
              </div>
              <p className="font-serif text-fg-muted leading-relaxed">
                Setiap <strong className="text-fg">lingkaran (simpul / V)</strong> mewakili 1 sesi
                mata kuliah, warna lingkaran mewakili <strong className="text-fg">slot waktu</strong>,
                dan setiap <strong className="text-fg">garis (sisi / E)</strong> menandakan dua sesi
                tidak boleh berada di jam yang sama (karena wajib semester sama, pilihan RMK sama,
                dosen sama pada paruh W1–8/W9–16 yang sama, atau ruangan sama).
              </p>
            </div>
          </div>
        </section>
      )}

      {/* Section 4: Graph Scheduler — Mode Mahasiswa */}
      {showSection('student') && (
        <section className="brutal-card overflow-hidden">
          <div className="bg-blue-breeze text-accent-fg border-b-2 border-ink px-5 py-3.5 flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2.5">
              <span className="w-9 h-9 rounded-xl bg-white text-ink border-2 border-ink shadow-brutal-sm flex items-center justify-center shrink-0">
                <Users className="w-5 h-5" />
              </span>
              <div>
                <h2 className="font-sans font-black text-lg leading-tight">
                  4. Graph Scheduler — Mode Mahasiswa (KRS &amp; Optimasi)
                </h2>
                <p className="text-xs font-semibold opacity-90">
                  Merancang jadwal KRS per mahasiswa dengan kuota IPS, wajib ulang (D), BFS, Dijkstra, &amp; Independent Set
                </p>
              </div>
            </div>
            <span className="brutal-badge bg-white text-ink text-[10px]">
              Sidebar: Graph Scheduler → Mode Mahasiswa
            </span>
          </div>
          <div className="p-5 space-y-3.5">
            <StepList steps={STUDENT_SCHEDULER_STEPS} badgeBgClass="bg-blue-breeze text-accent-fg" />
            <div className="grid grid-cols-1 md:grid-cols-3 gap-2.5">
              <div className="bg-surface-subtle border-2 border-ink rounded-xl p-3 space-y-1">
                <span className="brutal-badge bg-blue-haze text-accent-fg text-[10px]">
                  BFS Inspector
                </span>
                <p className="font-serif text-xs text-fg-muted leading-relaxed">
                  Dipakai saat ingin memasukkan MK yang bentrok lewat perpindahan kelas paralel
                  paling sedikit (<strong className="text-fg">Minimum-Swap</strong>) dan mengecek
                  apakah konflik jadwal bersifat bipartite.
                </p>
              </div>
              <div className="bg-surface-subtle border-2 border-ink rounded-xl p-3 space-y-1">
                <span className="brutal-badge bg-sunset-pop text-ink text-[10px]">
                  Dijkstra Optimizer
                </span>
                <p className="font-serif text-xs text-fg-muted leading-relaxed">
                  Dipakai setelah MK sudah dipilih untuk merapikan kombinasi kelas paralel agar
                  jeda kosong, kelas pagi 07:30, dan beban harian seminimal mungkin.
                </p>
              </div>
              <div className="bg-surface-subtle border-2 border-ink rounded-xl p-3 space-y-1">
                <span className="brutal-badge bg-sage-mist text-accent-fg text-[10px]">
                  Independent Set
                </span>
                <p className="font-serif text-xs text-fg-muted leading-relaxed">
                  Dipakai bila Anda memiliki banyak kandidat MK dan ingin sistem otomatis memilihkan
                  kombinasi <strong className="text-fg">SKS maksimal bebas bentrok</strong> sesuai
                  batas IPS.
                </p>
              </div>
            </div>
          </div>
        </section>
      )}

      {/* Section 5: Checkout Receipt */}
      {showSection('receipt') && (
        <section className="brutal-card overflow-hidden">
          <div className="bg-poppy-flame text-white border-b-2 border-ink px-5 py-3.5 flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2.5">
              <span className="w-9 h-9 rounded-xl bg-white text-ink border-2 border-ink shadow-brutal-sm flex items-center justify-center shrink-0">
                <Receipt className="w-5 h-5" />
              </span>
              <div>
                <h2 className="font-sans font-black text-lg leading-tight">
                  5. Checkout Receipt (Struk Jadwal &amp; Ekspor PNG)
                </h2>
                <p className="text-xs font-semibold text-white/90">
                  Mencetak jadwal pribadi mahasiswa ke gambar HD atau ringkasan teks WhatsApp
                </p>
              </div>
            </div>
            <span className="brutal-badge bg-white text-ink text-[10px]">
              Tab: Checkout Receipt
            </span>
          </div>
          <div className="p-5 space-y-3">
            <StepList steps={RECEIPT_STEPS} badgeBgClass="bg-poppy-flame text-white" />
          </div>
        </section>
      )}

      {/* Section 6: Kelola Data, Backup, Aturan Akademik & FAQ */}
      {showSection('data') && (
        <>
          <section className="brutal-card overflow-hidden">
            <div className="bg-spring-field text-accent-fg border-b-2 border-ink px-5 py-3.5 flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2.5">
                <span className="w-9 h-9 rounded-xl bg-white text-ink border-2 border-ink shadow-brutal-sm flex items-center justify-center shrink-0">
                  <Database className="w-5 h-5" />
                </span>
                <div>
                  <h2 className="font-sans font-black text-lg leading-tight">
                    6. Kelola Matkul, Backup JSON &amp; Reset Data
                  </h2>
                  <p className="text-xs font-semibold opacity-90">
                    Mengedit katalog kurikulum, menyimpan cadangan data, atau mengatur ulang dataset
                  </p>
                </div>
              </div>
              <span className="brutal-badge bg-white text-ink text-[10px]">
                Utilitas Bawah Sidebar
              </span>
            </div>
            <div className="p-5 space-y-3">
              <StepList steps={DATA_STEPS} badgeBgClass="bg-spring-field text-accent-fg" />
            </div>
          </section>

          {/* Academic Rules & Quick Reference */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <section className="brutal-card p-5 space-y-3">
              <div className="flex items-center gap-2 border-b-2 border-ink pb-2">
                <ShieldCheck className="w-5 h-5 text-emerald-700 dark:text-emerald-400 shrink-0" />
                <h2 className="font-sans font-extrabold text-base">
                  Aturan Akademik ITS yang Diterapkan
                </h2>
              </div>
              <div className="grid grid-cols-3 gap-2 text-center font-mono">
                <div className="bg-surface-subtle border-2 border-ink rounded-xl p-2.5">
                  <div className="text-[10px] font-bold text-fg-muted">IPS &lt; 3.00</div>
                  <div className="text-base font-black mt-0.5">20 SKS</div>
                </div>
                <div className="bg-blue-haze text-accent-fg border-2 border-ink rounded-xl p-2.5">
                  <div className="text-[10px] font-bold opacity-85">IPS 3.00–3.49</div>
                  <div className="text-base font-black mt-0.5">22 SKS</div>
                </div>
                <div className="bg-sage-mist text-accent-fg border-2 border-ink rounded-xl p-2.5">
                  <div className="text-[10px] font-bold opacity-85">IPS ≥ 3.50</div>
                  <div className="text-base font-black mt-0.5">24 SKS</div>
                </div>
              </div>
              <ul className="space-y-2 text-xs text-fg-muted">
                <li className="flex items-start gap-2">
                  <CheckCircle2 className="w-4 h-4 text-emerald-700 dark:text-emerald-400 shrink-0 mt-0.5" />
                  <span>
                    <strong className="text-fg">16 Minggu / 2 Paruh:</strong> Minggu 1–8 diajar
                    Dosen Paruh 1 (diakhiri UTS di W8) dan Minggu 9–16 diajar Dosen Paruh 2
                    (diakhiri UAS di W16).
                  </span>
                </li>
                <li className="flex items-start gap-2">
                  <CheckCircle2 className="w-4 h-4 text-emerald-700 dark:text-emerald-400 shrink-0 mt-0.5" />
                  <span>
                    <strong className="text-fg">Paritas Semester:</strong> Mahasiswa yang masuk
                    semester Ganjil (1, 3, 5, 7) hanya dapat mengambil MK Ganjil; target Genap
                    (2, 4, 6, 8) hanya dapat mengambil MK Genap.
                  </span>
                </li>
                <li className="flex items-start gap-2">
                  <CheckCircle2 className="w-4 h-4 text-emerald-700 dark:text-emerald-400 shrink-0 mt-0.5" />
                  <span>
                    <strong className="text-fg">Ambil Atas &amp; MK Agama:</strong> Ambil MK
                    semester atas terkunci untuk target Sem 1–2 dan otomatis terbuka mulai Sem 3+.
                    Setiap mahasiswa maksimal mengambil 1 MK Agama.
                  </span>
                </li>
                <li className="flex items-start gap-2">
                  <CheckCircle2 className="w-4 h-4 text-emerald-700 dark:text-emerald-400 shrink-0 mt-0.5" />
                  <span>
                    <strong className="text-fg">Prioritas Wajib Ulang (Nilai D):</strong> MK nilai D
                    pada periode aktif selalu diprioritaskan di atas daftar dan di-pin pada
                    optimasi graf.
                  </span>
                </li>
              </ul>
            </section>

            {/* FAQ */}
            <section className="brutal-card p-5 space-y-3">
              <div className="flex items-center gap-2 border-b-2 border-ink pb-2">
                <HelpCircle className="w-5 h-5 text-cool-indigo dark:text-sunset-pop shrink-0" />
                <h2 className="font-sans font-extrabold text-base">
                  Pertanyaan yang Sering Ditanyakan (FAQ)
                </h2>
              </div>
              <div className="space-y-2.5">
                {FAQ_ITEMS.map((item) => (
                  <div
                    key={item.q}
                    className="bg-surface-subtle border-2 border-ink rounded-xl p-3 space-y-1"
                  >
                    <h3 className="font-sans font-extrabold text-xs leading-snug flex items-start gap-1.5">
                      <Sparkles className="w-3.5 h-3.5 text-sunset-pop shrink-0 mt-0.5" />
                      <span>{item.q}</span>
                    </h3>
                    <p className="font-serif text-xs text-fg-muted leading-relaxed pl-5">
                      {item.a}
                    </p>
                  </div>
                ))}
              </div>
            </section>
          </div>
        </>
      )}
    </div>
  );
};
