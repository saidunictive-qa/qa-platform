# Manual Book — QA Platform Unictive

Panduan penggunaan harian untuk **QA Lead**, **QA Officer**, **QA Associate**, **Developer**, dan **Tamu** pada versi web, ekstensi Chrome (v1.6.0), dan HP (PWA).

---

## 1. Peran & Hak Akses

| Peran | Hak Akses Utama |
| :--- | :--- |
| **QA Lead** | Mengelola seluruh akun tim (`Users`), membuat & mengatur proyek, menunjuk PIC/Support, menyetujui item checklist, menghapus dokumen/bukti, mengakses semua proyek. |
| **QA Officer** | Mengakses proyek sendiri & Associate di bawah supervisinya, mereview/menyetujui checklist (tidak bisa menyetujui pekerjaan sendiri), menghapus dokumen/bukti, mengelola test case & bug. |
| **QA Associate** | Mengerjakan test case, checklist (hingga status *Review*), membuat & memperbarui bug, mengambil bukti lewat *Capture Bug*, mengundang developer lewat Share Link. |
| **Developer (via Share Link)** | Tanpa perlu login: membuka detail bug, memutar video/screenshot bukti, dan memeriksa tabel **Network & Console** interaktif. |
| **Tamu (via Share Link Test Case)** | Tanpa perlu login: melihat atau mengisi hasil *Actual / Status / Notes* pada test case sesuai izin & password link. |

---

## 2. Login & Pengaturan Akun Awal

### Penggunaan Produksi Baru
1. Buka URL aplikasi. Jika database masih kosong, halaman **Setup Awal** akan muncul otomatis.
2. Buat akun **QA Lead** pertama (Nama, Email, Password minimal 8 karakter).
3. Masuk ke menu **Team** untuk menambahkan akun *Officer* dan *Associate*.

### Penggunaan Demo / Uji Coba
- Password seluruh akun demo: `Demo-qa-12345`
- **LEAD**: `lead@demo.test`
- **OFFICER**: `officer@demo.test`, `rina@demo.test`
- **ASSOCIATE**: `adi@demo.test`, `budi@demo.test`, `sari@demo.test`, `dewi@demo.test`
> Catatan keamanan: 5× salah password akan mengunci percobaan login selama 15 menit.

### Profil & Nomor WhatsApp
1. Buka menu **Profil**.
2. Nomor WhatsApp bersifat opsional sebagai kontak tim (berbagi laporan bug ke WhatsApp dilakukan langsung lewat tautan `wa.me` tanpa konfigurasi server).

---

## 3. Memasang & Menggunakan Ekstensi Chrome (Desktop)

Ekstensi **QA Capture v1.6.0** memungkinkan Anda merekam 1 tab maupun seluruh layar (*Entire Screen*), menggambar anotasi langsung saat merekam, serta menangkap log **Network & Console** dari website target.

### Instalasi
1. Login ke QA Platform di browser Chrome/Edge.
2. Buka menu **Capture Bug**, lalu klik **Download Ekstensi (.zip)**.
3. Ekstrak file `qa-capture-extension.zip` ke sebuah folder permanen.
4. Buka `chrome://extensions` di browser.
5. Aktifkan **Developer mode** (pojok kanan atas).
6. Klik **Load unpacked** dan pilih folder hasil ekstrak (`qa-capture-extension`).
7. *Pin* ikon ekstensi di toolbar Chrome agar mudah diakses.
   > Setiap kali ada pembaruan ekstensi, ekstrak ulang menimpa folder lama lalu klik tombol **Reload** di `chrome://extensions`.

### Cara Merekam Bug dengan Ekstensi
1. Buka halaman website yang sedang diuji.
2. Klik ikon **QA Capture** di toolbar Chrome:
   - Centang **Suara mikrofon** dan/atau **Suara tab / sistem** sesuai kebutuhan.
   - **Screenshot**: mengambil tangkapan layar tab aktif + log saat ini.
   - **Rekam tab ini**: merekam hanya tab aktif (toolbar coret mengambang hanya muncul di tab tersebut).
   - **Rekam seluruh layar (semua tab)**: membuka jendela *QA Screen Recorder* berukuran lega (`820×660`) agar pilihan *Entire Screen / Window / Chrome Tab* tidak terpotong.
     - Pilih layar/jendela/tab lalu klik **Share**.
     - Jendela otomatis mengecil (`400×220`) dan fokus kembali ke tab yang sedang diuji.
     - Toolbar mengambang otomatis mengikuti perpindahan tab selama merekam.
3. **Alat pada Toolbar Mengambang** (bisa digeser lewat pegangan `⋮⋮`):
   - **Kotak**, **Panah**, **Coret**: tandai area bug langsung di layar.
   - **Urungkan / Hapus**: batalkan atau bersihkan coretan.
   - **Log**: lihat panel *Network & Console* secara langsung saat merekam.
   - **Jeda / Lanjut**: hentikan sementara (maksimal durasi aktif **5 menit**).
   - **Stop rekam**: menyelesaikan rekaman dan otomatis membuka tab **Capture Bug** dengan video + log terisi.

---

## 4. Menggunakan Menu Capture Bug (Web Desktop & HP)

### Di Desktop (Tanpa Ekstensi)
- Buka menu **Capture Bug** → klik **Screenshot layar** atau **Rekam layar**.
- Centang mikrofon/suara tab jika perlu.
- Saat merekam, gunakan alat **Kotak / Panah / Coret** di panel *Tandai langsung saat merekam*.
- Catatan: browser hanya dapat menangkap log *Network & Console* dari tab aplikasi itu sendiri. Untuk merekam tab/website target lain beserta log-nya, gunakan **Ekstensi Chrome**.

### Di HP (PWA / Mobile)
1. Buka URL aplikasi publik (HTTPS) lewat Chrome (Android) atau Safari (iOS).
2. Pasang ke layar utama (**Install App** / **Add to Home Screen**).
3. Karena keamanan browser HP melarang perekaman latar belakang di atas aplikasi lain:
   - Rekam layar aplikasi yang diuji memakai **perekam layar bawaan HP**.
   - Buka **Capture Bug** di QA Unictive → ketuk **Impor video HP** (mendukung `.mp4`, `.mov`, `.webm`).
   - Tambahkan **Kotak / Panah / Coret** pada detik video yang bermasalah bila perlu.
   - Isi detail bug lalu simpan.

### Menyimpan Draft & Bug
1. Pilih **Proyek**, isi **Judul** (format disarankan: `[Modul] masalah saat kondisi`), **Severity**, **Prioritas**, **Langkah**, **Hasil harapan**, dan **Hasil aktual**.
2. Klik **Simpan bug** — sistem otomatis mengunggah screenshot/video dan `log.json` ke bug tersebut.

---

## 5. Mengelola Bug & Berbagi ke Developer

### Board & List Bug
1. Buka **Proyek → tab Bugs**.
2. Pindahkan status bug di tampilan **Board** (`Open` → `Reopen` → `In Progress` → `Ready for Test` → `Closed`) atau gunakan tampilan **List**.
3. Klik kartu bug untuk membuka panel detail:
   - Screenshot dan video otomatis dapat diputar.
   - Log **Console & Network** (`log.json`) **langsung termuat otomatis** tepat di bawah media dengan filter `All`, `Fetch/XHR`, `WS`, `JS`, `CSS`, `Media`, `Font`, `Doc`, `Other`, kotak pencarian, filter `Errors only`, dan tampilan *Waterfall*.
   - Klik salah satu baris request untuk melihat URL lengkap, status HTTP, ukuran, dan durasi.

### Mengirim Link & Ringkasan ke WhatsApp Developer
1. Di dalam panel detail bug, cari bagian **Bagikan ke Developer**.
2. Buat **Share Link** (berlaku 7 hari, dapat dicabut kapan saja).
3. Opsi pengiriman:
   - Centang **Sertakan info perangkat** hanya jika diperlukan (default nonaktif agar pesan tetap ringkas).
   - **Salin pesan WA**: menyalin ringkasan singkat + tautan Share Link.
   - **Kirim ke WhatsApp**: langsung membuka WhatsApp dengan teks siap kirim.
   - **Bagikan (HP)**: memakai menu *Share* bawaan ponsel.
4. Ketika developer membuka link `/share/bug#<token>`, mereka langsung melihat:
   - Deskripsi, severity, status, langkah reproduksi, hasil harapan/aktual.
   - Video / screenshot bukti.
   - Panel **Network & Console** interaktif tepat di bawah video.

---

## 6. Alur Kerja Proyek Lainnya

- **Checklist Kesiapan Rilis**: Gunakan status `Not Started` → `In Progress` → `Review` → `Approved` (atau `N/A` dengan alasan wajib). *Officer* tidak dapat menyetujui item yang dia submit sendiri.
- **Test Cases (DETAIL / SIT / UAT)**: Impor/ekspor Excel (maks. 2 MB), catat hasil *Pass / Fail / Blocked*, buat bug langsung dari test case yang *Fail*, dan bagikan ke stakeholder lewat **Share Link Test Case** (opsional password).
- **Documents & Automation**: Simpan link atau unggah dokumen rilis (PDF/DOCX/XLSX/PPTX/TXT/PNG/JPG/MP4/WEBM/JSON, maks. 50 MB) beserta riwayat versi dan tautan repo automation.
- **Forum & Notifikasi**: Diskusi tim per proyek atau umum; notifikasi otomatis muncul di dalam aplikasi pada menu **Notifikasi**.

---

## 7. Pemecahan Masalah Umum

| Masalah | Penyebab & Solusi |
| :--- | :--- |
| Error `403` saat buka link di HP | Anda membuka link development privat (`ais-dev-...`). Gunakan link publik (`ais-pre-...`) setelah dipublish, atau domain hosting sendiri. |
| Error `404` pada link `ais-pre-...` | Aplikasi belum di-publish dari panel **Publish**. Selesaikan publish terlebih dahulu. |
| Log Network & Console kosong di Share Link | Bug direkam dari web tanpa ekstensi (hanya bisa merekam log tab sendiri) atau diimpor dari video HP. Gunakan **Ekstensi Chrome v1.7.0** saat menguji web target, dan reload ekstensi setelah update. |
| Tombol/pemilih layar terpotong di ekstensi | Pastikan Anda sudah memasang ekstensi versi **v1.7.0** dan menekan **Reload** di `chrome://extensions`. |
| Login tidak tersimpan setelah deploy VPS | Pastikan HTTPS aktif dan Nginx meneruskan header `X-Forwarded-Proto` serta `X-Forwarded-Host`. |
| Upload video gagal | Periksa batas ukuran file aplikasi (maks. 50 MB) dan `client_max_body_size` pada reverse proxy (disarankan `55m`). |
