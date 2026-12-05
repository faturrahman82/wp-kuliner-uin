"""Render the four standalone report figures from their labels and relationships."""
from html import escape
from pathlib import Path

DEST = Path(__file__).resolve().parents[1] / "public" / "diagram"
DEST.mkdir(parents=True, exist_ok=True)


def text(x, y, value, size=16, anchor="middle"):
    return f'<text x="{x}" y="{y}" text-anchor="{anchor}" font-size="{size}" fill="#2d3142">{escape(value)}</text>'


def box(x, y, w, h, title, subtitle="", focal=False, oval=False):
    color = "#f6e4da" if focal else "#fffdfa"
    if oval:
        shape = f'<ellipse cx="{x+w/2}" cy="{y+h/2}" rx="{w/2}" ry="{h/2}" fill="{color}" stroke="#4f5d75"/>'
    else:
        shape = f'<rect x="{x}" y="{y}" width="{w}" height="{h}" rx="6" fill="{color}" stroke="#4f5d75"/>'
    middle = y+h/2
    return shape + text(x+w/2, middle+(0 if subtitle else 5), title) + (text(x+w/2, middle+21, subtitle, 13) if subtitle else "")


def edge(x, y, end, label="", directed=True):
    arrow = ' marker-end="url(#arrow)"' if directed else ""
    return f'<path d="M{x} {y} H{end}" fill="none" stroke="#4f5d75"{arrow}/>' + (text((x+end)/2, y-9, label, 13) if label else "")


def write(slug, title, desc, content, height, note):
    svg = f'''<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 960 {height}" role="img" aria-labelledby="{slug}-title {slug}-desc"><title id="{slug}-title">{title}</title><desc id="{slug}-desc">{desc}</desc><defs><marker id="arrow" viewBox="0 0 8 8" refX="8" refY="4" markerWidth="8" markerHeight="8" orient="auto"><path d="M0 0L8 4L0 8Z" fill="#4f5d75"/></marker></defs>{content}</svg>'''
    doc = f'''<!doctype html><html lang="id"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>{title} | Atlas Kuliner</title><style>*{{box-sizing:border-box}}body{{background:#faf7f1;color:#2d3142;font:17px/1.55 system-ui,sans-serif;margin:4vw auto;padding:0 4vw;max-width:1160px}}h1{{font:normal clamp(36px,6vw,68px) Georgia,serif;margin:28px 0 0}}p{{max-width:78ch}}figure{{margin:28px 0;border-block:1px solid #aaa;padding:18px 0;overflow-x:auto}}svg{{display:block;width:100%;min-width:960px}}small{{color:#4f5d75}}@media print{{body{{padding:0}}svg{{min-width:0}}figure{{overflow:visible}}}}</style></head><body><main><small>Atlas Kuliner / Rancangan sistem</small><h1>{title}</h1><p>{desc}</p><figure tabindex="0" aria-label="{title}">{svg}</figure><p>{note}</p></main></body></html>'''
    (DEST / f"{slug}.html").write_text(doc, encoding="utf-8")


rows = [("Admin", "Kriteria & skala", "Status konfigurasi"), ("Penilai", "Observasi", "Peringkat WP"),
        ("Pimpinan", "Permintaan laporan", "Laporan hasil"), ("Pengguna", "Nilai kriteria", "Label prediksi")]
parts = []
for i, (actor, incoming, outgoing) in enumerate(rows):
    y = 20 + i*108
    parts.extend([edge(196,y+28,548,incoming),edge(548,y+68,196,outgoing),box(24,y,172,88,actor)])
parts.append(box(548,20,356,412,"0 · SPK Lokasi Kuliner","Weighted Product dan klasifikasi",True))
write("konteks","Diagram Konteks","Empat aktor bertukar data dengan satu sistem pemilihan lokasi usaha kuliner.","".join(parts),456,"Arah panah menunjukkan pengirim dan penerima data. Katalog awal berasal dari berkas lokasi OSM yang diimpor saat penyiapan sistem.")

stages = [
    ("Admin","Kriteria & skala","1. Kelola kriteria","Definisi, jenis, bobot","D1 · Kriteria / Skala"),
    ("Penilai","Nilai & keputusan","2. Catat observasi","Rekaman penilaian","D2 · Observasi / Skor"),
    ("D1 + D2 + Lokasi","Skor dan bobot","3. Hitung WP","S, V, label, peringkat","Penilai / Pimpinan"),
    ("3. Hitung WP","Nilai & label WP","4. Latih dan uji","Model terpilih","D3 · Model aktif"),
    ("Pengguna + D3","Nilai dan model","5. Prediksi","Label prediksi","Pengguna")]
parts=[]
for i,(src,a,process,b,dest) in enumerate(stages):
    y=24+i*92
    parts.extend([edge(200,y+36,382,a),edge(578,y+36,756,b),box(8,y,192,68,src),
                  box(382,y,196,68,process,focal=i==2),box(756,y,196,68,dest)])
write("dfd","DFD Level 1","Lima proses mengubah definisi kriteria dan penilaian lapangan menjadi laporan serta prediksi.","".join(parts),492,"Admin memicu pelatihan; hasil evaluasi dibaca pimpinan. D3 berada di memori proses Node.js. Katalog lokasi menjadi referensi saat observasi dicatat.")

parts=[]
relations=[("accounts","PK id · username · role","mencatat","observations","PK id · FK recorded_by"),
           ("places","PK id · nama · koordinat","menjadi objek","observations","FK place_id · respondent"),
           ("observations","PK id · manual_label","memiliki","scores","PK observation_id + criterion_id"),
           ("criteria","PK id · name · kind · weight","mendefinisikan","scales","PK criterion_id + score"),
           ("scales","PK criterion_id + score","dipilih pada","scores","FK criterion_id + score")]
for i,(a,aa,verb,b,bb) in enumerate(relations):
    y=20+i*84
    parts.extend([edge(332,y+36,628,verb,False),text(350,y+56,"1",13),text(594,y+56,"0..*",13),
                  box(20,y,312,68,a,aa),box(628,y,312,68,b,bb)])
write("erd","ERD","Enam entitas menyimpan identitas penilai, lokasi, kriteria, skala, observasi dan skor.","".join(parts),448,"Entitas dengan nama sama merujuk tabel yang sama. Pasangan lokasi–responden unik. Definisi skala bergantung pada kriteria dan skor; nilai observasi merujuk skala tersebut. S, V dan peringkat diturunkan, bukan disalin ke tabel lokasi.")

parts=['<rect x="356" y="16" width="576" height="400" fill="none" stroke="#4f5d75"/>',text(644,40,"SPK pemilihan lokasi usaha kuliner")]
for i,(actor,activity) in enumerate([("Admin","Kelola kriteria, skala dan bobot"),("Admin","Latih dan bandingkan dua model"),("Admin / Penilai","Catat observasi lokasi"),("Admin / Penilai / Pimpinan","Lihat peringkat, evaluasi dan ekspor CSV"),("Pengguna","Prediksi label lokasi")]):
    y=56+i*72
    parts.extend([text(40,y+32,actor,16,"start"),edge(272,y+28,404,directed=False),box(404,y,480,56,activity,oval=True)])
write("use-case","Use Case","Aktor di sebelah kiri terhubung dengan kegiatan yang boleh dilakukan pada aplikasi.","".join(parts),440,"Kegiatan pengelolaan, pencatatan dan laporan memerlukan login. Katalog dan prediksi dapat digunakan tanpa akun; prediksi membutuhkan model aktif.")
