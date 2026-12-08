const express = require('express');
const session = require('express-session');
const { rateLimit } = require('express-rate-limit');
const crypto = require('node:crypto');
const path = require('node:path');
const {pool,transaction} = require('./db');
const {rank,compare,fit,labels,models} = require('./analysis');
const app = express();
const pages = ['perhitungan','lokasi','kriteria','observasi','peringkat','evaluasi','prediksi','diagram','masuk'];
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
function fail(message,status=400){throw Object.assign(Error(message),{status});}
function allow(req,...roles){if(!roles.includes(req.session.user?.role)) fail('Masuk dengan peran yang sesuai.',403);}
async function snapshot(db){
  const [criteria]=await db.query('SELECT * FROM criteria ORDER BY id');
  const [scales]=await db.query('SELECT * FROM scales ORDER BY criterion_id,score');
  const [observations]=await db.query('SELECT o.*,p.name FROM observations o JOIN places p ON p.id=o.place_id ORDER BY o.id');
  const [scores]=await db.query('SELECT * FROM scores ORDER BY observation_id,criterion_id');
  return {criteria,scales,observations,rows:rank(criteria,observations,scores)};
}
function stamp(data){return crypto.createHash('sha256').update(JSON.stringify([data.criteria,data.scales,data.rows.map(r=>[r.id,r.x])])).digest('hex');}
function scoresFor(body,criteria){
  const values=criteria.map(c=>Number(body[`c${c.id}`]));
  if(!values.length || !values.every(n=>Number.isInteger(n)&&n>=1&&n<=5)) fail('Pilih nilai skala untuk semua kriteria aktif.');
  return values;
}
app.get('/',(req,res)=>res.redirect('/perhitungan'));
app.get('/:page',async(req,res,next)=>{
  const page=req.params.page;
  if(!pages.includes(page)) return next();
  if(page==='peringkat') return res.redirect(308,'/perhitungan');
  const user=req.session.user;
  if(['observasi','evaluasi'].includes(page)&&!user) return res.redirect('/masuk');
  const [places]=await pool.query('SELECT * FROM places ORDER BY distance_m,id');
  const data=await transaction(snapshot);
  const model=trained?.stamp===stamp(data)?trained:null;
  const flash=req.session.flash; delete req.session.flash;
  res.render('app',{page,user,places,...data,labels,models,model,flash,csrf:req.session.csrf});
});
app.post('/masuk',rateLimit({windowMs:60000,limit:15,message:'Terlalu banyak percobaan. Coba lagi dalam satu menit.'}),async(req,res)=>{
  const [[account]]=await pool.execute('SELECT * FROM accounts WHERE username=?',[String(req.body.username)]);
  const [salt,hash]=(account?.password_hash||`invalid:${'00'.repeat(64)}`).split(':');
  if(!crypto.timingSafeEqual(crypto.scryptSync(String(req.body.password),salt,64),Buffer.from(hash,'hex'))||!account) fail('Nama pengguna atau kata sandi salah.',401);
  await new Promise((ok,no)=>req.session.regenerate(e=>e?no(e):ok()));
  req.session.user={id:account.id,name:account.username,role:account.role};
  res.redirect(303,'/perhitungan');
});
app.post('/keluar',(req,res)=>req.session.destroy(()=>res.redirect(303,'/perhitungan')));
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
    if(descriptions.some(d=>!d||d.length>200)) fail('Lengkapi kelima definisi skala.');
    let key=id;
    if(id) await db.execute('UPDATE criteria SET name=?,kind=?,weight=? WHERE id=?',[name,b.kind,weight,id]);
    else {const [r]=await db.execute('INSERT INTO criteria(name,kind,weight) VALUES(?,?,?)',[name,b.kind,weight]);key=r.insertId;}
    for(const [i,d] of descriptions.entries()) await db.execute('INSERT INTO scales VALUES(?,?,?) ON DUPLICATE KEY UPDATE description=?',[key,i+1,d,d]);
  });
  res.redirect(303,'/kriteria');
});
app.post('/observasi',async(req,res)=>{
  allow(req,'admin','penilai');
  const b=req.body, code=String(b.respondent||'').trim();
  if(!code||code.length>60) fail('Kode responden wajib diisi (maksimal 60 karakter).');
  await transaction(async db=>{
    const [criteria]=await db.query('SELECT id FROM criteria ORDER BY id LOCK IN SHARE MODE');
    const values=scoresFor(b,criteria);
    const [[existing]]=await db.execute('SELECT id,recorded_by FROM observations WHERE place_id=? AND respondent=? FOR UPDATE',[b.place,code]);
    if(existing && existing.recorded_by!==req.session.user.id && req.session.user.role!=='admin') fail('Observasi ini milik penilai lain.',403);
    const manual=labels.includes(b.manual)?b.manual:null;
    let id=existing?.id;
    if(!id){const [r]=await db.execute('INSERT INTO observations(place_id,respondent,recorded_by,manual_label) VALUES(?,?,?,?)',[b.place,code,req.session.user.id,manual]);id=r.insertId;}
    else await db.execute('UPDATE observations SET manual_label=? WHERE id=?',[manual,id]);
    for(const [i,c] of criteria.entries()) await db.execute('INSERT INTO scores VALUES(?,?,?) ON DUPLICATE KEY UPDATE score=?',[id,c.id,values[i],values[i]]);
  });
  req.session.flash='Observasi tersimpan.';res.redirect(303,'/observasi');
});
app.post('/evaluasi',async(req,res)=>{
  allow(req,'admin');
  const data=await transaction(snapshot), seed=Number(req.body.seed);
  if(!Number.isSafeInteger(seed)||seed<0||seed>4294967295) fail('Seed harus berupa bilangan bulat 0 hingga 4294967295.');
  let results;
  try{results=compare(data.rows,seed);}catch(e){fail(e.message);}
  const best=results.filter(r=>r.ratio===0.8).sort((a,b)=>b.accuracy-a.accuracy)[0];
  trained={stamp:stamp(data),results,seed,name:best.name,classifier:fit(best.name,data.rows,seed)};
  res.redirect(303,'/evaluasi');
});
app.post('/prediksi',async(req,res)=>{
  const data=await transaction(snapshot);
  if(trained?.stamp!==stamp(data)) fail('Model belum tersedia untuk data saat ini.');
  const x=scoresFor(req.body,data.criteria);
  req.session.flash=`Prediksi ${trained.name}: ${labels[trained.classifier.predict([x])[0]]}.`;
  res.redirect(303,'/prediksi');
});
app.get('/ekspor/wp.csv',async(req,res)=>{
  allow(req,'admin','penilai','pimpinan');
  const {rows,criteria}=await transaction(snapshot);
  const csv=v=>`"${String(v??'').replace(/^[=+\-@\t\r]/,"'$&").replaceAll('"','""')}"`;
  const head=['Peringkat','ID lokasi','Lokasi','Responden',...criteria.map(c=>c.name),'S','V','Label WP','Keputusan manual'];
  const lines=rows.map((r,i)=>[i+1,r.place_id,r.name,r.respondent,...r.x,r.s,r.v,r.label,r.manual_label].map(csv).join(','));
  res.attachment('laporan-peringkat-wp.csv').send('\uFEFF'+head.map(csv).join(',')+'\r\n'+lines.join('\r\n'));
});
app.get('/ekspor/evaluasi.csv',async(req,res)=>{
  allow(req,'admin','penilai','pimpinan');
  const data=await transaction(snapshot);
  if(trained?.stamp!==stamp(data)) fail('Model belum tersedia untuk data saat ini.');
  const head=['Model','Split','Latih','Uji','Akurasi','F1 makro',...labels.flatMap(l=>[`Precision ${l}`,`Recall ${l}`,`F1 ${l}`]),'Matriks (baris aktual, kolom prediksi)'];
  const lines=trained.results.map(r=>[r.name,r.ratio===0.7?'70:30':'80:20',r.train,r.test,r.accuracy.toFixed(4),r.macroF1.toFixed(4),
    ...r.classes.flatMap(c=>[c.precision.toFixed(4),c.recall.toFixed(4),c.f1.toFixed(4)]),JSON.stringify(r.matrix)].map(v=>`"${v}"`).join(','));
  res.attachment('evaluasi-model.csv').send('\uFEFF'+head.map(v=>`"${v}"`).join(',')+'\r\n'+lines.join('\r\n'));
});
app.use((error,req,res,next)=>{
  const known={ER_DUP_ENTRY:'Nama atau kode sudah digunakan.',ER_ROW_IS_REFERENCED_2:'Kriteria telah digunakan dan tidak dapat dihapus.',ER_NO_REFERENCED_ROW_2:'Lokasi atau kriteria sudah berubah.'};
  const message=known[error.code]|| (error.status ? error.message : 'Layanan belum tersedia. Periksa koneksi MySQL dan jalankan npm run setup.');
  if(!error.status&&!known[error.code]) console.error(error.code||error.name);
  const page=pages.includes(req.path.slice(1))?req.path:'/lokasi';
  res.status(error.status||(known[error.code]?409:503)).render('error',{message,page});
});
app.listen(Number(process.env.PORT||3000),'127.0.0.1',()=>console.log(`http://127.0.0.1:${process.env.PORT||3000}`));
