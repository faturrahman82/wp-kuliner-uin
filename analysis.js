const { DecisionTreeClassifier } = require('ml-cart');
const KNN = require('ml-knn');
const labels = ['Nonprioritas','Prioritas'];

function rank(criteria, observations, scores) {
  const values = new Map();
  for (const row of scores) {
    if (!values.has(row.observation_id)) values.set(row.observation_id, new Map());
    values.get(row.observation_id).set(row.criterion_id,row.score);
  }
  const total = criteria.reduce((s,c)=>s+c.weight,0);
  const rows = [];
  for (const obs of observations) {
    const x = criteria.map(c => values.get(obs.id)?.get(c.id));
    if (!total || !x.every(Number.isFinite)) continue;
    let logS = 0, reference = 0;
    criteria.forEach((c,i) => {
      const exponent = c.weight / total * (c.kind === 'cost' ? -1 : 1);
      logS += exponent * Math.log(x[i]);
      reference += exponent * Math.log(3);
    });
    rows.push({...obs,x,s:Math.exp(logS),label:labels[Number(logS >= reference)]});
  }
  const sum = rows.reduce((s,r)=>s+r.s,0);
  rows.forEach(r=>r.v=r.s/sum);
  return rows.sort((a,b)=>b.s-a.s || a.id-b.id);
}
function metrics(truth, predicted) {
  const matrix = [[0,0],[0,0]];
  truth.forEach((v,i)=>matrix[v][predicted[i]]++);
  const classes = labels.map((name,i)=>{
    const tp=matrix[i][i], precision=tp/(tp+matrix[1-i][i])||0, recall=tp/(tp+matrix[i][1-i])||0;
    return {name,precision,recall,f1:2*precision*recall/(precision+recall)||0};
  });
  return {matrix,classes,accuracy:(matrix[0][0]+matrix[1][1])/truth.length};
}
function fit(name, rows) {
  const x=rows.map(r=>r.x), y=rows.map(r=>labels.indexOf(r.label));
  if (name==='KNN') return new KNN(x,y,{k:3});
  const tree=new DecisionTreeClassifier({maxDepth:6,minNumSamples:2});
  tree.train(x,y);
  return tree;
}
function compare(rows, seed=42) {
  const places=[...new Set(rows.map(r=>r.place_id))].sort();
  if (rows.length<60 || places.length<2) throw Error('Perlu 60 observasi lengkap dan minimal dua lokasi.');
  let state=seed>>>0;
  for(let i=places.length-1;i>0;i--){
    state=(Math.imul(1664525,state)+1013904223)>>>0;
    const j=Math.floor(state/2**32*(i+1));
    [places[i],places[j]]=[places[j],places[i]];
  }
  const results=[];
  for(const ratio of [0.7,0.8]){
    const group=new Set(places.slice(0,Math.max(1,Math.floor(places.length*ratio))));
    const train=rows.filter(r=>group.has(r.place_id)), test=rows.filter(r=>!group.has(r.place_id));
    if(train.length<3 || new Set(train.map(r=>r.label)).size<2) throw Error('Data latih harus mewakili kedua kelas. Periksa sebaran data atau pilih seed lain.');
    for(const name of ['CART','KNN']){
      const predicted=fit(name,train).predict(test.map(r=>r.x));
      results.push({name,ratio,train:train.length,test:test.length,...metrics(test.map(r=>labels.indexOf(r.label)),predicted)});
    }
  }
  return results;
}
module.exports={rank,compare,fit,labels};
