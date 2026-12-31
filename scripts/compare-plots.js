// 独立于分配算法，只读取发布的剧本正文。逐对计算去商品素材后的动作、对白和画面三字组 Dice。
const fs = require("node:fs");
const {execFileSync} = require("node:child_process");
const path = require("node:path");
const root = path.join(__dirname,"..");
const base = process.argv[2];
const read = file => base ? execFileSync("git",["show",base+":docs/"+file],{cwd:root,encoding:"utf8",maxBuffer:15e6}) : fs.readFileSync(path.join(root,"docs",file),"utf8");
const {rows} = JSON.parse(read("data.js").trim().slice("window.MHJ=".length,-1));
const c = require("../data/ind-c"), d = require("../data/ind-d");
const inds = [...require("../data/ind-a"),...require("../data/ind-b"),...require("../data/ind-e").industries];
const {demonstration} = require("../data/plots/render");
const titles = new Set(), first = new Set(), pictures = new Set();
const records = [];
const clean = s => s.normalize("NFKC").toLowerCase().replace(/[^\p{L}\p{N}]+/gu,"");
const grams = new Map();
const freq = [];
for (const ind of inds) {
  const key=ind.key;
  const items=[...ind.products,...c.products[key]||[],...d.products[key]||[]];
  const txt=read("bodies/"+key+".js").trim();
  const bodies=JSON.parse(txt.slice(txt.indexOf(",")+1,-2));
  for (const [id,title,k,,product] of rows) {
    if (k!==key) continue;
    const p=items.find(p=>p.n===product);
    const fields=[p.n,p.a,p.s,p.e,p.c,p.p,ind.name,...demonstration(ind,p)].sort((a,b)=>b.length-a.length);
    const shots=bodies[id].match(/^\| 0.+$/gm).map(x=>x.split("|").slice(2,4));
    titles.add(clean(title.replaceAll(product,"")));
    first.add(clean(shots.slice(0,2).flat().join("").replaceAll(product,"")));
    pictures.add(clean(shots.map(s=>s[0]).join("").replaceAll(product,"")));
    const set=new Set();
    for (let line of shots.flat()) {
      for (const token of fields) line=line.replaceAll(token," ");
      const s=clean(line);
      for(let j=0;j+2<s.length;j++){
        const gram=s.slice(j,j+3);
        if(!grams.has(gram)) grams.set(gram,grams.size);
        set.add(grams.get(gram));
      }
    }
    const terms = Uint32Array.from(set);
    for(const g of terms) freq[g]=(freq[g]||0)+1;
    records.push({id,title,k,terms});
  }
}
// 计入常用台词和拍摄指令，不用故事编号、标题、行业名、时间、配乐、花字或合规卡抬高/稀释得分。
const postings=freq.map(n=>new Uint16Array(n)), used=new Uint16Array(freq.length);
const sizes=records.map(r=>r.terms.length);
const tally = new Uint16Array(records.length);
let top=[],all=0,cross=0,over50=0,over60=0,cross50=0;
if(records.length>=65536 || records.length!==rows.length) throw Error("剧本数量超出范围");
for (let i=0;i<records.length;i++) {
  const a=records[i];
  tally.fill(0,0,i);
  for(const g of a.terms) {
    const ids=postings[g], n=used[g]++;
    for(let j=0;j<n;j++) tally[ids[j]]++;
    ids[n]=i;
  }
  all+=i;
  for(let j=0;j<i;j++){
    const other=records[j].k!==a.k;
    if(other) cross++;
    const score=2*tally[j]/(sizes[i]+sizes[j]);
    if(score>=0.5){over50++; if(other) cross50++;}
    if(score>=0.6)over60++;
    if(top.length<50 || score>top.at(-1).score) {
      top.push({score,left:records[j].id,right:a.id,titles:[records[j].title,a.title]});
      top.sort((a,b)=>b.score-a.score);
      if(top.length>50)top.pop();
    }
  }
}
const output={base:base||"working",size:records.length,duplicateStrippedTitles:records.length-titles.size,
  duplicateFirstTwo:records.length-first.size,duplicateCameraText:records.length-pictures.size,
  all,cross,over50,over60,cross50,top};
console.log(JSON.stringify(output,null,2));
if(!base && (output.duplicateStrippedTitles || output.duplicateFirstTwo || over50)) process.exitCode=1;
