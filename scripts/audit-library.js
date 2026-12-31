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
const replaced = new Map(revisions.map(r => [r.id, r.kept]));
const header = ["行业", "保留编号", "保留标题", "改写编号", "改写前标题", "改写后标题", "商品", "创意公式", "旧版整组引号台词相同", "类型"];
const report = [header];
assert.equal(scriptById.size, scripts.length);
assert.equal(worker.scripts.length, scripts.length);
assert.equal(compact.rows.length, scripts.length);
assert.equal(replaced.size, revisions.length);
assert(featured.every(s => s && !replaced.has(s.id)));
assert.equal(spotlights.size, Object.keys(byIndustry).length);
for (const id of spotlights.keys()) assert.equal(spotlights.get(id).name, scriptById.get(id).frame);
if (base) {
  assert.equal(previous.rows.length, scripts.length);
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
let i = 0, same = 0, sameLines = 0;
for (const [key, list] of Object.entries(byIndustry)) {
  const path = "docs/bodies/" + key + ".js";
  const pages = parsePack(read(path));
  const original = base && parsePack(before(path));
  const cloud = JSON.parse(read("cloudflare/public/script-bodies/" + key + ".json"));
  assert.deepEqual(Object.keys(pages), list.map(s => s.id));
  assert.deepEqual(Object.keys(cloud), Object.keys(pages));
  assert.equal(list.length, 600);
  const priorLines = new Map();
  for (const s of list) {
    const { id, title, body, product, formulaNo } = s;
    const row = [id, title, key, formulaNo, product];
    assert.deepEqual(compact.rows[i], row);
    assert.equal(worker.scripts[i].id, id);
    assert.equal(worker.scripts[i].title, title);
    assert.equal(worker.scripts[i].product, product);
    assert.equal(worker.scripts[i].formulaNo, formulaNo);
    assert.equal(pages[id], body);
    assert.equal(cloud[id], body);
    industryFrames.add(key + "/" + s.frame);
    check(current, key, title, body, s);
    if (base) {
      const prev = previous.rows[i];
      assert(prev[0] === id && prev[2] === key && prev[4] === product, id);
      priorLines.set(id, check(old, key, prev[1], original[id]));
      if (!replaced.has(id)) {
        assert.deepEqual(prev, row);
        assert.equal(original[id], body);
        same++;
      } else {
        assert.notEqual(prev[1], title);
        assert.notEqual(original[id], body);
        const kept = scriptById.get(replaced.get(id));
        assert(kept.industryKey === key && !replaced.has(kept.id));
        const equal = priorLines.get(id) === priorLines.get(kept.id);
        if (equal) sameLines++;
        report.push([s.industry, kept.id, kept.title, id, prev[1], title, product, s.formula, equal?"是":"否", spotlights.has(id)?"行业专稿":"新桥段配商品"]);
      }
    }
    i++;
  }
}
const surplus = m => Object.fromEntries(Object.entries(m).map(([k,v]) => [k, scripts.length-v.size]));
const stats = { scripts:i, industries:Object.keys(byIndustry).length, revised:revisions.length, unchanged:base && same,
  oldIdenticalDialoguePairs:base && sameLines, newFrames:new Set(revisions.map(r => scriptById.get(r.id).frame)).size,
  repeatedIndustryFrames:scripts.length-industryFrames.size, before:base && surplus(old), after:surplus(current) };
console.log(stats);
assert.equal(stats.repeatedIndustryFrames, 0);
for (const [k, n] of Object.entries(stats.after)) assert.equal(n, 0, k);
if (base && csv) {
  const quote = v => '"' + v.replaceAll('"','""') + '"';
  writeFileSync(csv, "\uFEFF" + report.map(r => r.map(quote).join(",")).join("\r\n") + "\r\n");
}
