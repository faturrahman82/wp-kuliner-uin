const { DecisionTreeClassifier } = require('ml-cart');
const labels = ['Rendah','Sedang','Tinggi'];
const models = ['CART','BPNN'];

function random(seed) {
  let state = seed >>> 0;
  return () => (state = (Math.imul(1664525,state)+1013904223)>>>0) / 2**32;
}
function shuffle(items, seed) {
  const next = random(seed), out = [...items];
  for (let i=out.length-1;i>0;i--) {
    const j = Math.floor(next()*(i+1));
    [out[i],out[j]] = [out[j],out[i]];
  }
  return out;
}
// Label WP: sepertiga teratas nilai V = Tinggi, tengah = Sedang, terbawah = Rendah.
// Sama dengan PERCENTRANK pada lembar Excel: jumlah nilai lebih kecil / (n - 1).
function tertile(values, v) {
  if (values.length < 2) return labels[1];
  const below = values.filter(x => x < v).length / (values.length-1);
  return labels[below >= 2/3 ? 2 : below >= 1/3 ? 1 : 0];
}
function rank(criteria, observations, scores) {
  const values = new Map();
  for (const row of scores) {
    if (!values.has(row.observation_id)) values.set(row.observation_id, new Map());
    values.get(row.observation_id).set(row.criterion_id,row.score);
  }
  const total = criteria.reduce((s,c)=>s+Number(c.weight),0);
  const rows = [];
  for (const obs of observations) {
    const x = criteria.map(c => values.get(obs.id)?.get(c.id));
    if (!total || !x.every(Number.isFinite)) continue;
    const logS = criteria.reduce((s,c,i) => s + Number(c.weight)/total*(c.kind==='cost'?-1:1)*Math.log(x[i]), 0);
    rows.push({...obs,x,s:Math.exp(logS)});
  }
  const sum = rows.reduce((s,r)=>s+r.s,0), all = rows.map(r=>r.s/sum);
  rows.forEach((r,i)=>{ r.v = all[i]; r.label = tertile(all, r.v); });
  return rows.sort((a,b)=>b.v-a.v || a.id-b.id);
}
function metrics(truth, predicted) {
  const k = labels.length, matrix = Array.from({length:k},()=>Array(k).fill(0));
  truth.forEach((v,i)=>matrix[v][predicted[i]]++);
  const classes = labels.map((name,i)=>{
    const tp=matrix[i][i], col=matrix.reduce((s,r)=>s+r[i],0), support=matrix[i].reduce((s,n)=>s+n,0);
    const precision=tp/col||0, recall=tp/support||0;
    return {name,precision,recall,f1:2*precision*recall/(precision+recall)||0,support};
  });
  const correct = matrix.reduce((s,r,i)=>s+r[i],0);
  return {matrix,classes,accuracy:correct/truth.length,macroF1:classes.reduce((s,c)=>s+c.f1,0)/k};
}

// Backpropagation: 1 lapisan tersembunyi (sigmoid), keluaran softmax, SGD per sampel.
class BPNN {
  constructor({hidden=10, rate=0.1, epochs=1000, seed=42}={}) { Object.assign(this,{hidden,rate,epochs,seed}); }
  scale(x) { return x.map(v => (v-1)/4); }
  forward(input) {
    const h = this.w1.map((w,j)=>1/(1+Math.exp(-(this.b1[j]+w.reduce((s,wi,i)=>s+wi*input[i],0)))));
    const z = this.w2.map((w,k)=>this.b2[k]+w.reduce((s,wj,j)=>s+wj*h[j],0));
    const m = Math.max(...z), e = z.map(v=>Math.exp(v-m)), sum = e.reduce((a,b)=>a+b,0);
    return {h,p:e.map(v=>v/sum)};
  }
  train(x, y) {
    const n=x[0].length, k=labels.length, next=random(this.seed), init=s=>(next()*2-1)*s;
    this.w1=Array.from({length:this.hidden},()=>Array.from({length:n},()=>init(1/Math.sqrt(n))));
    this.b1=Array(this.hidden).fill(0);
    this.w2=Array.from({length:k},()=>Array.from({length:this.hidden},()=>init(1/Math.sqrt(this.hidden))));
    this.b2=Array(k).fill(0);
    const data=x.map((v,i)=>[this.scale(v),y[i]]);
    for (let epoch=0; epoch<this.epochs; epoch++) {
      for (const [input,target] of shuffle(data,this.seed+epoch)) {
        const {h,p}=this.forward(input);
        const dz=p.map((v,c)=>v-(c===target?1:0));
        const dh=h.map((hj,j)=>dz.reduce((s,d,c)=>s+d*this.w2[c][j],0)*hj*(1-hj));
        dz.forEach((d,c)=>{ this.b2[c]-=this.rate*d; h.forEach((hj,j)=>this.w2[c][j]-=this.rate*d*hj); });
        dh.forEach((d,j)=>{ this.b1[j]-=this.rate*d; input.forEach((v,i)=>this.w1[j][i]-=this.rate*d*v); });
      }
    }
    return this;
  }
  predict(x) {
    return x.map(v=>{const p=this.forward(this.scale(v)).p; return p.indexOf(Math.max(...p));});
  }
}
function fit(name, rows, seed=42) {
  const x=rows.map(r=>r.x), y=rows.map(r=>labels.indexOf(r.label));
  if (name==='BPNN') return new BPNN({seed}).train(x,y);
  const tree=new DecisionTreeClassifier({maxDepth:6,minNumSamples:2});
  tree.train(x,y);
  return tree;
}
function compare(rows, seed=42) {
  const places=[...new Set(rows.map(r=>r.place_id))].sort();
  if (rows.length<60 || places.length<2) throw Error('Perlu 60 observasi lengkap dan minimal dua lokasi.');
  const order=shuffle(places,seed), results=[];
  for (const ratio of [0.7,0.8]) {
    const group=new Set(order.slice(0,Math.max(1,Math.round(places.length*ratio))));
    const train=rows.filter(r=>group.has(r.place_id)), test=rows.filter(r=>!group.has(r.place_id));
    if (!test.length || new Set(train.map(r=>r.label)).size<labels.length) throw Error('Data latih harus mewakili ketiga kelas dan data uji tidak boleh kosong. Periksa sebaran data atau pilih seed lain.');
    for (const name of models) {
      const predicted=fit(name,train,seed).predict(test.map(r=>r.x));
      results.push({name,ratio,train:train.length,test:test.length,...metrics(test.map(r=>labels.indexOf(r.label)),predicted)});
    }
  }
  return results;
}
module.exports={rank,compare,fit,labels,models,BPNN,metrics,tertile};
