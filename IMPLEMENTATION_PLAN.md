# Implementation Plan: GrafKuliah — Penjadwalan Kuliah S1 Statistika ITS Berbasis Algoritma Graf (MATDIS)

## Goal Description
Membangun aplikasi web **client-side** (deploy via **Vercel**, penyimpanan lokal via **`localStorage`** tanpa database) untuk **Tata Usaha Departemen Statistika ITS** dalam menyusun jadwal kuliah **Kurikulum S1 Statistika ITS 2023–2028** (Tahun 1–4, Semester 1–8, 5 RMK Pilihan, MK Agama, hingga Final Project / TA 6 SKS) dan menetapkan jadwal per mahasiswa bebas bentrok menggunakan **implementasi algoritma graf** (Matematika Diskrit).

Aplikasi dirancang dengan estetika **Neo-Brutalist Bold** (border hitam tegas `2px`, *hard drop shadow* `4px 4px 0`, kartu warna kontras) dipadukan dengan **Palet Warna 1 & 2** serta tipografi **Poppins + Merriweather (+ IBM Plex Mono)**, dan diakhiri dengan **Checkout Receipt Timetable** bergaya zine/struk yang dapat diunduh langsung sebagai **PNG resolusi tinggi**.

---

## Ringkasan Keputusan & Aturan Akademik

> [!NOTE]
> **Status Environment Lokal — Siap:**
> - **Node.js:** `v22.24.0` LTS (`darwin-arm64`) terpasang di `/Users/zefanya/.local/share/node` dan tertaut di `/Users/zefanya/.local/bin`
> - **npm / npx:** `10.9.9`
> - **Git:** `2.50.1` + GitHub CLI (`gh`) sudah tersedia di `/Users/zefanya/.local/bin` (siap untuk deploy via GitHub → Vercel atau `npx vercel`)

> [!IMPORTANT]
> **Penyesuaian dengan [kurikulum_s1_statistika_its_2023_2028.json](./kurikulum_s1_statistika_its_2023_2028.json):**
> 1. **78 Mata Kuliah Konkret** langsung diimpor dari JSON asli:
>    - **39 MK Wajib & Wajib Universitas** (Semester 1–8, termasuk `SS234862` **Final Project — 6 SKS** di Semester 8).
>    - **6 MK Agama** (`UG234901`–`UG234906`, Semester 7 / Tahun 4) menggantikan placeholder `UG2349xx`.
>    - **33 MK Pilihan** (`SS234627`–`SS234761`) lintas **5 RMK** (Semester 6 / Tahun 3 & Semester 7 / Tahun 4) menggantikan 7 placeholder `Slot Pilihan` (`kode_mk: null`).
> 2. **Slicer Periode Semester (`Ganjil [1,3,5,7]` | `Genap [2,4,6,8]` | `Semua`)** ditambahkan agar jadwal yang tampil & disusun realistis per periode aktif kampus ITS, tetap dikombinasikan dengan **Slicer Tahun (Tahun 1–4)**.
> 3. **MK Agama = 2 SKS** (dikonfirmasi sesuai tabel Semester VII, dengan catatan asli 3 SKS dari tabel Agama ITS tetap disimpan di metadata/tooltip).
> 4. **Aturan Akademik Lintas Semester & Wajib Mengulang (Nilai D):**
>    - **Semester 1 & 2 (`currentSemester ≤ 2`):** **Tidak diperbolehkan** mengambil mata kuliah di atas semesternya (`course.semester > student.currentSemester` diblokir oleh validator).
>    - **Semester 3 ke atas (`currentSemester ≥ 3`):** **Diperbolehkan** mengambil mata kuliah di atas semesternya (*ambil atas* / akselerasi, termasuk MK Pilihan atau Semester lanjut) selama kuota SKS IPS mencukupi dan jadwal tidak bentrok.
>    - **Wajib Mengulang Nilai D (`retakeCourseCodes`):** Tata Usaha dapat menandai mata kuliah semester sebelumnya (`semester < currentSemester`) yang bernilai **D** pada profil mahasiswa. Matkul tersebut menjadi **prioritas wajib** (ditandai badge `WAJIB ULANG • D`, otomatis diprioritaskan/di-pin dalam optimasi **BFS**, **Dijkstra**, dan **Independent Set**, serta memunculkan validasi wajib sebelum Checkout Receipt).
> 5. **Kelas Paralel (Kelas A & B):** Untuk MK Wajib (Semester 1–5) dan beberapa MK Universitas populer, generator data awal akan menyiapkan **Kelas A & Kelas B** dengan ruang realistis Departemen Statistika ITS (`T-101`–`T-204`, `Lab Komstat 1–2`, `Ruang Sidang`) agar algoritma **BFS (minimum-swap)** dan **Dijkstra (optimasi kombinasi kelas & jeda)** bekerja optimal.

---

## Arsitektur Sistem & Alur Pengguna

```mermaid
flowchart LR
    A[Tata Usaha Kampus] --> B[Tab 1: Master Calendar]
    A --> C[Tab 2: Graph Scheduler]
    A --> D[Tab 3: Checkout Receipt]

    B --> B1["Default: Jumlah Matkul per Tanggal\n(Klik Tanggal -> Drawer Detail)"]
    B --> B2["Slicer Tahun 1-4 / TA Aktif:\nTampil List Matkul Rapi di Tiap Tanggal"]
    B --> B3["Event Tanggal Khusus\n(Sidang TA, UTS, UAS)"]

    C --> C1["Mode 1: Auto-Susun Jadwal Master\n(Greedy, Welsh-Powell, DSATUR)"]
    C --> C2["Mode 2: Susun & Optimasi Mahasiswa\n(Input Nama, NRP, IPS, Sem, Nilai D)"]
    C2 --> C3["BFS: Cluster Konflik, Bipartite,\nAlternatif Slot Terdekat"]
    C2 --> C4["Dijkstra: Optimasi Jeda & Alur\nJadwal Harian (Graf Berbobot)"]

    C1 -->|"Terapkan ke Kalender"| B
    C2 -->|"Simpan & Checkout"| D

    D --> D1["3 Gaya Receipt (Ref 3, 4, 5)"]
    D --> D2["Download PNG 3x / Copy Image /\nSalin Teks WhatsApp"]

    B & C & D <--> LS[(Browser localStorage\n+ Export/Import JSON)]
```

---

## Tech Stack & Design System

### 1. Stack Teknologi
| Komponen | Pilihan | Alasan |
| :--- | :--- | :--- |
| **Bahasa** | **TypeScript** | *Strict typing* menjamin keakuratan struktur data graf (`AdjacencyList`, `WeightedEdge`, `ColoringResult`, `StudentSchedule`) dan bebas bug runtime. |
| **Framework** | **React 18 + Vite** | SPA ringan, build sangat cepat, cocok 100% untuk `localStorage` tanpa kendala SSR hydration, dan **zero-config deploy ke Vercel**. |
| **Styling** | **Tailwind CSS v3** | Cepat untuk membangun sistem desain Neo-Brutalist custom (utility border tegas, hard shadow, color tokens). |
| **Visualisasi Graf** | **Custom Interactive SVG Canvas** | Ringan, 100% sesuai gaya Neo-Brutalist (stroke hitam tebal, label tajam, animasi step-by-step tanpa bloat library berat). |
| **Export PNG** | **`html-to-image`** | Merender DOM komponen Receipt langsung menjadi PNG resolusi 3x (`pixelRatio: 3`) dengan custom Google Fonts terjaga. |
| **Ikon** | **`lucide-react`** | Ikon vektor bersih dengan stroke tegas (`strokeWidth={2.25}`) yang serasi dengan Neo-Brutalism. |
| **Testing** | **`vitest`** | Unit test terverifikasi untuk seluruh algoritma graf (Greedy, Welsh-Powell, DSATUR, BFS, Dijkstra, Kuota IPS & Aturan Akademik). |

### 2. Design System (Neo-Brutalist + Palet Warna 1 & 2 + Poppins & Merriweather)
- **Kanvas & Ink:**
  - Background utama: `#f9f9f9` (*Silk Cloud*) dengan pola grid titik halus opsional.
  - Ink / Border / Hard Shadow: `#111111` (`border-2 border-[#111111]`, `shadow-[4px_4px_0px_#111111]`, efek tekan aktif `translate-x-[2px] translate-y-[2px] shadow-[2px_2px_0px_#111111]`).
- **Aksen Warna & Pemetaan Tahun Angkatan:**
  - **Sidebar / Navigasi Aktif:** `#ff891f` (*Sunset Pop* — terinspirasi langsung dari sidebar oranye pada [referensi 2.jpg](./referensi%202.jpg)) dengan tombol putih & aktif hitam kontras.
  - **Primary Action / Brand:** `#2758a8` (*Cool Indigo*) & `#0c21a4` (*Cobalt Pulse*).
  - **Conflict / Warning / Receipt Accent:** `#ca0021` (*Poppy Flame*).
  - **Color-Coding per Tahun Mahasiswa:**
    - **Tahun 1:** `#d6ead9` (*Sage Mist*)
    - **Tahun 2:** `#cbe8ff` (*Blue Haze*)
    - **Tahun 3:** `#b8c7f8` (*Blue Breeze*)
    - **Tahun 4 & TA/Skripsi:** `#d4d67d` (*Spring Field*)
- **Tipografi (via Google Fonts):**
  - **Headings, Tombol, Badge, Nav:** `Poppins` (600, 700, 800)
  - **Subheadings, Deskripsi, Subtitle Receipt:** `Merriweather` (400, 700, italic)
  - **Jam Kuliah, NRP, SKS, Metrik Algoritma, Baris Receipt:** `IBM Plex Mono` (500, 600)

---

## Proposed Changes

Struktur proyek akan dibangun di dalam folder `/Users/zefanya/Documents/Final Project MATDIS` (file referensi desain tetap utuh dan tidak dihapus).

### 1. Project Setup & Konfigurasi Vercel
#### [NEW] `package.json`, `vite.config.ts`, `tsconfig.json`, `tailwind.config.js`, `postcss.config.js`, `vercel.json`, `index.html`
- Inisialisasi Vite + React + TypeScript + Tailwind CSS.
- Memuat Google Fonts (`Poppins`, `Merriweather`, `IBM Plex Mono`) pada `index.html` dengan `crossorigin="anonymous"` agar `html-to-image` dapat meng-embed font dengan sempurna saat export PNG.
- Menambahkan `vercel.json` untuk konfigurasi SPA routing & build otomatis di Vercel.

---

### 2. Model Data, Kuota IPS, Aturan Akademik & Persistensi `localStorage`
#### [NEW] `src/types/schedule.ts`
Mendefinisikan seluruh tipe domain inti:
```ts
export type AcademicYear = 1 | 2 | 3 | 4; // Tahun 1 (Sem 1-2), Tahun 2 (Sem 3-4), Tahun 3 (Sem 5-6), Tahun 4 (Sem 7-8 / Final Project)
export type SemesterNumber = 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8;
export type SemesterParity = 'GANJIL' | 'GENAP' | 'ALL';
export type CourseCategory = 'Wajib' | 'Wajib Universitas' | 'Pilihan' | 'Agama';
export type DayOfWeek = 'Senin' | 'Selasa' | 'Rabu' | 'Kamis' | 'Jumat' | 'Sabtu';

export interface TimeSlot {
  id: string;           // mis. "SEN-1"
  day: DayOfWeek;
  startMinutes: number; // mis. 450 (07:30)
  endMinutes: number;   // mis. 570 (09:30)
  label: string;        // "07:30 - 09:30"
}

export interface CourseSection {
  id: string;           // mis. "SS234101-A"
  courseCode: string;   // mis. "SS234101"
  name: string;         // mis. "Pemrograman Komputer"
  sks: number;          // 2, 3, 4, 5, atau 6 (Final Project)
  year: AcademicYear;
  semester: SemesterNumber;
  category: CourseCategory;
  rmk?: string;         // salah satu dari 5 RMK Departemen Statistika ITS (untuk MK Pilihan)
  isThesis?: boolean;   // true untuk SS234862 (Final Project) & SS234758 (Kerja Praktik)
  classLabel: string;   // "Kelas A", "Kelas B", "Kelas Tunggal", "Bimbingan"
  lecturer: string;
  room: string;
  slotId: string;       // terhubung ke TimeSlot (diisi awal / hasil Graph Coloring)
  notes?: string;       // mis. catatan SKS Agama ITS (2 vs 3 SKS)
}

export interface SpecialEvent {
  id: string;
  title: string;
  date: string;         // format "YYYY-MM-DD"
  startTime: string;
  endTime: string;
  year: AcademicYear | 'ALL';
  category: 'SIDANG_TA' | 'UTS' | 'UAS' | 'SEMINAR' | 'LAINNYA';
  room?: string;
  notes?: string;
}

export interface StudentRecord {
  id: string;
  name: string;
  nrp: string;
  ips: number;                  // 0.00 - 4.00
  currentSemester: SemesterNumber; // 1 - 8 (otomatis menentukan year = Math.ceil(currentSemester / 2))
  year: AcademicYear;
  retakeCourseCodes: string[];  // daftar kode MK semester lalu dengan nilai D (wajib diulang)
  assignedSectionIds: string[];
  updatedAt: string;
}
```

#### [NEW] `src/utils/ipsQuota.ts`
Implementasi aturan batas SKS berdasarkan IPS & aturan kelayakan akademik mahasiswa secara presisi:
- **Batas SKS IPS:**
  - `ips < 3.00` $\rightarrow$ `maxSks = 20`
  - `3.00 <= ips && ips < 3.50` $\rightarrow$ `maxSks = 22`
  - `ips >= 3.50` $\rightarrow$ `maxSks = 24`
- **Validator Penambahan Matkul (`canAssignCourse(student, candidateSection, ...)`):**
  1. **Duplikasi kode mata kuliah** (tidak boleh ambil 2 kelas paralel dari matkul yang sama).
  2. **Mutual Exclusion MK Agama:** mahasiswa hanya boleh mengambil maksimal 1 MK Agama (`UG234901`–`UG234906`).
  3. **Aturan Semester 1 & 2 vs Semester 3+:**
     - Jika `student.currentSemester <= 2` dan `candidate.semester > student.currentSemester` $\rightarrow$ **DIBLOKIR** (*"Mahasiswa Semester 1 & 2 belum diperbolehkan mengambil mata kuliah semester atas"*).
     - Jika `student.currentSemester >= 3` dan `candidate.semester > student.currentSemester` $\rightarrow$ **DIIZINKAN** (ditandai badge `Ambil Atas`).
  4. **Status Wajib Ulang (Nilai D):**
     - Fungsi `getMissingRetakeCourses(student, courses)` mengembalikan daftar matkul nilai D (`retakeCourseCodes`) yang belum masuk ke `assignedSectionIds`.
     - Matkul yang termasuk `retakeCourseCodes` otomatis ditandai **`WAJIB ULANG (D)`** dan diprioritaskan di atas katalog.
  5. **Batas kuota SKS berdasarkan IPS** (total SKS termasuk matkul wajib ulang tidak boleh melebihi limit IPS).
  6. **Bentrok waktu** (overlap interval menit di hari yang sama).

#### [NEW] `src/data/kurikulum_s1_statistika_its_2023_2028.json` & `src/data/defaultCourses.ts`
- Menyalin dan mengimpor langsung data asli [kurikulum_s1_statistika_its_2023_2028.json](./kurikulum_s1_statistika_its_2023_2028.json) sebagai *single source of truth*.
- Mentransformasi seluruh **78 mata kuliah konkret** (39 Wajib/Wajib Univ + 6 Agama 2 SKS + 33 Pilihan lintas 5 RMK) menjadi katalog `CourseSection[]` lengkap dengan:
  - **Kelas Paralel A & B** untuk MK Wajib (Semester 1–5) dan MK Wajib Universitas agar fitur BFS swap & Dijkstra optimizer sangat terasa manfaatnya,
  - **Slot waktu awal anti-tabrakan** yang dihasilkan langsung oleh algoritma **DSATUR** saat inisialisasi pertama kali,
  - 3 contoh mahasiswa Statistika ITS (dengan NRP format ITS `5003231xxx`, variasi IPS `< 3.00`, `3.25`, dan `3.78`, termasuk contoh mahasiswa dengan nilai D yang wajib diulang) dan 3 event khusus (Sidang Proposal TA, UTS Statistika Matematika, Sidang Final Project).

#### [NEW] `src/store/useScheduleStore.ts`
- Hook/Context state terpusat yang otomatis menyinkronkan `courses`, `students`, `specialEvents`, `timeSlots`, dan `receiptSettings` ke `localStorage` (`grafkuliah_state_v1`).
- Menyediakan aksi: CRUD mata kuliah, CRUD mahasiswa, CRUD event khusus, terapkan hasil Graph Coloring ke Master Calendar, **Export JSON**, **Import JSON**, dan **Reset Data Default**.

---

### 3. Engine Algoritma Graf (Inti Project MATDIS)
Seluruh algoritma ditulis murni dalam TypeScript tanpa library black-box agar logika grafnya transparan, mudah dipelajari, dan bisa di-step-through saat presentasi!

#### [NEW] `src/algorithms/graphModel.ts`
- **`buildMasterConflictGraph(courses)`**:
  - **Vertices ($V$):** setiap sesi mata kuliah (dapat difilter per periode `GANJIL` / `GENAP` / `ALL`).
  - **Edges ($E$):** sisi konflik berlabel alasan antara $(u, v)$ jika:
    - `SAME_SEMESTER_MANDATORY`: keduanya MK Wajib di semester yang sama (dan kelas paralel yang sama, mis. Kelas A dengan Kelas A, agar mahasiswa satu angkatan bisa mengambil seluruh paket wajib semester tersebut tanpa bentrok),
    - `SAME_RMK_ELECTIVE`: keduanya MK Pilihan dalam **RMK yang sama** pada semester penawaran yang sama,
    - `SAME_LECTURER`: dosen pengampu sama, atau
    - `SAME_ROOM`: ruangan sama (jika menggunakan ruang spesifik yang sama).
- **`buildStudentConflictGraph(sections, slots)`**:
  - **Vertices ($V$):** sesi mata kuliah kandidat/terambil mahasiswa.
  - **Edges ($E$):** ada sisi jika dua sesi berada di hari yang sama dan rentang waktunya saling tumpang tindih (`startA < endB && startB < endA`), memiliki `courseCode` yang sama, atau sama-sama berkategori `Agama`.

#### [NEW] `src/algorithms/coloring.ts`
Implementasi 3 algoritma **Graph Coloring** untuk menyusun jadwal master anti-tabrakan (warna = indeks `TimeSlot`), masing-masing mengembalikan `ColoringResult` berisi assignment slot, jumlah warna terpakai ($\chi$), jumlah konflik (`0`), waktu eksekusi (`ms`), dan array **`steps[]`** untuk animasi langkah demi langkah:
1. **`runGreedyColoring(graph, slots)`** — Sequential Greedy: iterasi simpul sesuai urutan input, pilih warna terkecil yang belum dipakai tetangga.
2. **`runWelshPowellColoring(graph, slots)`** — Urutkan simpul berdasarkan derajat (*degree*) menurun, lalu warnai secara greedy (*independent set* per warna).
3. **`runDsaturColoring(graph, slots)`** — *Degree of Saturation*: setiap langkah pilih simpul belum berwarna dengan jumlah warna unik terbanyak pada tetangganya (tie-break: derajat tertinggi).

#### [NEW] `src/algorithms/bfsAnalysis.ts`
Implementasi **Breadth-First Search (BFS)** pada graf konflik:
1. **`findConflictComponentsBFS(graph)`**: Menemukan seluruh *Connected Components* (cluster matkul saling berkonflik) beserta urutan *traversal layer-by-layer* (jarak hop dari simpul awal).
2. **`checkBipartiteBFS(graph)`**: Mengecek apakah graf/cluster bersifat *bipartite* (dapat diwarnai 2 warna, misal hanya 2 shift Pagi/Siang) menggunakan pewarnaan BFS 2-warna dan melaporkan *odd cycle* jika bukan bipartite.
3. **`findAlternativeSectionBFS(selectedSections, conflictingCourseCode, allSections, slots)`**: Saat jadwal mahasiswa bentrok, BFS menelusuri graf pergantian kelas paralel (*swap graph*) untuk menemukan kombinasi pergantian kelas dengan **jumlah perubahan paling sedikit** agar semua mata kuliah tetap bisa diambil tanpa bentrok.

#### [NEW] `src/algorithms/dijkstraOptimizer.ts`
Implementasi **Dijkstra's Shortest Path Algorithm** pada graf berbobot untuk optimasi jadwal mahasiswa:
- **Pemodelan Graf Berbobot:**
  - Membangun **Layered Directed Acyclic Graph (DAG)** dari `START` $\to$ pilihan sesi Matkul 1 $\to$ Matkul 2 $\to \dots \to$ `END` (hanya menyambungkan jalur yang bebas bentrok), atau **Daily Transition Graph** antar kelas berurutan.
  - **Fungsi Bobot Sisi $w(u, v)$**:
    - Penalti jeda kosong panjang (*idle gap* antar kelas di hari yang sama, misal bobot = menit jeda / 30),
    - Penalti kepadatan berlebih (> 3 matkul dalam 1 hari),
    - Bonus preferensi jam (opsional: hindari jam 07:00 pagi / preferensi hari padat).
- **Output Dijkstra:** Jalur jadwal optimal (`optimalSectionIds`), total cost terendah, rincian jarak (*distance table*) antar simpul yang dievaluasi, serta perbandingan *before vs after* (berapa jam jeda kosong yang berhasil dihemat).

#### [NEW] `src/algorithms/independentSet.ts`
- **`solveMaxSksConflictFree(candidates, slots, maxSks, mandatoryCourseCodes)`**: Mencari himpunan independen (*Maximum Weight Independent Set* pada conflict graph dengan batas kapasitas SKS = bobot SKS) untuk membantu Tata Usaha memilih kombinasi mata kuliah terbanyak tanpa bentrok yang pas dengan kuota IPS mahasiswa (`20` / `22` / `24` SKS).
- **Prioritas Wajib Ulang (Nilai D):** Seluruh `mandatoryCourseCodes` (`retakeCourseCodes`) diberi bobot prioritas tertinggi (`pinned`) sehingga algoritma wajib memasukkan matkul nilai D terlebih dahulu sebelum mengisi sisa kuota SKS dengan matkul reguler / ambil atas.

---

### 4. Antarmuka Pengguna (3 Halaman Utama + Komponen Shared)

#### [NEW] `src/components/layout/AppShell.tsx`
- Layout bergaya [referensi 2.jpg](./referensi%202.jpg):
  - **Left Neo-Brutalist Sidebar** berwarna *Sunset Pop* (`#ff891f`) dengan logo **GrafKuliah**, 3 tab utama (**Master Calendar**, **Graph Scheduler**, **Checkout Receipt**), tombol cepat **Kelola Katalog Matkul**, serta aksi **Export/Import Backup JSON** & **Reset Default**.
  - Responsif (di layar kecil berubah menjadi top bar / drawer).

#### [NEW] `src/pages/MasterCalendarPage.tsx` & komponen pendukungnya
- **Slicer Periode & Tahun Mahasiswa** di bagian atas kalender:
  - **Filter Periode Semester:** `Semester Ganjil (1, 3, 5, 7)` | `Semester Genap (2, 4, 6, 8)` | `Semua Semester` (default `Semester Ganjil` agar kalender realistis seperti 1 periode berjalan di ITS).
  - **Slicer Tahun Mahasiswa:** Pill toggle Neo-Brutalist: `Semua Tahun (Ringkas)` | `Tahun 1` | `Tahun 2` | `Tahun 3` | `Tahun 4 & Final Project` (bisa pilih satu atau beberapa tahun spesifik) + filter cepat **RMK** (untuk MK Pilihan).
- **Kalender Bulanan (Grid Tanggal):**
  - Pemetaan otomatis: jadwal kuliah mingguan (Senin–Sabtu) otomatis muncul di setiap tanggal yang sesuai pada bulan yang dipilih, lengkap dengan navigasi `< Bulan Sebelumnya | Bulan Ini | Bulan Berikutnya >`.
  - **Perilaku Default (`Semua Tahun`):** Setiap sel tanggal hanya menampilkan **badge jumlah mata kuliah** hari itu (misal `9 Matkul`) + dot indikator tahun + pill event khusus (jika ada Sidang TA/UTS/UAS). Tidak tertumpuk!
  - **Perilaku Saat Slicer Tahun Dipilih:** Sel tanggal langsung menampilkan **daftar chip mata kuliah secara rapi** (jam + kode/nama singkat + warna tahun), lengkap dengan indikator `+N lainnya` jika melebihi batas sel.
- **Day Detail Drawer / Modal** (saat user klik tanggal mana saja):
  - Menampilkan daftar seluruh mata kuliah pada hari tersebut (terurut berdasarkan jam), filter cepat ruang/tahun, detail dosen & SKS, serta daftar event khusus di tanggal itu.
- **Modal Tambah Event Khusus** & **Modal Kelola Mata Kuliah** (Tambah/Edit/Hapus matkul agar Tata Usaha bisa langsung memperbarui data di `localStorage`).

#### [NEW] `src/pages/GraphSchedulerPage.tsx` & `src/components/graph/GraphVisualizer.tsx`
Dibagi menjadi **2 Sub-Mode** yang jelas dengan tab switcher Neo-Brutalist:

1. **Mode 1: Auto-Susun Jadwal Master (Graph Coloring)**
   - Pilih algoritma: **Greedy**, **Welsh-Powell**, **DSATUR**, atau klik **"Bandingkan Ketiganya"**.
   - **Interactive SVG Graph Canvas:** Menampilkan simpul (mata kuliah) & sisi (konflik angkatan/dosen/ruang), warna simpul sesuai slot waktu hasil algoritma, hover simpul untuk melihat detail & tetangga konfliknya, plus kontrol **Step-by-Step Playback** (Play/Pause/Next Step) untuk melihat proses pewarnaan graf secara langsung!
   - **Panel Perbandingan Metrik:** Jumlah warna/slot terpakai ($\chi$), konflik (`0`), waktu komputasi, serta tombol **"Terapkan Jadwal ke Master Calendar"**.

2. **Mode 2: Susun & Optimasi Jadwal Mahasiswa (Assign + IPS + Aturan Semester/Nilai D + BFS + Dijkstra)**
   - **Panel Profil Mahasiswa:** Input `Nama`, `NRP`, `IPS` (0.00–4.00), dan **`Semester Aktif (1–8)`** (otomatis mengisi Tahun 1–4 + status izin ambil matkul atas: *Terkunci* untuk Sem 1–2, *Diizinkan* untuk Sem 3+).
   - **Panel Wajib Mengulang (Nilai D):** Multi-select / checklist mata kuliah dari semester sebelumnya (`semester < currentSemester`) yang mendapat nilai **D**. Jika ada matkul nilai D yang belum dimasukkan ke jadwal, tampil **alert prioritas warna Poppy Flame** beserta tombol 1-klik **"Auto-Masukkan Matkul Ulang (D)"**.
   - **Katalog Pemilih Mata Kuliah:** Filter berdasarkan Tahun/Semester, RMK, atau pencarian. Setiap matkul menampilkan status real-time:
     - `Wajib Ulang (Nilai D)` (diprioritaskan di atas),
     - `Tersedia` / `Ambil Atas (Sem 3+)`,
     - `Terkunci (Sem 1–2 tidak boleh ambil atas)`,
     - `Bentrok dengan [Matkul X]` (ditandai warna *Poppy Flame* `#ca0021` + tombol **"Cari Solusi BFS"**),
     - `Melebihi Batas SKS` atau `Sudah Ambil MK Agama`.
   - **Panel Analisis & Optimasi Graf Mahasiswa:**
     - **Tab BFS Inspector:** Menampilkan *Connected Components* konflik, hasil *Bipartite Check*, dan saran *minimum-swap* kelas paralel jika ada bentrok (tetap mempertahankan matkul wajib ulang nilai D).
     - **Tab Dijkstra Optimizer:** Pilih preferensi (minimalkan jeda kosong / hindari jam terlalu pagi / seimbangkan beban harian) → jalankan **Dijkstra** → tampilkan perbandingan jadwal lama vs optimal (hemat berapa jam jeda kosong) + tombol **"Terapkan Rekomendasi Dijkstra"**.
     - **Auto-Select Bebas Konflik (Independent Set):** Centang banyak matkul kandidat → sistem memprioritaskan seluruh matkul **Wajib Ulang (Nilai D)** lalu memilih kombinasi bebas tabrakan dengan SKS maksimal sesuai IPS.
   - Tombol CTA utama: **"Simpan & Buka Checkout Receipt →"** (menampilkan peringatan/validasi bila masih ada matkul nilai D yang belum diambil).

#### [NEW] `src/pages/CheckoutReceiptPage.tsx` & `src/components/receipt/TimetableReceipt.tsx`
- Terinspirasi penuh dari [reference 3.jpg](./reference%203.jpg), [refernce 4.jpg](./refernce%204.jpg), dan [reference 5.jpg](./reference%205.jpg)!
- **Panel Pengaturan Kiri:**
  - Pilih mahasiswa tersimpan.
  - Pilih **3 Gaya Receipt**:
    1. **`Poppy Timetable` (Ref 3):** Gaya *Nutrition-Label / Zine* aksen merah `#ca0021`, judul tebal uppercase, garis tipis per baris matkul, dan tagline bawah.
    2. **`Mono Arki Receipt` (Ref 4):** Gaya *Thermal / Classic Monochrome Ink* hitam-putih tajam dengan border kotak tegas.
    3. **`Editorial Sheet` (Ref 5):** Gaya *Schedule Poster* dengan header blok warna *Cool Indigo* / *Sage*, tanggal/hari di kolom kiri dan daftar matkul + badge stempel verifikasi di kanan.
  - Kustomisasi opsional: Nama Fakultas/Prodi, Semester (mis. `Ganjil 2026/2027`), dan catatan kaki/kutipan untuk mahasiswa.
- **Area Preview Receipt (Kanan):**
  - Menampilkan Nama Mahasiswa, NRP, IPS & Total SKS (`20 / 22 SKS`), status `0 KONFLIK`, daftar jadwal dikelompokkan per hari (`SENIN`–`SABTU`) dengan kode, nama matkul, kelas/ruang, SKS, dan jam rata kanan, plus barcode dekoratif berbasis NRP.
- **Tombol Export:**
  - **Download PNG (HD 3x)** via `html-to-image` (`Jadwal_<NRP>_<Nama>.png`).
  - **Copy Image** langsung ke clipboard browser.
  - **Salin Ringkasan WhatsApp** (teks rapi siap kirim).

---

## Verification Plan

### Automated Tests (`vitest`)
Membuat unit test di `src/algorithms/__tests__/` dan menjalankan `npm run test`:
1. **`ipsQuota.test.ts`**: Verifikasi batas SKS IPS (`2.99 -> 20`, `3.00 -> 22`, `3.49 -> 22`, `3.50 -> 24`, `4.00 -> 24`), validasi deteksi overlap waktu, mutual exclusion MK Agama (2 SKS), blokir ambil matkul atas untuk Semester 1 & 2, izin ambil matkul atas untuk Semester 3+, serta deteksi & prioritas matkul wajib ulang nilai D.
2. **`coloring.test.ts`**: Memastikan hasil **Greedy**, **Welsh-Powell**, dan **DSATUR** menghasilkan **0 konflik** pada seluruh sisi graf konflik (`color[u] !== color[v]` untuk setiap $(u, v) \in E$), serta memverifikasi Welsh-Powell & DSATUR menghasilkan jumlah warna $\le$ batas wajar.
3. **`bfsAnalysis.test.ts`**: Memastikan deteksi *Connected Components*, *Bipartite Check* (graf genap vs siklus ganjil), dan pencarian alternatif slot *minimum-swap* bekerja akurat.
4. **`dijkstraOptimizer.test.ts`**: Memastikan Dijkstra memilih jalur bebas bentrok dengan total penalti jeda/cost terendah dibandingkan kombinasi kelas paralel lain yang lebih buruk.
5. **Production Build Check**: Menjalankan `npm run build` (`tsc && vite build`) untuk memastikan 0 error TypeScript dan siap deploy ke Vercel.

### Manual Verification (Browser / UI)
1. **Master Calendar**:
   - Cek tampilan default bulan berjalan: pastikan tiap tanggal hanya menampilkan ringkasan jumlah matkul (tidak tertumpuk).
   - Klik salah satu tanggal → pastikan Drawer/Modal terbuka menampilkan seluruh matkul hari itu dengan rapi.
   - Aktifkan slicer `Tahun 1`, `Tahun 2`, dst. → pastikan list matkul langsung tampil rapi di tiap kotak tanggal.
   - Tambahkan Event Khusus (mis. Sidang TA) → refresh halaman → pastikan data tetap tersimpan di `localStorage`.
2. **Graph Scheduler**:
   - Jalankan perbandingan Greedy vs Welsh-Powell vs DSATUR, uji animasi *step-by-step*, dan terapkan ke Master Calendar.
   - Buat mahasiswa baru dengan IPS `2.85` (verifikasi ditolak jika > 20 SKS), ubah ke `3.20` (maks 22 SKS), dan `3.75` (maks 24 SKS).
   - Uji aturan Semester 1–2 (terkunci untuk matkul atas) vs Semester 3+ (bisa ambil matkul atas) dan penandaan matkul **Nilai D** (prioritas wajib ulang).
   - Pilih 2 matkul yang bentrok → verifikasi peringatan konflik + klik solusi BFS & jalankan optimasi Dijkstra.
3. **Checkout Receipt & Export PNG**:
   - Ganti-ganti 3 gaya receipt (Ref 3, 4, 5), klik **Download PNG**, dan buka file `.png` hasil unduhan untuk memastikan tipografi `Poppins`/`Merriweather`/`IBM Plex Mono`, garis tabel, dan data mahasiswa ter-render sempurna tanpa terpotong.
