# Atlas Kuliner

Aplikasi lokal SPK lokasi usaha kuliner Kampus I UIN Malang. Antarmuka HTML/CSS dan JavaScript, Express di Node.js, serta MySQL 8. Direktori publik menggunakan 70 lokasi dari CSV kelompok, bukan data penilaian. Atribusi dan metode pengumpulan ada di `data/ringkasan_kuliner_uin.md`.

## Menjalankan

Gunakan Node.js 24 dan MySQL 8 yang aktif. Dari direktori ini:

```powershell
npm install      # sekali saja: memasang paket
npm run setup    # sekali saja: membuat database, 72 lokasi, akun bawaan, kriteria dan data awal
npm start        # menyalakan web di http://127.0.0.1:3000
```

**Login:** di beranda pilih tombol *Masuk sebagai Admin / Penilai / Pimpinan*. Akun bawaan (dari `akun-bawaan.json`): `admin`/`admin123`, `penilai`/`penilai123`, `pimpinan`/`pimpinan123`. Akun ini hanya untuk demo lokal. Akun tambahan tetap bisa dibuat dengan `.\buat-akun.ps1 -Nama <nama> -Peran admin|penilai|pimpinan`.

Jika kebijakan PowerShell melarang skrip lokal, gunakan `powershell -ExecutionPolicy RemoteSigned -File .\buat-akun.ps1 -Nama <nama> -Peran admin`.

Pengaturan koneksi melalui environment `DB_HOST`, `DB_PORT`, `DB_USER`, `DB_PASSWORD`, `DB_NAME`, dan `PORT`. Bawaan untuk Laragon lokal: `127.0.0.1:3306`, pengguna `root`, database khusus `spk_kuliner_uas`. Berjalan di MySQL 8 maupun MariaDB 10.6+ (bawaan sebagian versi Laragon/XAMPP). Setup membuat database/tabel yang belum ada, memperbarui tabel versi lama (koordinat boleh kosong, label manual tiga kelas), lalu mengimpor 70 lokasi OSM dan 2 lokasi narasumber (`data/lokasi_narasumber.csv`) tanpa menggandakan lokasi. Akun database untuk setup perlu hak membuat database dan tabel. Server hanya mendengarkan pada loopback; sesi dan model aktif tersimpan di memori dan perlu login/pelatihan ulang setelah restart.

## Alur penggunaan

Buka `http://127.0.0.1:3000`. Beranda menampilkan alur langkah 1–5 beserta statusnya, dan setiap halaman langkah punya kotak penjelasan **Apa yang dilakukan · Siapa · Hasilnya** serta tombol ke langkah berikutnya. Langkah 1–4 butuh login (formulir login ada di beranda); langkah 5 terbuka untuk umum.

1. **Kriteria** (admin) — masukkan 5–6 kriteria, bobot positif, jenis benefit/cost, dan arti skor 1–5 **berdasarkan konfirmasi narasumber**. Untuk cost, 5 berarti beban paling tinggi.
2. **Penilaian** (admin, penilai) — pilih lokasi lalu pilih skor tiap kriteria. Tidak ada kode responden: satu lokasi = satu penilaian. Memilih lokasi yang sudah dinilai (bertanda ✓) otomatis mengisi skor lamanya, dan menyimpan ulang akan memperbaruinya. Kolom opsional *Keputusan narasumber* diisi hanya jika narasumber memberi labelnya sendiri.
3. **Hasil WP** — sistem menghitung S = ∏ skor^w (w negatif untuk cost) dan V = S / ΣS, mengurutkan lokasi, lalu memberi label: sepertiga teratas V = Tinggi, tengah = Sedang, terbawah = Rendah (sama dengan PERCENTRANK di Excel kelompok). Laporan dapat diunduh sebagai CSV.
4. **Model** (admin melatih) — setelah minimal 60 lokasi berlabel, label WP dipakai melatih **pohon keputusan (CART)** dan **backpropagation (BPNN**: 1 lapisan tersembunyi 10 neuron sigmoid, softmax, learning rate 0,1, 1.000 epoch) dengan split 70:30 dan 80:20 berbasis seed. Ringkasan akurasi tampil di atas; confusion matrix, precision, recall dan F1 per kelas ada di bagian *Rincian evaluasi* dan CSV. Model dengan akurasi 80:20 tertinggi (CART jika seri) dilatih ulang dengan seluruh data untuk prediksi. Akurasi mengukur seberapa baik model meniru aturan WP, bukan bukti kelayakan bisnis.
5. **Prediksi** (tanpa login) — pilih skor tiap kriteria tanpa mengisi bobot; model menampilkan label Tinggi/Sedang/Rendah beserta artinya.

Model tersimpan di memori: latih ulang setelah server dinyalakan ulang atau setelah kriteria/penilaian berubah.

## Data estimasi tim

`npm run impor-estimasi -- <akun admin/penilai>` mengisi 6 kriteria awal dari `data/kriteria_awal.json` (hanya jika tabel kriteria masih kosong) dan 72 penilaian (satu per lokasi) dari `data/data_kriteria_lokasi.csv`. Nilai C1, C2, C4 dan C5 di berkas itu adalah **estimasi** dari bukti daring, wawancara dan aturan per zona; C3 dan C6 dihitung dari koordinat OSM. Metode dan sumbernya ada di lembar Excel kelompok (tab Metode Estimasi). Perintah dapat dijalankan ulang tanpa menggandakan data. `data/keputusan_manual_narasumber.csv` adalah daftar 12 lokasi yang perlu dinilai narasumber tanpa melihat hasil WP.

Notebook pelatihan dan evaluasi (nomor 5–7 tugas kelompok) ada di `notebook/spk_wp_kuliner_model.ipynb` dan memakai berkas data yang sama.

## Diagram

Empat berkas HTML dengan SVG tertanam tersedia di `public/diagram/`. Dapat dibuka langsung tanpa MySQL atau melalui menu Diagram. Untuk memperbarui setelah mengubah struktur: sunting `scripts/diagrams.py` dan jalankan `python scripts/diagrams.py`. Definisi tabel dan kunci asing berada di `schema.sql`. Versi PNG untuk laporan ada di `docs/diagram/` (ekspor ulang dengan `rsvg-convert` setelah mengubah diagram), dan penjelasan tiap diagram serta langkah normalisasi sampai 3NF ada di `docs/rancangan_sistem.md`.
