# Lokasi kuliner sekitar Kampus I UIN Malang

**70 lokasi bernama** berada dalam radius 2.000 meter dari Rektorat. `lokasi_kuliner_uin.csv` diurutkan dari lokasi terdekat. `kandidat_tanpa_nama.csv` berisi 5 objek lain yang memiliki tag kuliner tetapi tidak memiliki nama. Keduanya menggunakan UTF-8 dan pemisah koma.

## Titik acuan dan metode

Titik acuan WGS84 **-7.9508565, 112.6081356** adalah pusat kotak pembatas [gedung Rektorat](https://www.openstreetmap.org/way/395873080). Uji titik-dalam-poligon mengonfirmasi titik itu berada di dalam gedung. [Laman kampus UIN](https://uin-malang.ac.id/id/campus) menyebut Rektorat sebagai bagian Kampus I, Jl. Gajayana No. 50, Dinoyo, Malang.

Tanggal akses: **2026-12-05**. Karena Overpass tidak memberikan hasil, data diunduh dari [API peta OSM](https://api.openstreetmap.org/api/0.6/map?bbox=112.58990,-7.96900,112.59920,-7.95980). Tautan itu adalah petak pertama. Untuk mereproduksi 16 petak, mulai dari sudut barat daya (112.58990, -7.96900); geser ke timur 0,00930° dan ke utara 0,00920° per petak dalam kisi 4 × 4. Urutan parameter `bbox`: barat, selatan, timur, utara.

Seleksi menggunakan `amenity` bernilai `restaurant`, `cafe`, `fast_food`, `food_court`, `ice_cream`, `bar`, atau `pub`; atau `shop` bernilai `bakery`, `pastry`, atau `ice_cream`. Untuk node dipakai koordinat asli; untuk way dipakai pusat kotak pembatas simpul. Jarak garis lurus dihitung dengan Haversine (jari-jari bumi 6.371.000 m); batas diterapkan sebelum pembulatan dua desimal. Kotak unduhan hanya untuk pengambilan data, bukan batas seleksi.

## Seleksi dan pemeriksaan

Dari 79 kemunculan kandidat dalam radius, penggabungan berdasarkan pasangan tipe dan ID menghasilkan 77 objek. Selain 5 objek tanpa nama, dua objek bernama dikeluarkan: [Gerbang Keluar UB Watugong](https://www.openstreetmap.org/node/11160655965) karena namanya menunjuk gerbang, dan [salinan Aventree Bbq Resto](https://www.openstreetmap.org/node/7203058285) karena namanya identik dengan [objek yang dipakai](https://www.openstreetmap.org/node/7130910985) berjarak sekitar 2 m. Pasangan Mixue dan pasangan Mie Gacoan masing-masing berjarak lebih dari 1 km sehingga dipertahankan sebagai lokasi berbeda.

| Kategori | Lokasi |
|---|---:|
| Restoran | 25 |
| Kafe | 22 |
| Makanan cepat saji | 16 |
| Pusat jajanan | 6 |
| Toko roti | 1 |

Sebanyak 51 lokasi tidak memiliki alamat yang dapat disalin. Alamat parsial dipertahankan tanpa melengkapi dari perkiraan. Tidak ada tambahan lokasi dari sumber lain. Data mencerminkan pemetaan OSM saat akses; keberadaan dan jam operasional tidak diverifikasi di lapangan.

## Kamus data

| Kolom | Arti |
|---|---|
| `record_id` | ID baris dalam berkas (K: utama; X: tanpa nama). |
| `nama_lokasi` | Nama pada tag name. |
| `kategori` | Kategori Indonesia berdasarkan tag sumber. |
| `alamat` | Alamat penuh atau komponen alamat dari objek OSM. |
| `latitude` | Lintang WGS84, derajat desimal. |
| `longitude` | Bujur WGS84, derajat desimal. |
| `jarak_dari_titik_referensi_meter` | Jarak garis lurus ke Rektorat, dalam meter. |
| `sumber_jenis` | Penyedia data lokasi. |
| `osm_type` | Jenis objek OSM. |
| `osm_id` | ID numerik dalam jenis objek tersebut. |
| `tag_osm_atau_bukti_kategori` | Pasangan kunci dan nilai tag yang menentukan kategori. |
| `source_url` | Tautan objek sumber. |
| `tanggal_akses` | Tanggal pengambilan, format YYYY-MM-DD. |
| `atribusi_lisensi` | Pemilik atribusi dan lisensi. |
| `catatan_data_kosong` | Keterangan untuk nama atau alamat yang kosong. |

## Lisensi

© OpenStreetMap contributors. Basis data turunan ini tersedia menurut [Open Database License 1.0](https://opendatacommons.org/licenses/odbl/1-0/). Saat mendistribusikan kembali, pertahankan [atribusi OpenStreetMap](https://www.openstreetmap.org/copyright) dan ikuti ketentuan berbagi serupa untuk basis data turunan.
