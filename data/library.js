// 每行业 600 条剧本。先还原旧编号，再在重复位置补写，保留原商品及选片。
const indA = require("./ind-a");
const indB = require("./ind-b");
const indC = require("./ind-c");
const indD = require("./ind-d");
const indE = require("./ind-e");
const baseProfiles = require("./profiles");
const profiles = { ...baseProfiles, ...indE.profiles };
const { formulas } = require("./formulas");
const { frames } = require("./frames");
const { planner } = require("./plots/assign");
const serviceExclude = new Set(require("./frames-service-exclude"));
const { groups } = require("./keywords");

const newIndustryKeys = new Set(indE.industries.map((ind) => ind.key));
const serviceFrames = frames.filter((f) => !serviceExclude.has(f.id));

const industries = [...indA, ...indB, ...indE.industries].map((ind, i) => ({
  ...ind,
  products: [
    ...ind.products,
    ...((indC.products[ind.key]) || []),
    ...((indD.products[ind.key]) || [])
  ],
  index: String(i + 1).padStart(2, "0")
}));

const aliasesByIndustry = Object.create(null);
for (const ind of industries) {
  const merged = [
    ...((indC.aliases[ind.key]) || []),
    ...((indD.aliases[ind.key]) || []),
    ...((indE.aliases[ind.key]) || [])
  ];
  aliasesByIndustry[ind.key] = [...new Set(merged)];
}

const formulaByNo = new Map(formulas.map((f) => [f.no, f]));

function hash(str) {
  let h = 0x811c9dc5;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

const fmtTime = (sec) => `${String(Math.floor(sec / 60)).padStart(2, "0")}:${String(sec % 60).padStart(2, "0")}`;

function countWords(rows) {
  const spoken = rows.map((r) => (r.act.match(/“[^”]*”/g) || []).join("")).join("");
  const text = spoken || rows.map((r) => `${r.say || ""}${r.act || ""}`).join("");
  const n = (text.match(/[\u4e00-\u9fa5]/g) || []).length;
  return Math.max(5, Math.round(n / 5) * 5);
}

const PER_INDUSTRY = 600;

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
${frame.revised ? "- 实拍核验：所有演示与核对项只作拍摄提示，按真实资料与现场结果呈现，不预设效果。无法证实的删去或标注待确认。涉及客户资料只用脱敏样本，工业设备仅用专业人员提供的实拍素材。\n" : ""}- 平台合规红线：${profile.compliance} 不出现真实品牌、真实人名和编造的价格、销量、效果数字；没有真实数据就删掉对应台词。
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
const featuredIds = new Set([
  "beauty-590", "pets-500", "digital-209", "drinks-287",
  "jewelry-098", "restaurant-360", "womenswear-246", "travel-318"
]);
const plan = planner(featuredIds);

for (const ind of industries) {
  const pool = newIndustryKeys.has(ind.key) ? serviceFrames : frames;
  const ordered = [...pool].sort(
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
  byIndustry[ind.key] = chosen.map(({ frame, p }, n) => {
    const id = ind.key + "-" + String(n + 1).padStart(3, "0");
    return buildScript(ind, plan.choose(ind, id, p, frame), p, n);
  });
  scripts.push(...byIndustry[ind.key]);
}

const viral = require("./viral").create(industries,profiles);
for (const s of viral) byIndustry[s.industryKey].push(s);
scripts.length = 0;
for (const ind of industries) scripts.push(...byIndustry[ind.key]);

const scriptById = new Map(scripts.map((s) => [s.id, s]));

const industryMeta = industries.map((ind) => ({
  key: ind.key,
  index: ind.index,
  name: ind.name,
  count: byIndustry[ind.key].length,
  aliases: aliasesByIndustry[ind.key] || []
}));

const formulaMeta = formulas.map(({ no, name, line, duration, tagline }) => ({
  no,
  name,
  line,
  duration,
  tagline
}));

// 首页封面与剧本一一对应，更新选片时同步 public/studio 和首页短标题。
const featured = [...featuredIds].map((id) => scriptById.get(id));

// 搜索用：货品的通俗叫法、行业的同义叫法、同类词组。都只发一份。
const productKeywords = Object.create(null);
const aliasByIndustry = Object.create(null);
for (const ind of industries) {
  aliasByIndustry[ind.key] = aliasesByIndustry[ind.key] || [];
  for (const p of ind.products) {
    if (p.k && p.k.length) productKeywords[p.n] = p.k;
  }
}

module.exports = {
  revisions: plan.records,
  assignments: plan.assignments,
  industries: industryMeta,
  formulas: formulaMeta,
  scripts,
  byIndustry,
  scriptById,
  featured,
  search: {
    groups,
    products: productKeywords,
    aliases: aliasByIndustry
  }
};
