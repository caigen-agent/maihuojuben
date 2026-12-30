// 把行业素材与公式骨架组装成 1000 条剧本：20 个行业 × 50 条。
const indA = require("./ind-a");
const indB = require("./ind-b");
const { formulas } = require("./formulas");

const industries = [...indA, ...indB].map((ind, i) => ({
  ...ind,
  index: String(i + 1).padStart(2, "0")
}));

const objections = [
  "这么贵，凭什么？",
  "网上同款便宜一半。",
  "这东西，真有用吗？",
  "用坏了怎么办？",
  "我买来送人，拿得出手吗？"
];

function hash(str) {
  let h = 0x811c9dc5;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

const pick = (arr, i) => arr[((i % arr.length) + arr.length) % arr.length];

const person = `【人物与声音】
主角用我上传的形象照生成，脸型、发型、服装全程保持一致。配音用我上传的声音样本，口语、语速偏快，不用播音腔。配角单独设定外观，不与主角换脸。`;

const compliance = `【验收与合规】
1. 第一帧静音看：能不能看出行业，有没有反常点？
2. 停在揭晓前，请没看过脚本的人猜下一步，猜不出就补铺垫。
3. 成片必须加 AI 生成内容标识；内容为虚构创作，不写“根据真实事件改编”。
4. 不出现真实品牌与真实人名；价格、销量、效果只用我提供的真实数字，没有就删。
5. 画面不生成字幕，字幕后期按时间轴烧录。`;

const PER_INDUSTRY = 50;

function buildScript(ind, formula, p, n) {
  const meta = formula.make({
    p,
    ind,
    k: n,
    truth: pick(ind.truths, n),
    closing: pick(ind.closings, n + 1),
    objection: pick(objections, n)
  });
  const coverBlock = meta.cover ? `${meta.cover}\n\n` : "";
  const body = `你是一名短视频导演兼编剧，为我做一条 ${formula.duration}竖屏卖货短片。观众要能看完，还要记住我的东西解决什么问题。

【替换表】动笔前换成你的真实信息：
- 产品：【${p.n}】
- 谁买：【${p.c}】
- 最扎心的痛点：【${p.p}】
- 一句证明：【${p.e}】
- 拍摄场景：【${p.s}】
- 价格与优惠：【填真实数字，没有就删这一行】

${person}

【分镜】
${meta.beats.join("\n")}

${coverBlock}${compliance}`;

  return {
    id: `${ind.key}-${String(n + 1).padStart(3, "0")}`,
    title: meta.title,
    industry: ind.name,
    industryKey: ind.key,
    industryIndex: ind.index,
    formula: formula.name,
    formulaNo: formula.no,
    duration: formula.duration,
    tagline: formula.tagline,
    product: p.n,
    replaces: ["产品", "目标顾客", "一句真实证明", "拍摄场景"],
    body
  };
}

const scripts = [];
const byIndustry = {};

for (const ind of industries) {
  const pairs = [];
  for (const formula of formulas) {
    for (const p of ind.products) {
      pairs.push({ formula, p, h: hash(`${ind.key}:${formula.no}:${p.n}`) });
    }
  }
  pairs.sort((a, b) => a.h - b.h);
  const chosen = pairs.slice(0, PER_INDUSTRY);
  byIndustry[ind.key] = chosen.map(({ formula, p }, n) => buildScript(ind, formula, p, n));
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
