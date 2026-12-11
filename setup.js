const mysql = require('mysql2/promise');
const { parse } = require('csv-parse/sync');
const fs = require('node:fs');
const path = require('node:path');
const { pool, transaction } = require('./db');
const read = file => parse(fs.readFileSync(path.join(__dirname,'data',file)), { columns:true,bom:true });
const number = v => v === '' || v === undefined ? null : Number(v);

async function migrate() {
  // Basis data dari versi sebelumnya: lokasi narasumber belum punya koordinat, dan label kini tiga kelas.
  // Versi sebelumnya memakai akun login; aplikasi sekarang tanpa akun, jadi kolom dan tabel akun dihapus.
  const [fks] = await pool.query("SELECT CONSTRAINT_NAME AS name FROM information_schema.KEY_COLUMN_USAGE WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='observations' AND COLUMN_NAME='recorded_by' AND REFERENCED_TABLE_NAME IS NOT NULL");
  for (const fk of fks) await pool.query(`ALTER TABLE observations DROP FOREIGN KEY \`${fk.name}\``);
  const [[recorded]] = await pool.query("SELECT COUNT(*) AS n FROM information_schema.COLUMNS WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='observations' AND COLUMN_NAME='recorded_by'");
  if (recorded.n) await pool.query('ALTER TABLE observations DROP COLUMN recorded_by');
  await pool.query('DROP TABLE IF EXISTS accounts');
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
  console.log(`Katalog siap: ${places.length} lokasi (70 OSM + 2 narasumber).`);
  const [[filled]] = await pool.query('SELECT COUNT(*) AS n FROM observations');
  if (!filled.n) await importEstimates();
  console.log('Setup selesai. Jalankan: npm start');
}
// Mengisi 6 kriteria awal (jika kosong) dan 72 observasi estimasi tim dari data/data_kriteria_lokasi.csv.
async function importEstimates() {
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
      await db.execute('INSERT INTO observations(place_id,respondent) VALUES(?,?) ON DUPLICATE KEY UPDATE id=LAST_INSERT_ID(id)',[row.id,respondent]);
      const [[{id}]] = await db.query('SELECT LAST_INSERT_ID() AS id');
      for (const [i,c] of ids.entries()) {
        const score = Number(row[`skor_c${i+1}`]);
        await db.execute('INSERT INTO scores VALUES(?,?,?) ON DUPLICATE KEY UPDATE score=?',[id,c,score,score]);
      }
    }
  });
  console.log(`Data awal terisi: 6 kriteria dan ${rows.length} penilaian lokasi (estimasi tim).`);
}
const command = {estimasi: importEstimates}[process.argv[2]] || setup;
command().catch(e => {console.error(e.message);process.exitCode=1;}).finally(()=>pool.end());
