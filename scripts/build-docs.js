// 生成 docs/：把前端与 1000 条剧本打包成可直接放 GitHub Pages 的静态站点。
const fs = require("node:fs");
const path = require("node:path");
const { industries, formulas, scripts, featured } = require("../data/library");

const root = path.join(__dirname, "..");
const out = path.join(root, "docs");
fs.mkdirSync(out, { recursive: true });

const meta = (s) => ({
  id: s.id,
  title: s.title,
  industry: s.industry,
  industryKey: s.industryKey,
  industryIndex: s.industryIndex,
  formula: s.formula,
  formulaNo: s.formulaNo,
  duration: s.duration,
  tagline: s.tagline,
  product: s.product,
});

const payload = {
  catalog: {
    industries,
    formulas,
    total: scripts.length,
    featured: featured.map(meta),
  },
  scripts: scripts.map(meta),
};

fs.writeFileSync(path.join(out, "data.js"), `window.MHJ=${JSON.stringify(payload)};\n`);
fs.writeFileSync(
  path.join(out, "bodies.js"),
  `window.MHJ_BODIES=${JSON.stringify(Object.fromEntries(scripts.map((s) => [s.id, s.body])))};\n`
);
fs.copyFileSync(path.join(root, "public/styles.css"), path.join(out, "styles.css"));
fs.copyFileSync(path.join(root, "public/app.js"), path.join(out, "app.js"));
fs.copyFileSync(path.join(__dirname, "static-api-shim.js"), path.join(out, "api-shim.js"));
fs.writeFileSync(path.join(out, ".nojekyll"), "");

const html = fs
  .readFileSync(path.join(root, "public/index.html"), "utf8")
  .replace('href="/styles.css"', 'href="styles.css"')
  .replace(
    '<script src="/app.js"></script>',
    '<script src="data.js"></script>\n<script src="api-shim.js"></script>\n<script src="app.js"></script>'
  );
fs.writeFileSync(path.join(out, "index.html"), html);

const kb = (Buffer.byteLength(fs.readFileSync(path.join(out, "data.js"))) / 1024 / 1024).toFixed(2);
console.log(`docs/ 已生成：${scripts.length} 条剧本，data.js ${kb} MB`);
