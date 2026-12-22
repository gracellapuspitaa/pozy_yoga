# Pozy Yoga

Aplikasi utama untuk latihan yoga bertahap. Frontend memakai React, TypeScript, Vite, dan MediaPipe. Pendukung akun dan progres memakai Supabase Auth dan PostgreSQL.

## Menjalankan di komputer

Gunakan Node.js 22 LTS versi 22.12 atau lebih baru.

```bash
npm ci
npm run dev
```

Buka alamat dari Vite. Untuk pemeriksaan TypeScript dan build produksi, jalankan `npm run build`. Jalankan `npm run preview` setelah build untuk memeriksa hasil build lokal. Model MediaPipe sudah tersedia di `public/models`. Instalasi npm menyalin berkas WASM dari paket MediaPipe.

Dengan variabel Supabase kosong, login memakai mode pratinjau lokal dan menyimpan progres per nama di browser. Masukkan nama untuk membuka katalog. Supabase mengelola akun tersendiri setelah koneksi diaktifkan.

### Menguji latihan

1. Jelajahi katalog di bawah beranda, lalu masuk dan buka Tadasana. Pose berikutnya terbuka sesuai urutan setelah pose sebelumnya dicatat lulus.
2. Klik **Aktifkan kamera** dan izinkan akses. Gunakan localhost atau HTTPS. Video dan kerangka tampil terpisah. Mode mirror hanya mengubah tampilan.
3. Ikuti instruksi dan koreksi. Setiap tahap memakai `holdMs` dari JSON. Timer berhenti saat posisi tidak cocok. Tombol **Suara** mengaktifkan panduan audio. Kualitas suara text-to-speech mengikuti perangkat.
4. Setelah semua tahap lulus, aplikasi menyimpan kelulusan lalu menampilkan ringkasan. Jika penyimpanan gagal, tombol coba lagi memakai hasil sesi yang sama. Keluar dari latihan sebelum selesai mengulang pose dari awal.

## Panduan suara

Tombol **Suara aktif / Suara mati** ada di layar latihan. Aplikasi membaca instruksi dan koreksi dari JSON melalui text-to-speech browser. Pesan saat tubuh tidak terdeteksi, tahap lulus, dan pose selesai juga dibacakan melalui browser. Suara Indonesia dipilih jika tersedia di perangkat. [Dokumentasi SpeechSynthesis](https://developer.mozilla.org/en-US/docs/Web/API/SpeechSynthesis)

Koreksi dibacakan setelah stabil sekitar 1,5 detik. Satu koreksi hanya dibaca sekali selama kondisi yang sama bertahan, dengan jeda minimum 6 detik antarkoreksi. Suara dihentikan saat pengguna mematikannya atau meninggalkan layar. Pilihan tersimpan di browser.

Jika browser tidak menyediakan text-to-speech, tombol menampilkan **Suara tidak tersedia**, serta pesan untuk mengikuti instruksi teks. Jika browser mendukung API tetapi gagal membacakan teks, layar menampilkan pesan dan tombol **Coba suara lagi**. Fitur ini tidak memerlukan file MP3 atau konfigurasi Supabase.

## Menghubungkan Supabase

1. Buat proyek Supabase. Aktifkan masuk melalui **Email** di pengaturan Authentication.
2. Di **SQL Editor**, jalankan semua migration di `supabase/migrations/` secara berurutan pada proyek baru. Untuk proyek yang sudah berjalan, jalankan migration yang belum diterapkan. Migration ketiga menyiapkan bucket privat foto profil. Migrasi ini membuat tabel, memasang RLS, mengisi urutan 10 pose, dan menyediakan fungsi `complete_pose`. Pada proyek yang dikelola dengan Supabase CLI, terapkan migration yang sama melalui alur migrasi proyek Anda.
3. Salin `.env.example` ke `.env.local`. Isi `VITE_SUPABASE_URL` dengan Project URL dan `VITE_SUPABASE_PUBLISHABLE_KEY` dengan **Publishable key**. Simpan service-role dan secret key di lingkungan server.
4. Di **Authentication → URL Configuration**, atur **Site URL** ke alamat aplikasi. Tambahkan URL lokal dan produksi dengan akhiran `/latihan` ke **Redirect URLs**, misalnya `http://localhost:5173/latihan` dan `https://nama-aplikasi.vercel.app/latihan`. Gunakan port lokal yang benar.
5. Jalankan ulang Vite. Daftar dengan email dan kata sandi. Jika konfirmasi email aktif, buka tautan konfirmasi. Setelah masuk, periksa data progres dengan akun yang sama pada sesi lain.

RLS membatasi pembacaan progres ke pemilik akun. Fungsi database memeriksa pose prasyarat dan mencatat satu kelulusan per akun dan pose. Achievement tampil sebagai tag di Profil setelah seluruh pose di level selesai. Ambang kumulatifnya 3 untuk Beginner, 6 untuk Intermediate, dan 10 untuk Advanced. Hasil pose berasal dari penilai di browser. Database memvalidasi kepemilikan dan urutan progres, sementara kamera dan landmark diproses di perangkat.

[Dokumentasi kunci Supabase](https://supabase.com/docs/guides/getting-started/api-keys) · [URL redirect Supabase](https://supabase.com/docs/guides/auth/redirect-urls)

## Foto profil

Buka **Profil** untuk mengunggah, mengganti, atau menghapus foto. Input mendukung JPG, PNG, dan WebP hingga 8 MB. Browser memotong bagian tengah menjadi persegi dan menyimpan JPEG 384 × 384.

Pada pratinjau, foto tersimpan di browser. Setelah Supabase aktif, foto tersimpan di bucket privat `profile-avatars`. Kebijakan Storage membatasi akses ke jalur akun yang sedang login. Foto pratinjau dan foto akun Supabase tersimpan terpisah. [Kebijakan akses Supabase Storage](https://supabase.com/docs/guides/storage/security/access-control)

## Memasang hasil Colab

Data bawaan berasal dari `yoga-10-pose-arah-v1.zip`, termasuk 10 pose dan 35 tahap. Paket ini berstatus **Tinjau**. Gunakan untuk uji webcam. Kualitas penilaian bergantung pada hasil kalibrasi dan pengujian data terbaru.

Untuk memakai hasil Colab yang baru, ganti seluruh isi `public/poses/` dengan isi `poses/` dari ZIP, termasuk `index.json`. Jika paket baru hanya memiliki `poses-tinjau/`, folder tersebut bisa digunakan untuk uji manual. Simpan satu katalog dengan kumpulan JSON yang sesuai. Urutan kurikulum aplikasi mengikuti `src/catalog.ts` dan seed SQL. Pose yang belum memiliki berkas tetap terlihat dengan status data belum tersedia.

Alternatifnya, jalankan alat impor yang memvalidasi seluruh katalog sebelum mengganti data. Gunakan Python 3 dan instal paket `jsonschema`.

```bash
python3 -m pip install jsonschema
python3 scripts/import_poses.py /path/ke/hasil-colab.zip
# Untuk menguji data yang masih ditinjau
python3 scripts/import_poses.py /path/ke/hasil-colab.zip --review
```

Kontrak JSON ada di `scripts/asana-v1.schema.json`. Durasi latihan diatur per tahap. Untuk ekspor lama yang masih memberi 2.000 ms pada seluruh tahap suatu pose, aplikasi memakai jadwal dari `src/course-timing.json` bila jumlah tahap cocok. Ekspor dengan durasi yang sudah disesuaikan dibaca langsung dari `holdMs`. Nama file mengikuti `asanaId`. Ilustrasi tiap tahap mengikuti `illustrationId` dan disimpan di `public/illustrations/`. Kati Chakrasana memakai tampilan cadangan pada kartu karena aset ilustrasinya belum tersedia.

## Deploy ke Vercel

Impor repository dengan root proyek di folder ini. Pilih preset **Vite**, perintah build `npm run build`, dan output `dist`. Masukkan dua variabel Supabase di pengaturan environment Vercel. Tambahkan URL deployment ke pengaturan redirect Supabase. Konfigurasi rute langsung ada di `vercel.json`. [Vite di Vercel](https://vercel.com/docs/frameworks/frontend/vite)

## Struktur kode

- `src/account.ts` menyediakan repository akun dengan implementasi Supabase dan pratinjau lokal.
- `src/catalog.ts` menyimpan urutan kurikulum dan metadata tampilan.
- `src/pose.ts`, `hold.ts`, `Training.tsx`, dan `Camera.tsx` menangani pembacaan JSON, pencocokan, timer, dan kamera.
- `src/PoseImage.tsx` dan `voice.ts` menangani ilustrasi serta panduan suara.
