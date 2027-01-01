// 先构建 Pages 和 Worker，再运行 node scripts/audit-library.js [旧版提交] [明细.csv]。
const assert = require("node:assert/strict");
const { readFileSync, writeFileSync } = require("node:fs");
const { execFileSync } = require("node:child_process");
const { join } = require("node:path");
const { scripts, byIndustry, scriptById, featured, revisions } = require("../data/library");
const spotlights = require("../data/frames/spotlights");
const root = join(__dirname, "..");
const [base, csv] = process.argv.slice(2);
const read = path => readFileSync(join(root, path), "utf8");
const before = path => execFileSync("git", ["show", base + ":" + path], {
  cwd: root, encoding: "utf8", maxBuffer: 16 * 1024 * 1024
});
function parsePack(text) {
  const prefix = "Object.assign(window.MHJ_BODIES=window.MHJ_BODIES||{},";
  assert(text.startsWith(prefix));
  return JSON.parse(text.trim().slice(prefix.length, -2));
}
const index = text => JSON.parse(text.trim().slice("window.MHJ=".length, -1));
const compact = index(read("docs/data.js"));
const worker = index(read("cloudflare/public/data.js"));
const previous = base && index(before("docs/data.js"));
const replaced = new Map(revisions.map(r => [r.id,r]));
const header = ["行业", "编号", "旧标题", "新标题", "商品", "创意公式", "类型", "开场", "推进", "结局"];
// 直接用场景文本校验，不能以位置号、商品名或唯一标题替代故事。
const pairs = [new Set(),new Set(),new Set()];
const perProduct = [new Set(),new Set(),new Set()];
const originals = require("../data/plots/originals");
for (const {id,opening,turn,ending,original} of revisions) {
  const s=scriptById.get(id);
  if (original) {
    assert.equal(originals.get(id).name,s.frame);
    continue;
  }
  const stages=[opening,turn,ending];
  for(const [j,value] of stages.entries()){
    assert(value && s.body.includes(value),id);
    const pair=JSON.stringify([value,stages[(j+1)%3]]);
    assert(!pairs[j].has(pair), id + " 情节重复");
    pairs[j].add(pair);
    const key=JSON.stringify([s.product,value]);
    assert(!perProduct[j].has(key), id + " 同商品复用同一情节段");
    perProduct[j].add(key);
  }
}
const report = [header];
assert.equal(scriptById.size, scripts.length);
assert.equal(worker.scripts.length, scripts.length);
assert.equal(compact.rows.length, scripts.length);
assert.equal(replaced.size, revisions.length);
assert(featured.every(s => s && !replaced.has(s.id)));
assert.equal(spotlights.size, Object.keys(byIndustry).length);
for (const id of spotlights.keys()) assert.equal(spotlights.get(id).name, scriptById.get(id).frame);
const viral = scripts.filter(s=>s.source);
assert.equal(viral.length,500);
assert.equal(new Set(viral.map(s=>s.product)).size,500);
assert.equal(new Set(viral.map(s=>s.industryKey)).size,35);
assert.equal(new Set(viral.map(s=>s.source.platform)).size,5);
const cases = new Set(viral.map(s=>s.source.name));
assert.equal(cases.size,25);
for (const name of cases) assert.equal(viral.filter(s=>s.source.name===name).length,20,name);
for (const {id,source,body} of viral) {
  assert(/^viral-\d{3}$/.test(id) && body.includes(source.name) && source.metric && source.fact && source.method,id);
  assert(source.links.length && source.links.every(([label,url])=> label && new URL(url).protocol==="https:"),id);
}
const previousById = new Map((previous?.rows || []).map(row => [row[0],row]));
if (base) {
  assert.equal(previous.rows.filter(r=>!r[5]).length, scripts.filter(s=>!s.source).length);
  assert.deepEqual(previous.catalog.featured, compact.catalog.featured);
}
const metrics = () => ({title:new Set(), body:new Set(), storyboard:new Set(), dialogue:new Set(), industryFirst:new Set(), industryShots:new Set()});
const old = metrics(), current = metrics(), industryFrames = new Set();
const toSeconds = x => Number(x.slice(0,2))*60 + Number(x.slice(-2));
function check(m, industry, title, body, script) {
  const lines = body.match(/^\| 0.+$/gm);
  const rows = lines.map(l => l.split("|").slice(1,-1).map(s => s.trim()));
  if (script) {
    assert(rows.length >= 6, script.id);
    let end = 0;
    for (const row of rows) {
      assert(row.length === 5 && row.every(Boolean), script.id);
      const [a,b] = row[0].split("–").map(toSeconds);
      assert(a === end && b > a, script.id);
      end = b;
    }
    assert.equal(end, parseInt(script.duration), script.id);
    assert(body.startsWith("《" + title + "》") && body.includes("适用产品：【" + script.product + "】"), script.id);
    assert(!/undefined|\[object Object\]|“”/.test(body), script.id);
  }
  const spoken = rows.flatMap(row => row[2].match(/“[^”]*”/g) || []).join("");
  m.title.add(title);
  m.body.add(body);
  m.storyboard.add(lines.join("\n"));
  m.dialogue.add(spoken);
  m.industryFirst.add(industry + lines[0]);
  m.industryShots.add(industry + rows.map(r => r[1]).join("|"));
  return spoken;
}
let i = 0, same = 0;
for (const [key, list] of Object.entries(byIndustry)) {
  const path = "docs/bodies/" + key + ".js";
  const pages = parsePack(read(path));
  const original = base && parsePack(before(path));
  const cloud = JSON.parse(read("cloudflare/public/script-bodies/" + key + ".json"));
  assert.deepEqual(Object.keys(pages), list.map(s => s.id));
  assert.deepEqual(Object.keys(cloud), Object.keys(pages));
  assert.equal(list.filter(s => !s.source).length, 600);

  for (const s of list) {
    const { id, title, body, product, formulaNo } = s;
    const row = [id, title, key, formulaNo, product, ...(s.source ? [s.source] : [])];
    assert.deepEqual(worker.scripts[i].source, s.source);
    assert.deepEqual(compact.rows[i], row);
    assert.equal(worker.scripts[i].id, id);
    assert.equal(worker.scripts[i].title, title);
    assert.equal(worker.scripts[i].product, product);
    assert.equal(worker.scripts[i].formulaNo, formulaNo);
    assert.equal(pages[id], body);
    assert.equal(cloud[id], body);
    industryFrames.add(key + "/" + s.frame);
    check(current, key, title, body, s);
    if (base && !s.source) {
      const prev = previousById.get(id);
      assert(prev[0] === id && prev[2] === key && prev[4] === product, id);
      check(old, key, prev[1], original[id]);
      if (original[id] === body || !replaced.has(id)) {
        assert.deepEqual(prev, row);
        assert.equal(original[id], body);
        same++;
      } else {
        assert.notEqual(prev[1], title);
        assert.notEqual(original[id], body);
        const r=replaced.get(id);
        const parts=body.match(/^\| 0.+$/gm).map(line=>line.split("|").map(cell=>cell.trim()));
        report.push([s.industry,id,prev[1],title,product,s.formula,r.original?"独立专稿":"情节组合",
          r.opening || parts[0][2], r.turn || parts[2][3], r.ending || parts.at(-2)[2]]);
      }
    }
    i++;
  }
}
const surplus = m => Object.fromEntries(Object.entries(m).map(([k,v]) => [k, (m===old ? old.body.size : scripts.length)-v.size]));
const stats = { scripts:i, industries:Object.keys(byIndustry).length, revised:revisions.length, unchanged:base && same,
  independent:originals.size, pairedPlots:pairs.map(s=>s.size), newFrames:new Set(revisions.map(r => scriptById.get(r.id).frame)).size,
  repeatedIndustryFrames:scripts.length-industryFrames.size, before:base && surplus(old), after:surplus(current) };
console.log(stats);
assert.equal(stats.repeatedIndustryFrames, 0);
assert.equal(new Set(scripts.map(s=>s.frame)).size, scripts.length);
for (const [k, n] of Object.entries(stats.after)) assert.equal(n, 0, k);
if (base && csv) {
  const quote = v => '"' + v.replaceAll('"','""') + '"';
  writeFileSync(csv, "\uFEFF" + report.map(r => r.map(quote).join(",")).join("\r\n") + "\r\n");
}
