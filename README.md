# Atlas Kuliner

Aplikasi lokal SPK lokasi usaha kuliner Kampus I UIN Malang. Antarmuka HTML/CSS dan JavaScript, Express di Node.js, serta MySQL 8. Direktori publik menggunakan 70 lokasi dari CSV kelompok, bukan data penilaian. Atribusi dan metode pengumpulan ada di `data/ringkasan_kuliner_uin.md`.

## Menjalankan

Gunakan Node.js 24 dan MySQL 8 yang aktif. Dari direktori ini:

```powershell
npm ci
npm run setup
.\buat-akun.ps1 -Nama pengelola -Peran admin
npm start
```

Buka `http://127.0.0.1:3000`. Untuk akun lain jalankan `buat-akun.ps1` dengan peran `penilai` atau `pimpinan`. Skrip meminta kata sandi lewat input tersembunyi. Tidak ada akun atau kata sandi bawaan aplikasi. Jika kebijakan PowerShell melarang skrip lokal, gunakan `powershell -ExecutionPolicy RemoteSigned -File .\buat-akun.ps1 -Nama pengelola -Peran admin`.

Pengaturan koneksi melalui environment `DB_HOST`, `DB_PORT`, `DB_USER`, `DB_PASSWORD`, `DB_NAME`, dan `PORT`. Bawaan untuk Laragon lokal: `127.0.0.1:3306`, pengguna `root`, database khusus `spk_kuliner_uas`. Setup membuat database/tabel yang belum ada dan mengimpor sumber tanpa menggandakan lokasi. Akun database untuk setup perlu hak membuat database dan tabel. Server hanya mendengarkan pada loopback; sesi dan model aktif tersimpan di memori dan perlu login/pelatihan ulang setelah restart.

## Alur penggunaan

1. Admin memasukkan 5–6 kriteria, bobot positif, jenis benefit/cost, dan arti kelima skor **berdasarkan konfirmasi narasumber**. Skor selalu 1–5. Untuk cost, 5 berarti beban paling tinggi, bukan lokasi paling baik. Periksa dahulu arti skor sebelum mengubah definisi yang sudah digunakan.
2. Penilai memasukkan kode responden, lokasi dan semua skor. Satu pasangan responden–lokasi adalah satu observasi; penilai asal atau admin dapat memperbaruinya. Jika menambah kriteria, data lama harus dilengkapi sebelum masuk peringkat. Jumlah observasi bukan jumlah lokasi unik. Konfirmasi unit analisis dengan dosen. Respons Google Form dapat dicatat melalui formulir ini; tidak ada sinkronisasi otomatis.
3. Halaman Perhitungan WP menghitung S dari perkalian skor berpangkat bobot ternormalisasi (eksponen negatif untuk cost), lalu V = S / jumlah S. Peringkat diambil per **observasi**, bukan agregat seluruh responden per lokasi. **Aturan label usulan**: S minimal sebesar S profil acuan dengan semua skor 3 menghasilkan “Prioritas”, sisanya “Nonprioritas”. Konfirmasi dasar ambang dengan narasumber sebelum memakai hasil akademis. Keputusan manual dicatat secara independen untuk pembanding.
4. Setelah ada minimal 60 observasi lengkap, admin melatih CART dan KNN (k=3) untuk kedua split. Pembagian acak berbasis seed dan dikelompokkan menurut **lokasi**, sehingga 70:30/80:20 adalah target proporsi lokasi; jumlah baris aktual ditampilkan. Kedua kelas harus terdapat dalam data latih. Matriks dan metrik dihitung hanya dari set uji; hasil adalah ukuran sejauh mana model meniru aturan WP, bukan bukti kelayakan bisnis nyata. Model dengan akurasi lebih tinggi pada split 80:20 dilatih kembali dengan seluruh data untuk mode pengguna (CART jika seri). Akurasi pembanding ini juga dipakai untuk pemilihan model, bukan evaluasi independen tambahan.
5. Pengguna umum dapat memprediksi tanpa bobot. Perubahan kriteria atau dataset pelatihan membuat model lama tidak berlaku. Pada halaman peringkat, pengguna terautentikasi dapat mengekspor CSV.

## Diagram

Empat berkas HTML dengan SVG tertanam tersedia di `public/diagram/`. Dapat dibuka langsung tanpa MySQL atau melalui menu Diagram. Untuk memperbarui setelah mengubah struktur: sunting `scripts/diagrams.py` dan jalankan `python scripts/diagrams.py`. Definisi tabel dan kunci asing berada di `schema.sql`.
