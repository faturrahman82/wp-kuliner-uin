const express = require('express');
const session = require('express-session');
const { rateLimit } = require('express-rate-limit');
const crypto = require('node:crypto');
const path = require('node:path');
const {pool,transaction} = require('./db');
const {rank,compare,fit,labels,models} = require('./analysis');
const app = express();
// Urutan menu mengikuti alur kerja: kriteria → penilaian → hasil WP → model → prediksi.
const pages = ['beranda','kriteria','penilaian','hasil','model','prediksi','lokasi','diagram'];
const oldPages = {perhitungan:'hasil',peringkat:'hasil',observasi:'penilaian',evaluasi:'model'};
let trained;
app.set('view engine','ejs');
app.set('views',path.join(__dirname,'views'));
app.use(express.static(path.join(__dirname,'public'),{index:false,redirect:false}));
app.use(express.urlencoded({extended:false,limit:'32kb'}));
app.use(session({secret:crypto.randomBytes(48),resave:false,saveUninitialized:false,
  cookie:{sameSite:'strict',httpOnly:true,maxAge:4*3600000}}));
app.use((req,res,next)=>{
  res.set('Cache-Control','no-store');
  req.session.csrf ||= crypto.randomUUID();
  if(req.method==='POST' && req.body.csrf!==req.session.csrf) return res.status(403).send('Form kedaluwarsa. Muat ulang halaman.');
  next();
});
// Semua halaman wajib login, kecuali halaman masuk itu sendiri.
app.use((req,res,next)=>{
  if(req.session.user || req.path==='/masuk' || req.path==='/daftar') return next();
  if(req.method==='GET' && req.path!=='/') req.session.flash='Silakan masuk dulu.';
  res.redirect(303,'/masuk');
});
function fail(message,status=400){throw Object.assign(Error(message),{status});}
function allow(req,...roles){if(!roles.includes(req.session.user?.role)) fail('Masuk dengan peran yang sesuai.',403);}
async function snapshot(db){
  const [criteria]=await db.query('SELECT * FROM criteria ORDER BY id');
  const [scales]=await db.query('SELECT * FROM scales ORDER BY criterion_id,score');
  const [observations]=await db.query('SELECT o.*,p.name,a.username AS recorder FROM observations o JOIN places p ON p.id=o.place_id LEFT JOIN accounts a ON a.id=o.recorded_by ORDER BY o.id');
  const [scores]=await db.query('SELECT * FROM scores ORDER BY observation_id,criterion_id');
  return {criteria,scales,observations,scores,rows:rank(criteria,observations,scores)};
}
function stamp(data){return crypto.createHash('sha256').update(JSON.stringify([data.criteria,data.scales,data.rows.map(r=>[r.id,r.x])])).digest('hex');}
function scoresFor(body,criteria){
  const values=criteria.map(c=>Number(body[`c${c.id}`]));
  if(!values.length || !values.every(n=>Number.isInteger(n)&&n>=1&&n<=5)) fail('Pilih skor untuk semua kriteria.');
  return values;
}
async function show(req,res,page,extra={}){
  const [places]=await pool.query('SELECT * FROM places ORDER BY distance_m,id');
  const data=await transaction(snapshot);
  const model=trained?.stamp===stamp(data)?trained:null;
  const flash=req.session.flash; delete req.session.flash;
  const result=req.session.result; delete req.session.result;
  res.render('app',{page,user:req.session.user,places,...data,labels,models,model,flash,result,csrf:req.session.csrf,...extra});
}
app.get('/',(req,res)=>show(req,res,'beranda'));
app.get('/:page',async(req,res,next)=>{
  const page=req.params.page;
  if(oldPages[page]) return res.redirect(308,'/'+oldPages[page]);
  if(!pages.includes(page)) return next();
  if(page==='beranda') return res.redirect('/');
  await show(req,res,page);
});
// Halaman masuk dan daftar memakai tampilan sendiri (auth.ejs), terpisah dari menu aplikasi.
async function authPage(req,res,mode,extra={}){
  if(req.session.user) return res.redirect(303,'/');
  const [[{n}]]=await pool.query('SELECT COUNT(*) AS n FROM accounts');
  const flash=req.session.flash; delete req.session.flash;
  res.status(extra.error?400:200).render('auth',{mode,firstAccount:!n,flash,error:null,username:'',csrf:req.session.csrf,...extra});
}
async function signIn(req,res,account,message){
  await new Promise((ok,no)=>req.session.regenerate(e=>e?no(e):ok()));
  req.session.user={id:account.id,name:account.username,role:account.role};
  req.session.flash=message;
  res.redirect(303,'/');
}
const hashPassword=password=>{const salt=crypto.randomBytes(16).toString('hex');return `${salt}:${crypto.scryptSync(password,salt,64).toString('hex')}`;};
const limiter=rateLimit({windowMs:60000,limit:15,handler:(req,res)=>authPage(req,res,req.path.slice(1),{error:'Terlalu banyak percobaan. Coba lagi dalam satu menit.'})});
app.get('/masuk',(req,res)=>authPage(req,res,'masuk'));
app.get('/daftar',(req,res)=>authPage(req,res,'daftar'));
app.post('/masuk',limiter,async(req,res)=>{
  const username=String(req.body.username||'').trim();
  const [[account]]=await pool.execute('SELECT * FROM accounts WHERE username=?',[username]);
  const [salt,hash]=(account?.password_hash||`invalid:${'00'.repeat(64)}`).split(':');
  const ok=crypto.timingSafeEqual(crypto.scryptSync(String(req.body.password||''),salt,64),Buffer.from(hash,'hex'));
  if(!ok||!account) return authPage(req,res,'masuk',{error:'Nama pengguna atau kata sandi salah.',username});
  await signIn(req,res,account,`Selamat datang, ${account.username}. Berikut alur kerja sistem.`);
});
app.post('/daftar',limiter,async(req,res)=>{
  const b=req.body, username=String(b.username||'').trim(), password=String(b.password||'');
  const back=error=>authPage(req,res,'daftar',{error,username});
  if(!/^[A-Za-z0-9._-]{3,40}$/.test(username)) return back('Nama pengguna 3–40 karakter: huruf, angka, titik, garis bawah atau tanda hubung.');
  if(password.length<8) return back('Kata sandi minimal 8 karakter.');
  if(password!==String(b.confirm||'')) return back('Konfirmasi kata sandi tidak sama.');
  const account=await transaction(async db=>{
    const [[{n}]]=await db.query('SELECT COUNT(*) AS n FROM accounts FOR UPDATE');
    // Akun pertama otomatis admin; pendaftar berikutnya memilih penilai atau pimpinan.
    const role=!n?'admin':(['penilai','pimpinan'].includes(b.role)?b.role:null);
    if(!role) return null;
    const [[taken]]=await db.execute('SELECT id FROM accounts WHERE username=?',[username]);
    if(taken) return {taken:true};
    const [r]=await db.execute('INSERT INTO accounts(username,password_hash,role) VALUES(?,?,?)',[username,hashPassword(password),role]);
    return {id:r.insertId,username,role};
  });
  if(!account) return back('Pilih peran: penilai atau pimpinan.');
  if(account.taken) return back('Nama pengguna sudah dipakai. Pilih nama lain.');
  await signIn(req,res,account,`Akun ${username} berhasil dibuat sebagai ${account.role}. Berikut alur kerja sistem.`);
});
app.post('/keluar',(req,res)=>req.session.destroy(()=>res.redirect(303,'/masuk')));
app.post('/kriteria',async(req,res)=>{
  allow(req,'admin');
  const b=req.body,id=Number(b.id);
  await transaction(async db=>{
    if(b.action==='delete'){
      await db.execute('DELETE FROM criteria WHERE id=?',[id]);
      return;
    }
    const name=String(b.name||'').trim(),weight=Number(b.weight);
    if(!name || name.length>100 || !['benefit','cost'].includes(b.kind)||!Number.isFinite(weight)||weight<=0) fail('Nama, jenis atau bobot tidak valid.');
    const descriptions=Array.from({length:5},(_,i)=>String(b[`s${i+1}`]||'').trim());
    if(descriptions.some(d=>!d||d.length>200)) fail('Lengkapi kelima arti skor.');
    let key=id;
    if(id) await db.execute('UPDATE criteria SET name=?,kind=?,weight=? WHERE id=?',[name,b.kind,weight,id]);
    else {const [r]=await db.execute('INSERT INTO criteria(name,kind,weight) VALUES(?,?,?)',[name,b.kind,weight]);key=r.insertId;}
    for(const [i,d] of descriptions.entries()) await db.execute('INSERT INTO scales VALUES(?,?,?) ON DUPLICATE KEY UPDATE description=?',[key,i+1,d,d]);
  });
  req.session.flash=b.action==='delete'?'Kriteria dihapus.':'Kriteria tersimpan. Hasil WP langsung dihitung ulang.';
  res.redirect(303,'/kriteria');
});
// Satu lokasi = satu penilaian. Menyimpan ulang lokasi yang sama memperbarui skornya.
app.post('/penilaian',async(req,res)=>{
  allow(req,'admin','penilai');
  const b=req.body, user=req.session.user;
  await transaction(async db=>{
    const [[place]]=await db.execute('SELECT id,name FROM places WHERE id=?',[String(b.place||'')]);
    if(!place) fail('Pilih lokasi yang dinilai.');
    const [criteria]=await db.query('SELECT id FROM criteria ORDER BY id LOCK IN SHARE MODE');
    const values=scoresFor(b,criteria);
    const manual=labels.includes(b.manual)?b.manual:null;
    const [found]=await db.execute('SELECT id FROM observations WHERE place_id=? ORDER BY id FOR UPDATE',[place.id]);
    let id=found[0]?.id;
    if(!id){const [r]=await db.execute('INSERT INTO observations(place_id,respondent,recorded_by,manual_label) VALUES(?,?,?,?)',[place.id,user.name,user.id,manual]);id=r.insertId;}
    else await db.execute('UPDATE observations SET recorded_by=?,manual_label=? WHERE id=?',[user.id,manual,id]);
    for(const [i,c] of criteria.entries()) await db.execute('INSERT INTO scores VALUES(?,?,?) ON DUPLICATE KEY UPDATE score=?',[id,c.id,values[i],values[i]]);
    req.session.flash=`Penilaian ${place.name} tersimpan.`;
  });
  res.redirect(303,'/penilaian');
});
app.post('/model',async(req,res)=>{
  allow(req,'admin');
  const data=await transaction(snapshot), seed=req.body.seed===undefined||req.body.seed===''?42:Number(req.body.seed);
  if(!Number.isSafeInteger(seed)||seed<0||seed>4294967295) fail('Seed harus berupa bilangan bulat 0 hingga 4294967295.');
  let results;
  try{results=compare(data.rows,seed);}catch(e){fail(e.message);}
  const best=results.filter(r=>r.ratio===0.8).sort((a,b)=>b.accuracy-a.accuracy)[0];
  trained={stamp:stamp(data),results,seed,name:best.name,classifier:fit(best.name,data.rows,seed)};
  req.session.flash=`Model selesai dilatih. Model terbaik: ${best.name==='BPNN'?'Backpropagation':'Pohon keputusan'}. Halaman Prediksi sudah bisa dipakai.`;
  res.redirect(303,'/model');
});
app.post('/prediksi',async(req,res)=>{
  const data=await transaction(snapshot);
  if(trained?.stamp!==stamp(data)) fail('Model belum dilatih untuk data saat ini. Minta admin melatih model di langkah 4.');
  const x=scoresFor(req.body,data.criteria);
  req.session.result={label:labels[trained.classifier.predict([x])[0]],x,model:trained.name};
  res.redirect(303,'/prediksi');
});
app.get('/ekspor/wp.csv',async(req,res)=>{
  allow(req,'admin','penilai','pimpinan');
  const {rows,criteria}=await transaction(snapshot);
  const csv=v=>`"${String(v??'').replace(/^[=+\-@\t\r]/,"'$&").replaceAll('"','""')}"`;
  const head=['Peringkat','ID lokasi','Lokasi',...criteria.map(c=>c.name),'S','V','Label WP','Keputusan narasumber','Dinilai oleh'];
  const lines=rows.map((r,i)=>[i+1,r.place_id,r.name,...r.x,r.s,r.v,r.label,r.manual_label,r.recorder].map(csv).join(','));
  res.attachment('laporan-peringkat-wp.csv').send('﻿'+head.map(csv).join(',')+'\r\n'+lines.join('\r\n'));
});
app.get('/ekspor/evaluasi.csv',async(req,res)=>{
  allow(req,'admin','penilai','pimpinan');
  const data=await transaction(snapshot);
  if(trained?.stamp!==stamp(data)) fail('Model belum tersedia untuk data saat ini.');
  const head=['Model','Split','Latih','Uji','Akurasi','F1 makro',...labels.flatMap(l=>[`Precision ${l}`,`Recall ${l}`,`F1 ${l}`]),'Matriks (baris aktual, kolom prediksi)'];
  const lines=trained.results.map(r=>[r.name,r.ratio===0.7?'70:30':'80:20',r.train,r.test,r.accuracy.toFixed(4),r.macroF1.toFixed(4),
    ...r.classes.flatMap(c=>[c.precision.toFixed(4),c.recall.toFixed(4),c.f1.toFixed(4)]),JSON.stringify(r.matrix)].map(v=>`"${v}"`).join(','));
  res.attachment('evaluasi-model.csv').send('﻿'+head.map(v=>`"${v}"`).join(',')+'\r\n'+lines.join('\r\n'));
});
app.use((error,req,res,next)=>{
  const known={ER_DUP_ENTRY:'Nama sudah digunakan.',ER_ROW_IS_REFERENCED_2:'Kriteria telah dipakai dan tidak dapat dihapus.',ER_NO_REFERENCED_ROW_2:'Lokasi atau kriteria sudah berubah. Muat ulang halaman.'};
  const message=known[error.code]|| (error.status ? error.message : 'Layanan belum tersedia. Pastikan MySQL di Laragon menyala, lalu jalankan npm run setup.');
  if(!error.status&&!known[error.code]) console.error(error.code||error.name);
  const back=pages.includes(req.path.slice(1))?req.path:'/';
  res.status(error.status||(known[error.code]?409:503)).render('error',{message,back});
});
app.listen(Number(process.env.PORT||3000),'127.0.0.1',()=>console.log(`Aplikasi berjalan: http://127.0.0.1:${process.env.PORT||3000}`));
