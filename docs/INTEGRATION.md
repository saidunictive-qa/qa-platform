# Panduan Integrasi & Hosting Online — QA Platform Unictive

Dokumen ini menjelaskan arsitektur aplikasi, konfigurasi environment, cara deployment ke server/VPS/cloud, integrasi ekstensi Chrome (v1.6.0), serta daftar peningkatan yang disarankan sebelum produksi.

---

## 1. Ringkasan Arsitektur

- **Frontend**: React 18 + Vite 6 + Tailwind CSS v4 + React Router v6 + `vite-plugin-pwa` (PWA installable di HP/desktop).
- **Backend**: Express 5 (Node.js + TypeScript dijalankan via `tsx server/index.ts`).
- **Database**: Prisma 6 dengan SQLite (`file:./dev.db`) secara default (dapat dimigrasikan ke PostgreSQL untuk produksi berskala besar).
- **Penyimpanan File**: Local filesystem di direktori `UPLOAD_DIR` (default: `uploads/`), maksimal **50 MB per dokumen/video** dan **2 MB untuk import Excel**.
- **Ekstensi Chrome (MV3)**: Disajikan dinamis dari `GET /api/extension/download` yang otomatis menyuntikkan URL domain server (`origin`) ke `background.js`, `bridge.js`, dan `manifest.json`.
- **Single-Port Server**: Baik mode dev maupun produksi berjalan pada satu port (`PORT`, default `3000`).

---

## 2. Daftar Environment Variables (`.env`)

Salin `.env.example` menjadi `.env` di server Anda dan sesuaikan nilainya:

| Variabel | Wajib | Default | Fungsi |
| :--- | :---: | :--- | :--- |
| `DATABASE_URL` | Ya | `file:./dev.db` | Koneksi database Prisma (SQLite atau PostgreSQL). |
| `PORT` | Tidak | `3000` | Port HTTP tempat aplikasi Express berjalan. |
| `NODE_ENV` | Produksi | — | Set ke `production` agar Express menyajikan file build `dist/` dan tidak menjalankan Vite dev middleware. |
| `APP_URL` | Disarankan | — | URL publik penuh (mis. `https://qa.domainanda.com`) sebagai referensi domain produksi. |
| `UPLOAD_DIR` | Tidak | `uploads` | Folder penyimpanan fisik file bukti (screenshot, video, `log.json`, dokumen). Pastikan berada di **persistent volume**. |

---

## 3. Cara Hosting & Deployment ke Server Online

### A. Build & Jalankan di VPS (Ubuntu/Linux + PM2/systemd + Nginx)

1. **Siapkan environment & dependencies** (Node.js 20+):
   ```bash
   npm ci
   cp .env.example .env
   # Edit .env: set NODE_ENV=production, APP_URL=https://qa.domainanda.com, dll.
   ```
2. **Inisialisasi database & akun awal**:
   ```bash
   npx prisma generate
   npm run setup       # prisma db push
   # Opsional: hapus/lewati seed akun demo di produksi, lalu buat akun Lead pertama lewat halaman Setup UI!
   # npm run seed      # HANYA jika ingin akun demo
   # npm run dummy     # HANYA jika ingin contoh proyek Familia
   ```
   > **Penting untuk produksi**: Saat tabel `User` masih kosong, aplikasi otomatis membuka halaman **Setup** (`POST /api/auth/setup`) agar Anda dapat membuat akun **LEAD** pertama dengan password sendiri tanpa menggunakan akun demo.
3. **Build frontend**:
   ```bash
   npm run build
   ```
4. **Jalankan server produksi**:
   ```bash
   NODE_ENV=production npm start
   ```
   (Gunakan PM2: `pm2 start "npm start" --name qa-platform` atau service `systemd` agar otomatis hidup kembali saat restart.)

### B. Reverse Proxy Nginx (HTTPS wajib untuk PWA, kamera/mic/layar, & ekstensi)

```nginx
server {
    server_name qa.domainanda.com;
    client_max_body_size 25m;

    location / {
        proxy_pass http://127.0.0.1:3000;
        proxy_http_version 1.1;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
        proxy_set_header X-Forwarded-Host $host;
    }
}
```
Aktifkan SSL dengan Certbot (`sudo certbot --nginx -d qa.domainanda.com`).  
> Header `X-Forwarded-Proto` dan `X-Forwarded-Host` wajib diteruskan karena Express memakai `trust proxy = 1` untuk:
> 1. Mengatur cookie sesi (`HttpOnly; Secure; SameSite=None` di HTTPS).
> 2. Menyuntikkan domain HTTPS yang benar saat user mengunduh ekstensi lewat `/api/extension/download`.

### C. Hosting di Platform PaaS (Railway / Render / Fly.io / Cloud Run)

- **Build command**: `npm ci && npx prisma generate && npm run build`
- **Start command**: `npx prisma db push --skip-generate && NODE_ENV=production npm start`
- **Persistent Disk / Volume** (WAJIB): Mount volume permanen untuk path `UPLOAD_DIR` dan file SQLite (`prisma/dev.db`). Tanpa volume permanen, data dan rekaman video akan hilang setiap container restart/redeploy.
- **Healthcheck**: Gunakan `GET /api/auth/me` (mengembalikan HTTP `200`).

---

## 4. Integrasi Sistem Eksternal & Internal

### 4.1 Ekstensi Chrome QA Capture (v1.6.0)
- **Endpoint download**: `GET /api/extension/download`
- **Mekanisme otomatis**: Saat diakses dari domain hosting Anda (mis. `https://qa.domainanda.com/api/extension/download`), server otomatis membungkus semua file `/extension/*` ke dalam `qa-capture-extension.zip` dan mengganti:
  - `background.js`: `const APP = "https://qa.domainanda.com";`
  - `bridge.js`: mengizinkan domain origin tersebut menerima payload rekaman & log.
  - `manifest.json`: menambahkan `https://qa.domainanda.com/*` ke `content_scripts.matches`.
- **Alur data ekstensi → web**:
  1. `hook.js` (MAIN world) menangkap `console.*`, `error`, `unhandledrejection`, `fetch`, `XMLHttpRequest`, dan fallback `PerformanceResourceTiming`.
  2. Saat stop rekam atau ambil screenshot, `background.js` menyimpan media + `{ url, console, network }` ke `chrome.storage.local` dan membuka `<APP>/capture`.
  3. `bridge.js` mengirim data ke halaman `/capture` melalui `window.postMessage({ type: "qa-capture", capture })`.
  4. Saat bug disimpan, web mengunggah screenshot (`.jpg`), video (`.webm`/`.mp4`), dan log (`log.json`) ke proyek.

### 4.2 Berbagi Laporan ke WhatsApp (Client-Side, Tanpa Token)
- Integrasi server-side WhatsApp Gateway (`WA_TOKEN`, `WA_API_URL`, `WA_GROUP`) telah dihapus agar tidak membutuhkan token/pihak ketiga berbayar.
- Berbagi laporan bug dilakukan langsung dari browser melalui tombol **Salin pesan WA**, **Kirim ke WhatsApp** (`wa.me`), atau menu **Bagikan (HP)** (*Web Share API*).

### 4.3 Share Link untuk Developer & Tamu (Tanpa Login)
- **Share Bug (`BugShare`)**:
  - `POST /api/bugs/:id/share` membuat token acak (masa berlaku 7 hari; disimpan sebagai hash SHA-256 di DB).
  - Developer membuka `<APP>/share/bug#<token>`. Token dikirim lewat header `x-share-token` agar tidak bocor di access log server.
  - Developer langsung melihat detail bug, video/screenshot, dan tabel **Network & Console** interaktif (gaya Jam.dev).
  - Cabut akses sewaktu-waktu dengan `DELETE /api/bugs/:id/share`.
- **Share Test Case (`ShareLink`)**:
  - `POST /api/projects/:id/shares` membuat link tamu (mode lihat/edit, masa berlaku 1–90 hari, opsional password).
  - Token & password dikirim lewat header `x-share-token` dan `x-share-password`.

### 4.4 Ringkasan Endpoint API Utama
- **Auth & Profil**: `GET /api/auth/me`, `POST /api/auth/setup`, `POST /api/auth/login`, `POST /api/auth/logout`, `PATCH /api/profile`
- **User & Proyek**: `GET/POST /api/users`, `PATCH /api/users/:id`, `GET/POST /api/projects`, `GET/PUT /api/projects/:id`, `GET /api/tasks`, `PATCH /api/items/:id`
- **Bug & Bukti**: `GET/POST /api/projects/:id/bugs`, `PATCH /api/bugs/:id`, `GET /api/bugs/:id`, `POST/DELETE /api/bugs/:id/share`, `POST /api/projects/:id/documents/upload`, `GET /api/documents/:id/download`, `DELETE /api/documents/:id`
- **Share Publik**: `GET /api/share/bug`, `GET /api/share/bug/files/:id`, `GET /api/share`, `PATCH /api/share/cases/:id`
- **Ekstensi**: `GET /api/extension/download`
- **Fitur lain**: `testCaseRoutes`, `photoRoutes`, `forumRoutes`, `reportRoutes`, `assetRoutes` (Automation Link & Dokumen).

---

## 5. Keamanan & Pengoperasian Produksi (Wajib Dicek)

1. **Matikan / jangan gunakan akun demo di produksi** — akun di `src/demoAccounts.ts` dikunci dan memakai password standar (`Demo-qa-12345`). Untuk lingkungan produksi sungguhan, kosongkan database dan daftar akun **LEAD** pertama lewat halaman Setup (`/api/auth/setup`), atau hapus seeding demo dari startup `server/index.ts`.
2. **SameSite Cookie pada Domain Sendiri** — saat ini `cookieOptions()` memakai `SameSite=None; Secure` di HTTPS agar login berfungsi di dalam iframe preview. Saat sudah memakai domain sendiri (bukan di dalam iframe lintas domain), Anda bisa mengubahnya ke `SameSite=Lax; Secure` untuk perlindungan CSRF lebih ketat.
3. **Backup Berkala** — jadwalkan backup harian untuk file SQLite (`prisma/dev.db`) dan folder `UPLOAD_DIR`.
4. **Hapus Data Sementara Secara Berkala** — video `.webm`/`.mp4` berdurasi hingga 5 menit bisa memakan beberapa belas MB per bug. Pantau kapasitas disk atau pindahkan penyimpanan ke Object Storage (S3/R2/GCS) jika volume bug besar.
5. **Batas Request & Upload** — `express.raw` dibatasi `50mb` di `server/assets.ts`; pastikan `client_max_body_size` di Nginx/Cloudflare minimal `55m`.

---

## 6. Saran Pengembangan Berikutnya (Roadmap)

1. **Migrasi Database & Storage ke Managed Cloud** — pindahkan SQLite ke **PostgreSQL** dan folder `uploads/` ke **S3 / Cloudflare R2 / GCS** agar aman saat horizontal scaling dan container redeploy.
2. **Auto-cleanup File & Link Kedaluwarsa** — tambahkan cron job ringan untuk membersihkan sesi kedaluwarsa (`Session`), `BugShare` lewat masa berlaku, dan file orphan di `uploads/`.
3. **Header Body Request/Response (Opsional)** — di `hook.js` & `LogList`, bisa ditambahkan capture request payload & response preview (dengan masking token/password) agar debugging API makin lengkap seperti Jam.dev Pro.
4. **Integrasi Webhook Jira / Linear / Slack** — kirim otomatis tiket bug baru langsung dari tombol *Share*.
5. **Rate Limit Reverse Proxy** — tambahkan rate limiting di Nginx/Cloudflare untuk `/api/auth/login` dan `/api/share/*` (melengkapi penguncian 5× gagal yang sudah ada di aplikasi).
6. **PWA & Aplikasi Android Native (Opsional)** — karena browser HP membatasi perekaman latar belakang di atas aplikasi lain, gunakan fitur **Impor video HP** di PWA atau lanjutkan aplikasi native Android (*BugSnap*) jika QA mobile perlu merekam layar aplikasi native lain secara langsung.
