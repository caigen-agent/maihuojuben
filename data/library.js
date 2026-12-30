// 10,000 条剧本：20 个行业 × 500 条。每行业把桥段均摊使用，每个桥段最多出现 3 次。
const indA = require("./ind-a");
const indB = require("./ind-b");
const profiles = require("./profiles");
const { formulas } = require("./formulas");
const { frames } = require("./frames");

const industries = [...indA, ...indB].map((ind, i) => ({
  ...ind,
  index: String(i + 1).padStart(2, "0")
}));

const formulaByNo = new Map(formulas.map((f) => [f.no, f]));

function hash(str) {
  let h = 0x811c9dc5;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

const pick = (arr, i) => arr[((i % arr.length) + arr.length) % arr.length];

const fmtTime = (sec) => `${String(Math.floor(sec / 60)).padStart(2, "0")}:${String(sec % 60).padStart(2, "0")}`;

function countWords(rows) {
  const spoken = rows.map((r) => (r.act.match(/“[^”]*”/g) || []).join("")).join("");
  const text = spoken || rows.map((r) => `${r.say || ""}${r.act || ""}`).join("");
  const n = (text.match(/[\u4e00-\u9fa5]/g) || []).length;
  return Math.max(5, Math.round(n / 5) * 5);
}

const PER_INDUSTRY = 500;

const usedTitles = new Set();

function uniqueTitle(raw, ind, frame) {
  let title = raw;
  if (usedTitles.has(title)) title = `${raw}（${ind.name}）`;
  if (usedTitles.has(title)) title = `${raw}（${ind.name}·${frame.name}）`;
  let n = 2;
  while (usedTitles.has(title)) title = `${raw}（${ind.name}·${n++}）`;
  usedTitles.add(title);
  return title;
}

function buildScript(ind, frame, p, n) {
  const profile = profiles[ind.key];
  const formula = formulaByNo.get(frame.formulaNo);
  const meta = frame.make({ p, ind, k: n });
  const rows = meta.rows.map((r) => ({ ...r, say: r.say || "" }));
  const words = countWords(rows);
  const table = [
    "| 时间 | 景别与画面 | 角色动作与台词 | 音效与 BGM | 花字与字幕重点 |",
    "| --- | --- | --- | --- | --- |",
    ...rows.map(
      (r) => `| ${fmtTime(r.t0)}–${fmtTime(r.t1)} | ${r.shot} | ${r.act} | ${r.sfx} | ${r.cap} |`
    )
  ].join("\n");
  const analysis = meta.analysis.map((v, i) => `- ${formula.analysis[i]}：${v}`).join("\n");

  const body = `《${meta.title}》—— ${formula.duration}场景剧分镜脚本

适用产品：【${p.n}】（${ind.name}示例，换成你的真实产品名与规格）
核心主角：【${profile.role}】（沿用我上传的形象照与声音样本，外观和声线全程一致）
目标受众：${profile.audience}
台词总字数：约 ${words} 字（含动作停顿、产品特写与镜头切换，节奏刚好 ${formula.duration}）

【创意公式拆解】
基于「${formula.name}」公式和 ${formula.duration}竖屏节奏，逐条拆开：
${analysis}

【分镜脚本】表格从左往右读：时间、景别与画面、角色动作与台词、音效与 BGM、花字与字幕重点。
${table}

【制作与合规卡】
- 画面与声音还原：主角沿用我上传的形象照，脸型、发型、服装全程一致；配音用我上传的声音样本，口语、语速适中，不用播音腔；${p.n}的特写严格对齐我上传的产品图，包装颜色、文字和形态不自行发挥；配角单独设定外观，不与主角换脸。
- 平台合规红线：${profile.compliance} 不出现真实品牌、真实人名和编造的价格、销量、效果数字；没有真实数据就删掉对应台词。
- 必备角标与声明：成片右下角或结尾小字标注“剧情为艺术创作 · 本品为普通商品，效果因人而异，不可替代药物或专业建议”；使用数字人、AI 画面或 AI 配音时，按平台要求添加 AIGC 标识；字幕后期按时间轴烧录，画面不生成字幕。`;

  return {
    id: `${ind.key}-${String(n + 1).padStart(3, "0")}`,
    title: uniqueTitle(meta.title, ind, frame),
    industry: ind.name,
    industryKey: ind.key,
    industryIndex: ind.index,
    formula: formula.name,
    formulaNo: formula.no,
    duration: formula.duration,
    tagline: formula.tagline,
    product: p.n,
    frame: frame.name,
    replaces: ["产品", "目标顾客", "一句真实证明", "拍摄场景", "主角形象"],
    body
  };
}

const scripts = [];
const byIndustry = {};

for (const ind of industries) {
  const ordered = [...frames].sort(
    (a, b) => hash(`${ind.key}:${a.id}`) - hash(`${ind.key}:${b.id}`)
  );
  const base = Math.floor(PER_INDUSTRY / ordered.length);
  const extra = PER_INDUSTRY % ordered.length;
  const chosen = [];

  ordered.forEach((frame, fi) => {
    const take = base + (fi < extra ? 1 : 0);
    const len = ind.products.length;
    const start = hash(`${ind.key}:${frame.id}:start`) % len;
    for (let j = 0; j < take; j++) {
      const p = ind.products[(start + j * 5) % len];
      chosen.push({ frame, p, h: hash(`${ind.key}:${frame.id}:${p.n}`) });
    }
  });

  chosen.sort((a, b) => a.h - b.h);
  byIndustry[ind.key] = chosen.map(({ frame, p }, n) => buildScript(ind, frame, p, n));
  scripts.push(...byIndustry[ind.key]);
}

const scriptById = new Map(scripts.map((s) => [s.id, s]));

const industryMeta = industries.map((ind) => ({
  key: ind.key,
  index: ind.index,
  name: ind.name,
  count: byIndustry[ind.key].length
}));

const formulaMeta = formulas.map(({ no, name, line, duration, tagline }) => ({
  no,
  name,
  line,
  duration,
  tagline
}));

const featured = industries.slice(0, 8).map((ind, i) => {
  const list = byIndustry[ind.key];
  return list[(i * 7 + 3) % list.length];
});

module.exports = {
  industries: industryMeta,
  formulas: formulaMeta,
  scripts,
  byIndustry,
  scriptById,
  featured
};
