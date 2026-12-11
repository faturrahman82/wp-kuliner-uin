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


rows = [("Kriteria, jenis, bobot, arti skor", "Daftar kriteria & bobot normal"),
        ("Skor lokasi & keputusan narasumber", "Peringkat WP, label, laporan CSV"),
        ("Perintah latih model", "Hasil evaluasi & laporan CSV"),
        ("Nilai kriteria lokasi baru", "Label prediksi")]
parts = []
for i, (incoming, outgoing) in enumerate(rows):
    y = 20 + i*108
    parts.extend([edge(196,y+28,548,incoming),edge(548,y+68,196,outgoing)])
parts.append(box(24,20,172,412,"Pengguna","(tanpa login)"))
parts.append(box(548,20,356,412,"0 · SPK Lokasi Kuliner","Weighted Product dan klasifikasi",True))
write("konteks","Diagram Konteks","Satu entitas eksternal, yaitu pengguna, bertukar data dengan sistem pemilihan lokasi usaha kuliner.","".join(parts),456,"Aplikasi dipakai tanpa akun, sehingga semua kegiatan dilakukan oleh satu jenis pengguna. Bobot dan keputusan manual berasal dari narasumber dan dimasukkan oleh pengguna. Katalog awal berasal dari berkas lokasi OSM yang diimpor saat penyiapan sistem.")

stages = [
    ("Pengguna","Kriteria & skala","1. Kelola kriteria","Definisi, jenis, bobot","D1 · Kriteria / Skala"),
    ("Pengguna","Skor & keputusan","2. Nilai lokasi","Rekaman penilaian","D2 · Observasi / Skor"),
    ("D1 + D2 + D4 Lokasi","Skor dan bobot","3. Hitung WP","S, V, label, laporan CSV","Pengguna"),
    ("3. Hitung WP","Skor & label WP (3 kelas)","4. Latih CART & BPNN","Model terpilih","D3 · Model aktif"),
    ("Pengguna + D3","Nilai dan model","5. Prediksi","Label prediksi","Pengguna")]
def node(x, y, w, h, label, focal=False):
    if label[0].isdigit():
        return box(x, y, w, h, label, focal=focal, oval=True)
    if label.startswith("D") and "·" in label:
        code, name = [t.strip() for t in label.split("·", 1)]
        return (f'<path d="M{x+w} {y} H{x} V{y+h} H{x+w}" fill="#fffdfa" stroke="#4f5d75"/>'
                f'<path d="M{x+44} {y} V{y+h}" stroke="#4f5d75"/>' + text(x+22, y+h/2+5, code, 14) + text(x+44+(w-44)/2, y+h/2+5, name, 15))
    return box(x, y, w, h, label)


parts=[]
for i,(src,a,process,b,dest) in enumerate(stages):
    y=24+i*92
    parts.extend([edge(200,y+36,382,a),edge(578,y+36,756,b),node(8,y,192,68,src),
                  node(382,y,196,68,process,focal=i==2),node(756,y,196,68,dest)])
parts.append(text(480, 492, "Kotak = entitas eksternal · elips = proses · kotak terbuka = penyimpanan data (D1–D4)", 13))
write("dfd","DFD Level 1","Lima proses mengubah definisi kriteria dan penilaian lapangan menjadi laporan serta prediksi.","".join(parts),512,"Pengguna memicu pelatihan; hasil evaluasi (confusion matrix, akurasi, precision, recall, F1) ditampilkan dan dapat diekspor. D3 berada di memori proses Node.js. D4 (katalog lokasi) menjadi referensi saat lokasi dinilai. Label WP: sepertiga teratas V = Tinggi, tengah = Sedang, terbawah = Rendah.")

def entity(x, y, name, attrs, w=265):
    h = 40 + 19*len(attrs)
    out = [f'<rect x="{x}" y="{y}" width="{w}" height="{h}" rx="6" fill="#fffdfa" stroke="#4f5d75"/>',
           f'<rect x="{x}" y="{y}" width="{w}" height="30" rx="6" fill="#f6e4da" stroke="#4f5d75"/>',
           text(x+w/2, y+21, name, 15)]
    for i, a in enumerate(attrs):
        out.append(text(x+10, y+50+19*i, a, 12, "start"))
    return "".join(out)


def link(points, label, one, many):
    d = "M" + " L".join(f"{x} {y}" for x, y in points)
    (x1, y1), (x2, y2) = points[0], points[-1]
    if y1 == y2:
        mid = (x1+x2)/2
        tags = text(mid, y1-8, label, 12) + text(x1+10, y1+16, one, 12) + text(x2-14, y1+16, many, 12)
    else:
        mx, my = points[1][0], points[1][1]
        tags = (text((points[1][0]+points[2][0])/2, my-8, label, 12) + text(x1+10, y1+18, one, 12)
                + text(x2+18, y2-8, many, 12))
    return f'<path d="{d}" fill="none" stroke="#4f5d75"/>' + tags


E = {
    "observations": (10, 50, ["PK id", "FK place_id → places", "respondent (sumber penilaian)",
                               "manual_label: Rendah | Sedang | Tinggi", "unik (place_id, respondent)"]),
    "places": (347, 50, ["PK id", "name", "category", "address", "latitude, longitude",
                         "distance_m", "source_url (unik)"]),
    "criteria": (10, 330, ["PK id", "name (unik)", "kind: benefit | cost", "weight > 0"]),
    "scales": (347, 330, ["PK, FK criterion_id → criteria", "PK score (1–5)", "description"]),
    "scores": (685, 330, ["PK, FK observation_id → observations", "PK, FK criterion_id", "score",
                          "FK (criterion_id, score) → scales"]),
}
parts = [entity(x, y, n, a) for n, (x, y, a) in E.items()]
parts += [link([(275, 100), (347, 100)], "objek", "0..*", "1"),
          link([(275, 400), (347, 400)], "definisi", "1", "1..5"),
          link([(612, 400), (685, 400)], "dipilih pada", "1", "0..*"),
          link([(142, 185), (142, 270), (817, 270), (817, 330)], "memiliki", "1", "1..*")]
write("erd", "ERD", "Lima entitas dinormalisasi sampai 3NF: lokasi, kriteria, skala penilaian, observasi (penilaian lokasi) dan skor.", "".join(parts), 520,
      "Tabel skala penilaian (scales) dipisah dari tabel penilaian (scores): scores hanya menyimpan skor yang dipilih dan merujuk definisi skala lewat kunci asing gabungan. "
      "Semua atribut non-kunci bergantung penuh pada kunci primernya (2NF) dan tidak bergantung pada atribut non-kunci lain (3NF). S, V, label dan peringkat diturunkan saat perhitungan, tidak disimpan.")

acts=["Kelola kriteria, skala dan bobot (CRUD)","Nilai lokasi & keputusan narasumber","Lihat peringkat WP dan rincian perhitungan","Latih dan bandingkan CART & BPNN","Lihat evaluasi & ekspor laporan CSV","Mode pengguna: prediksi label lokasi baru"]
H=56+len(acts)*72
parts=[f'<rect x="356" y="16" width="576" height="{H-20}" fill="none" stroke="#4f5d75"/>',text(644,40,"SPK pemilihan lokasi usaha kuliner")]
cy=(16+H-4)/2
parts.append(f'<circle cx="150" cy="{cy-58}" r="16" fill="#fffdfa" stroke="#4f5d75"/><path d="M150 {cy-42} V{cy+8} M118 {cy-22} H182 M150 {cy+8} L124 {cy+48} M150 {cy+8} L176 {cy+48}" stroke="#4f5d75" fill="none"/>'+text(150,cy+74,"Pengguna"))
for i,activity in enumerate(acts):
    y=56+i*72
    parts.append(f'<path d="M190 {cy-22} L404 {y+28}" stroke="#4f5d75" fill="none"/>')
    parts.append(box(404,y,480,56,activity,oval=True))
write("use-case","Use Case","Satu aktor, pengguna, dapat menjalankan seluruh kegiatan aplikasi tanpa login.","".join(parts),H+20,"Aplikasi tidak memakai akun, jadi tidak ada pembagian peran. Urutan kegiatan mengikuti alur langkah 1–5 di aplikasi. Prediksi membutuhkan model yang sudah dilatih pada data saat ini.")
