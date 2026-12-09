const search = document.querySelector('#search');
if (search) {
  const category = document.querySelector('#category');
  const entries = [...document.querySelectorAll('article[data-category]')];
  function filter() {
    const query = search.value.trim().toLocaleLowerCase('id');
    let count = 0;
    for (const entry of entries) {
      entry.hidden = !entry.textContent.toLocaleLowerCase('id').includes(query)
        || Boolean(category.value && category.value !== entry.dataset.category);
      if (!entry.hidden) count++;
    }
    document.querySelector('#count').textContent = count ? `${count} lokasi · terdekat dahulu` : 'Tidak ada lokasi yang cocok. Ubah kata kunci atau kategori.';
  }
  search.addEventListener('input',filter);
  category.addEventListener('change',filter);
}

// Langkah 2: saat lokasi yang sudah dinilai dipilih, isi skor lamanya supaya mudah diperbarui.
const saved = document.querySelector('#saved-scores');
if (saved) {
  const data = JSON.parse(saved.textContent);
  const place = document.querySelector('#place');
  const note = document.querySelector('#place-note');
  const defaultNote = note.textContent;
  place.addEventListener('change', () => {
    const entry = data[place.value];
    for (const select of document.querySelectorAll('[data-criterion]')) {
      select.value = entry?.s[select.dataset.criterion] ?? '';
    }
    document.querySelector('#manual').value = entry?.manual ?? '';
    note.textContent = entry
      ? `Lokasi ini sudah dinilai${entry.by ? ' oleh ' + entry.by : ''}. Skor lama sudah diisikan; ubah lalu simpan untuk memperbarui.`
      : (place.value ? 'Lokasi ini belum pernah dinilai. Pilih skor untuk setiap kriteria.' : defaultNote);
  });
}

// Halaman masuk/daftar: tombol Lihat untuk menampilkan kata sandi.
for (const button of document.querySelectorAll('.toggle-pw')) {
  button.addEventListener('click', () => {
    const input = button.previousElementSibling, show = input.type === 'password';
    input.type = show ? 'text' : 'password';
    button.textContent = show ? 'Sembunyikan' : 'Lihat';
    button.setAttribute('aria-label', show ? 'Sembunyikan kata sandi' : 'Tampilkan kata sandi');
  });
}
