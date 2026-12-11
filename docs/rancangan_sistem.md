# Rancangan Sistem: SPK Pemilihan Lokasi Usaha Kuliner (Tugas Kelompok No. 3)

Gambar siap tempel ada di `docs/diagram/*.png`. Versi interaktif ada di menu **Diagram** aplikasi atau `public/diagram/*.html`. Untuk mengubah diagram, sunting `scripts/diagrams.py`, jalankan `python scripts/diagrams.py`, lalu ekspor ulang PNG.

## 1. Diagram Konteks (`konteks.png`)

Sistem dipandang sebagai satu proses: **0 · SPK Lokasi Kuliner**. Aplikasi dipakai tanpa akun, sehingga hanya ada satu entitas eksternal, yaitu **Pengguna**:

| Data masuk dari pengguna | Data keluar ke pengguna |
|---|---|
| Kriteria, jenis, bobot, arti skor 1–5 | Daftar kriteria dan bobot ternormalisasi |
| Skor lokasi (C1–C6) dan keputusan manual narasumber | Peringkat WP, label, laporan CSV |
| Perintah melatih model | Hasil evaluasi dan laporan CSV |
| Nilai kriteria lokasi baru (mode pengguna) | Label prediksi Rendah/Sedang/Tinggi |

Bobot dan keputusan manual berasal dari narasumber, lalu dimasukkan oleh pengguna.

## 2. DFD Level 1 (`dfd.png`)

| Proses | Masukan | Keluaran | Penyimpanan |
|---|---|---|---|
| 1. Kelola kriteria | Kriteria, jenis, bobot, arti skor 1–5 dari pengguna | Definisi kriteria | D1 Kriteria/Skala |
| 2. Nilai lokasi | Skor per kriteria dan keputusan manual dari pengguna | Rekaman penilaian | D2 Observasi/Skor |
| 3. Hitung WP | D1, D2, D4 Lokasi | Vektor S, V, label, peringkat, laporan CSV | — |
| 4. Latih CART & BPNN | Skor dan label WP | Model terpilih dan metrik evaluasi | D3 Model aktif |
| 5. Prediksi | Nilai kriteria dari pengguna dan D3 | Label prediksi | — |

D4 adalah katalog 70 lokasi OSM ditambah 2 lokasi narasumber.

## 3. ERD dan normalisasi sampai 3NF (`erd.png`)

Lima entitas: `places`, `criteria`, `scales`, `observations`, `scores`. Definisi lengkap ada di `schema.sql`.

**Bentuk awal (tidak normal).** Bayangkan satu lembar penilaian: *lokasi, alamat, koordinat, kriteria 1, jenis 1, bobot 1, skor 1, arti skor 1, kriteria 2, …*. Ada kelompok kolom berulang, dan data kriteria serta lokasi tersalin di setiap baris.

**1NF.** Kelompok berulang dipecah menjadi baris: satu baris per (observasi, kriteria), dengan nilai atomik.

**2NF.** Kunci baris adalah (observasi, kriteria). Atribut yang hanya bergantung pada sebagian kunci dipindahkan:
- data lokasi bergantung pada lokasi, bukan pada kriteria → tabel `observations` dan `places`;
- nama, jenis dan bobot bergantung pada kriteria → tabel `criteria`.

**3NF.** Ketergantungan transitif dihapus:
- arti skor ("10–24 orang") bergantung pada (kriteria, skor), bukan pada observasi → tabel `scales`;
- `scores` hanya menyimpan skor yang dipilih, dengan kunci asing gabungan (criterion_id, score) ke `scales`.

Nilai S, V, label dan peringkat **tidak disimpan** karena merupakan turunan dan selalu dihitung ulang dari skor dan bobot.

**Tabel skala dipisah dari tabel penilaian.** `scales` (definisi skala per kriteria) dan `scores` (nilai yang diberikan pada observasi) adalah dua tabel berbeda. Ini memenuhi ketentuan tugas.

## 4. Use Case (`use-case.png`)

Satu aktor, **Pengguna**, menjalankan seluruh use case tanpa login:

1. Kelola kriteria, skala dan bobot (CRUD)
2. Nilai lokasi dan keputusan manual narasumber
3. Lihat peringkat WP dan rincian perhitungan
4. Latih dan bandingkan CART & BPNN
5. Lihat evaluasi dan ekspor laporan CSV
6. Mode pengguna: masukkan nilai kriteria, terima label prediksi
