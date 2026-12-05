const mysql = require('mysql2/promise');
const { parse } = require('csv-parse/sync');
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { pool, transaction } = require('./db');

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
  const places = parse(fs.readFileSync(path.join(__dirname,'data','lokasi_kuliner_uin.csv')), { columns:true,bom:true });
  await transaction(async db => {
    for (const p of places) await db.execute(
      'INSERT INTO places VALUES (?,?,?,?,?,?,?,?) ON DUPLICATE KEY UPDATE id=places.id',
      [p.record_id,p.nama_lokasi,p.kategori,p.alamat,+p.latitude,+p.longitude,+p.jarak_dari_titik_referensi_meter,p.source_url]);
  });
  console.log(`Katalog siap: ${places.length} baris sumber.`);
}
async function account() {
  const [username,role] = process.argv.slice(3);
  if (!username || username.length>80 || !['admin','penilai','pimpinan'].includes(role)) throw Error('Gunakan: npm run akun -- nama admin|penilai|pimpinan');
  const password = process.env.APP_PASSWORD;
  if (!password || password.length < 10) throw Error('Isi APP_PASSWORD melalui input tersembunyi (lihat README). Minimal 10 karakter.');
  const salt = crypto.randomBytes(16).toString('hex');
  const hash = crypto.scryptSync(password,salt,64).toString('hex');
  await pool.execute('INSERT INTO accounts(username,password_hash,role) VALUES(?,?,?)',[username,`${salt}:${hash}`,role]);
  console.log('Akun dibuat.');
}
(process.argv[2] === 'account' ? account() : setup()).catch(e => {console.error(e.message);process.exitCode=1;}).finally(()=>pool.end());
