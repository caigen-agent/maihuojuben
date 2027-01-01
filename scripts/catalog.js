// 两个发布目标共用同一份公开字段清单，正文只进入行业包。
const { industries, formulas, scripts, featured, search } = require("../data/library");

function meta(s) {
  const { id, title, industry, industryKey, industryIndex, formula, formulaNo,
    duration, tagline, product } = s;
  return { id, title, industry, industryKey, industryIndex, formula, formulaNo,
    duration, tagline, product, source: s.source };
}

const catalog = {
  industries, formulas, total: scripts.length, search, featured: featured.map(meta),
};

module.exports = { catalog, meta };
