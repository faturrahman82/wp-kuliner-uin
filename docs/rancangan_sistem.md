# Rancangan Sistem: SPK Pemilihan Lokasi Usaha Kuliner (Tugas Kelompok No. 3)

Gambar siap tempel ada di `docs/diagram/*.png`. Versi interaktif ada di menu **Diagram** aplikasi atau `public/diagram/*.html`. Untuk mengubah diagram, sunting `scripts/diagrams.py`, jalankan `python scripts/diagrams.py`, lalu ekspor ulang PNG.

## 1. Diagram Konteks (`konteks.png`)

Sistem dipandang sebagai satu proses: **0 · SPK Lokasi Kuliner**. Ada empat entitas eksternal:

| Entitas | Data masuk ke sistem | Data keluar dari sistem |
|---|---|---|
| Admin | Kriteria, skala, bobot; perintah melatih model | Status konfigurasi dan hasil evaluasi |
| Penilai | Penilaian lokasi (skor C1–C6) dan keputusan manual narasumber | Peringkat WP |
| Pimpinan | Permintaan laporan | Laporan CSV peringkat dan evaluasi |
| Pengguna umum | Nilai kriteria (mode pengguna) | Label prediksi Rendah/Sedang/Tinggi |

## 2. DFD Level 1 (`dfd.png`)

| Proses | Masukan | Keluaran | Penyimpanan |
|---|---|---|---|
| 1. Kelola kriteria | Kriteria, jenis, bobot, arti skor 1–5 dari admin | Definisi kriteria | D1 Kriteria/Skala |
| 2. Nilai lokasi | Skor per kriteria dan keputusan manual dari penilai | Rekaman penilaian | D2 Observasi/Skor |
| 3. Hitung WP | D1, D2, D4 Lokasi | Vektor S, V, label, peringkat, laporan CSV | — |
| 4. Latih CART & BPNN | Skor dan label WP | Model terpilih dan metrik evaluasi | D3 Model aktif |
| 5. Prediksi | Nilai kriteria dari pengguna dan D3 | Label prediksi | — |

D4 adalah katalog 70 lokasi OSM ditambah 2 lokasi narasumber.

## 3. ERD dan normalisasi sampai 3NF (`erd.png`)

Enam entitas: `accounts`, `places`, `criteria`, `scales`, `observations`, `scores`. Definisi lengkap ada di `schema.sql`.

**Bentuk awal (tidak normal).** Bayangkan satu lembar penilaian: *lokasi, alamat, koordinat, penilai, peran penilai, kriteria 1, jenis 1, bobot 1, skor 1, arti skor 1, kriteria 2, …*. Ada kelompok kolom berulang, dan data kriteria serta lokasi tersalin di setiap baris.

**1NF.** Kelompok berulang dipecah menjadi baris: satu baris per (observasi, kriteria), dengan nilai atomik.

**2NF.** Kunci baris adalah (observasi, kriteria). Atribut yang hanya bergantung pada sebagian kunci dipindahkan:
- data lokasi dan penilai bergantung pada observasi → tabel `observations`, `places`, `accounts`;
- nama, jenis dan bobot bergantung pada kriteria → tabel `criteria`.

**3NF.** Ketergantungan transitif dihapus:
- arti skor ("10–24 orang") bergantung pada (kriteria, skor), bukan pada observasi → tabel `scales`;
- `scores` hanya menyimpan skor yang dipilih, dengan kunci asing gabungan (criterion_id, score) ke `scales`;
- peran bergantung pada akun, bukan pada observasi → tetap di `accounts`.

Nilai S, V, label dan peringkat **tidak disimpan** karena merupakan turunan dan selalu dihitung ulang dari skor dan bobot.

**Tabel skala dipisah dari tabel penilaian.** `scales` (definisi skala per kriteria) dan `scores` (nilai yang diberikan pada observasi) adalah dua tabel berbeda. Ini memenuhi ketentuan tugas.

## 4. Use Case (`use-case.png`)

| Aktor | Use case |
|---|---|
| Admin, Penilai, Pimpinan | Login berbasis peran; lihat peringkat WP dan evaluasi; ekspor laporan CSV |
| Admin | Kelola kriteria, skala dan bobot (CRUD); latih dan bandingkan CART & BPNN |
| Admin, Penilai | Nilai lokasi dan keputusan manual narasumber |
| Pengguna umum | Mode pengguna: masukkan nilai kriteria, terima label prediksi |
