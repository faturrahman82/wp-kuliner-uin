const mysql = require('mysql2/promise');
const { parse } = require('csv-parse/sync');
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { pool, transaction } = require('./db');
const read = file => parse(fs.readFileSync(path.join(__dirname,'data',file)), { columns:true,bom:true });
const hashPassword = password => { const salt = crypto.randomBytes(16).toString('hex'); return `${salt}:${crypto.scryptSync(password,salt,64).toString('hex')}`; };
const number = v => v === '' || v === undefined ? null : Number(v);

async function migrate() {
  // Basis data dari versi sebelumnya: lokasi narasumber belum punya koordinat, dan label kini tiga kelas.
  await pool.query('ALTER TABLE observations MODIFY recorded_by INT NULL');
  await pool.query('ALTER TABLE places MODIFY latitude DOUBLE NULL, MODIFY longitude DOUBLE NULL, MODIFY source_url VARCHAR(300) NULL');
  const [[column]] = await pool.query("SELECT COLUMN_TYPE AS type FROM information_schema.COLUMNS WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='observations' AND COLUMN_NAME='manual_label'");
  if (column && column.type.includes('prioritas')) {
    const [[used]] = await pool.query('SELECT COUNT(*) AS n FROM observations WHERE manual_label IS NOT NULL');
    if (used.n) throw Error(`Ada ${used.n} keputusan manual berlabel Prioritas/Nonprioritas. Pindahkan ke label Rendah/Sedang/Tinggi secara manual sebelum menjalankan setup.`);
    await pool.query("ALTER TABLE observations MODIFY manual_label ENUM('Rendah','Sedang','Tinggi') NULL");
  }
}
async function setup() {
  const database = process.env.DB_NAME || 'spk_kuliner_uas';
  if (!/^\w+$/.test(database)) throw Error('Nama database tidak valid.');
  const db = await mysql.createConnection({ host: process.env.DB_HOST || '127.0.0.1',
    port: Number(process.env.DB_PORT || 3306), user: process.env.DB_USER || 'root',
    password: process.env.DB_PASSWORD || '' });
  try { await db.query(`CREATE DATABASE IF NOT EXISTS \`${database}\` CHARACTER SET utf8mb4`); }
  finally { await db.end(); }
  const sql = fs.readFileSync(path.join(__dirname,'schema.sql'),'utf8');
  for (const statement of sql.split(';').filter(s => s.trim())) await pool.query(statement);
  await migrate();
  const places = [...read('lokasi_kuliner_uin.csv'), ...read('lokasi_narasumber.csv')];
  await transaction(async db => {
    for (const p of places) await db.execute(
      'INSERT INTO places VALUES (?,?,?,?,?,?,?,?) ON DUPLICATE KEY UPDATE id=places.id',
      [p.record_id,p.nama_lokasi,p.kategori,p.alamat,number(p.latitude),number(p.longitude),+p.jarak_dari_titik_referensi_meter,p.source_url||null]);
  });
  // Hapus akun bawaan dari versi sebelumnya (admin/admin123 dsb.) jika kata sandinya belum diganti.
  const oldDemo = {admin:'admin123', penilai:'penilai123', pimpinan:'pimpinan123'};
  const [olds] = await pool.query("SELECT id,username,password_hash FROM accounts WHERE username IN ('admin','penilai','pimpinan')");
  for (const a of olds) {
    const [salt,hash] = a.password_hash.split(':');
    if (crypto.scryptSync(oldDemo[a.username],salt,64).toString('hex') !== hash) continue;
    await pool.execute('UPDATE observations SET recorded_by=NULL WHERE recorded_by=?',[a.id]);
    await pool.execute('DELETE FROM accounts WHERE id=?',[a.id]);
    console.log(`Akun bawaan lama "${a.username}" dihapus.`);
  }
  console.log(`Katalog siap: ${places.length} lokasi (70 OSM + 2 narasumber).`);
  const [[filled]] = await pool.query('SELECT COUNT(*) AS n FROM observations');
  if (!filled.n) await importEstimates(null);
  console.log('Setup selesai. Jalankan npm start, lalu buat akun di halaman Daftar (akun pertama menjadi admin).');
}
async function account() {
  const [username,role] = process.argv.slice(3);
  if (!username || username.length>80 || !['admin','penilai','pimpinan'].includes(role)) throw Error('Gunakan: npm run akun -- nama admin|penilai|pimpinan');
  const password = process.env.APP_PASSWORD;
  if (!password || password.length < 10) throw Error('Isi APP_PASSWORD melalui input tersembunyi (lihat README). Minimal 10 karakter.');
  await pool.execute('INSERT INTO accounts(username,password_hash,role) VALUES(?,?,?)',[username,hashPassword(password),role]);
  console.log('Akun dibuat.');
}
// Mengisi 6 kriteria awal (jika kosong) dan 72 observasi estimasi tim dari data/data_kriteria_lokasi.csv.
async function importEstimates(name) {
  // Data awal estimasi tim tidak terikat akun (recorded_by kosong).
  const username = name === null ? null : process.argv[3];
  let owner = {id:null};
  if (username) {
    [[owner]] = await pool.execute("SELECT id FROM accounts WHERE username=? AND role IN ('admin','penilai')",[String(username)]);
    if (!owner) throw Error('Akun admin/penilai tersebut tidak ditemukan.');
  }
  const definitions = JSON.parse(fs.readFileSync(path.join(__dirname,'data','kriteria_awal.json'),'utf8'));
  const rows = read('data_kriteria_lokasi.csv'), respondent = 'ESTIMASI-TIM';
  await transaction(async db => {
    const [existing] = await db.query('SELECT id,name FROM criteria ORDER BY id FOR UPDATE');
    if (!existing.length) for (const c of definitions) {
      const [r] = await db.execute('INSERT INTO criteria(name,kind,weight) VALUES(?,?,?)',[c.name,c.kind,c.weight]);
      for (const [i,d] of c.scales.entries()) await db.execute('INSERT INTO scales VALUES(?,?,?)',[r.insertId,i+1,d]);
    }
    const [criteria] = await db.query('SELECT id,name FROM criteria ORDER BY id');
    const ids = definitions.map(d => criteria.find(c => c.name === d.name)?.id);
    if (ids.includes(undefined) || criteria.length !== definitions.length)
      throw Error('Kriteria di database berbeda dari data/kriteria_awal.json. Impor hanya untuk enam kriteria awal; sesuaikan nama kriteria atau impor manual.');
    for (const row of rows) {
      await db.execute('INSERT INTO observations(place_id,respondent,recorded_by) VALUES(?,?,?) ON DUPLICATE KEY UPDATE id=LAST_INSERT_ID(id)',[row.id,respondent,owner.id]);
      const [[{id}]] = await db.query('SELECT LAST_INSERT_ID() AS id');
      for (const [i,c] of ids.entries()) {
        const score = Number(row[`skor_c${i+1}`]);
        await db.execute('INSERT INTO scores VALUES(?,?,?) ON DUPLICATE KEY UPDATE score=?',[id,c,score,score]);
      }
    }
  });
  console.log(`Data awal terisi: 6 kriteria dan ${rows.length} penilaian lokasi (estimasi tim).`);
}
const command = {account, estimasi: importEstimates}[process.argv[2]] || setup;
command().catch(e => {console.error(e.message);process.exitCode=1;}).finally(()=>pool.end());
