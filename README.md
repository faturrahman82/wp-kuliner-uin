# Atlas Kuliner

Aplikasi lokal SPK lokasi usaha kuliner Kampus I UIN Malang. Antarmuka HTML/CSS dan JavaScript, Express di Node.js, serta MySQL 8. Direktori publik menggunakan 70 lokasi dari CSV kelompok, bukan data penilaian. Atribusi dan metode pengumpulan ada di `data/ringkasan_kuliner_uin.md`.

## Menjalankan

Gunakan Node.js 24 dan MySQL 8 yang aktif. Dari direktori ini:

```powershell
npm ci
npm run setup
.\buat-akun.ps1 -Nama pengelola -Peran admin
npm run impor-estimasi -- pengelola   # opsional: 6 kriteria awal + 72 data estimasi tim
npm start
```

Buka `http://127.0.0.1:3000`. Untuk akun lain jalankan `buat-akun.ps1` dengan peran `penilai` atau `pimpinan`. Skrip meminta kata sandi lewat input tersembunyi. Tidak ada akun atau kata sandi bawaan aplikasi. Jika kebijakan PowerShell melarang skrip lokal, gunakan `powershell -ExecutionPolicy RemoteSigned -File .\buat-akun.ps1 -Nama pengelola -Peran admin`.

Pengaturan koneksi melalui environment `DB_HOST`, `DB_PORT`, `DB_USER`, `DB_PASSWORD`, `DB_NAME`, dan `PORT`. Bawaan untuk Laragon lokal: `127.0.0.1:3306`, pengguna `root`, database khusus `spk_kuliner_uas`. Berjalan di MySQL 8 maupun MariaDB 10.6+ (bawaan sebagian versi Laragon/XAMPP). Setup membuat database/tabel yang belum ada, memperbarui tabel versi lama (koordinat boleh kosong, label manual tiga kelas), lalu mengimpor 70 lokasi OSM dan 2 lokasi narasumber (`data/lokasi_narasumber.csv`) tanpa menggandakan lokasi. Akun database untuk setup perlu hak membuat database dan tabel. Server hanya mendengarkan pada loopback; sesi dan model aktif tersimpan di memori dan perlu login/pelatihan ulang setelah restart.

## Alur penggunaan

1. Admin memasukkan 5–6 kriteria, bobot positif, jenis benefit/cost, dan arti kelima skor **berdasarkan konfirmasi narasumber**. Skor selalu 1–5. Untuk cost, 5 berarti beban paling tinggi, bukan lokasi paling baik. Periksa dahulu arti skor sebelum mengubah definisi yang sudah digunakan.
2. Penilai memasukkan kode responden, lokasi dan semua skor. Satu pasangan responden–lokasi adalah satu observasi; penilai asal atau admin dapat memperbaruinya. Jika menambah kriteria, data lama harus dilengkapi sebelum masuk peringkat. Jumlah observasi bukan jumlah lokasi unik. Konfirmasi unit analisis dengan dosen. Respons Google Form dapat dicatat melalui formulir ini; tidak ada sinkronisasi otomatis.
3. Halaman Perhitungan WP menghitung S dari perkalian skor berpangkat bobot ternormalisasi (eksponen negatif untuk cost), lalu V = S / jumlah S. Peringkat diambil per **observasi**, bukan agregat seluruh responden per lokasi. **Aturan label**: sepertiga teratas nilai V = Tinggi, sepertiga tengah = Sedang, sepertiga terbawah = Rendah (sama dengan rumus PERCENTRANK di lembar Excel kelompok), sehingga ketiga kelas seimbang untuk pelatihan model. Konfirmasi aturan ini dengan narasumber sebelum memakai hasil akademis. Keputusan manual narasumber (Rendah/Sedang/Tinggi) dicatat secara independen di halaman Observasi untuk pembanding.
4. Setelah ada minimal 60 observasi lengkap, admin melatih **pohon keputusan (CART)** dan **backpropagation (BPNN)** untuk kedua split. BPNN: 1 lapisan tersembunyi 10 neuron sigmoid, keluaran softmax, learning rate 0,1, 1.000 epoch, skor diskalakan ke 0–1. Pembagian acak berbasis seed dan dikelompokkan menurut **lokasi**, sehingga 70:30/80:20 adalah proporsi lokasi; jumlah baris aktual ditampilkan. Ketiga kelas harus terdapat dalam data latih. Confusion matrix, akurasi, precision, recall dan F1 per kelas dihitung hanya dari set uji dan dapat diunduh sebagai CSV. Halaman Evaluasi juga membandingkan label WP dan prediksi model dengan keputusan manual narasumber. Hasil adalah ukuran sejauh mana model meniru aturan WP, bukan bukti kelayakan bisnis nyata. Model dengan akurasi lebih tinggi pada split 80:20 dilatih kembali dengan seluruh data untuk mode pengguna (CART jika seri).
5. **Mode pengguna** (halaman Prediksi) dapat dipakai tanpa akun: pengguna cukup memilih skor tiap kriteria tanpa mengisi bobot, lalu model memberi label Rendah/Sedang/Tinggi. Perubahan kriteria atau dataset membuat model lama tidak berlaku. Pengguna terautentikasi dapat mengekspor laporan peringkat (CSV, termasuk skor tiap kriteria) dan hasil evaluasi (CSV).

## Data estimasi tim

`npm run impor-estimasi -- <akun admin/penilai>` mengisi 6 kriteria awal dari `data/kriteria_awal.json` (hanya jika tabel kriteria masih kosong) dan 72 observasi berkode responden `ESTIMASI-TIM` dari `data/data_kriteria_lokasi.csv`. Nilai C1, C2, C4 dan C5 di berkas itu adalah **estimasi** dari bukti daring, wawancara dan aturan per zona; C3 dan C6 dihitung dari koordinat OSM. Metode dan sumbernya ada di lembar Excel kelompok (tab Metode Estimasi). Perintah dapat dijalankan ulang tanpa menggandakan data. `data/keputusan_manual_narasumber.csv` adalah daftar 12 lokasi yang perlu dinilai narasumber tanpa melihat hasil WP.

Notebook pelatihan dan evaluasi (nomor 5–7 tugas kelompok) ada di `notebook/spk_wp_kuliner_model.ipynb` dan memakai berkas data yang sama.

## Diagram

Empat berkas HTML dengan SVG tertanam tersedia di `public/diagram/`. Dapat dibuka langsung tanpa MySQL atau melalui menu Diagram. Untuk memperbarui setelah mengubah struktur: sunting `scripts/diagrams.py` dan jalankan `python scripts/diagrams.py`. Definisi tabel dan kunci asing berada di `schema.sql`. Versi PNG untuk laporan ada di `docs/diagram/` (ekspor ulang dengan `rsvg-convert` setelah mengubah diagram), dan penjelasan tiap diagram serta langkah normalisasi sampai 3NF ada di `docs/rancangan_sistem.md`.
