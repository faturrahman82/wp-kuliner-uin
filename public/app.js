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
