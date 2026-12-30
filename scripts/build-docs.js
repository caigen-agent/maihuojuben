// 生成 docs/：把前端与全部剧本打包成可直接放 GitHub Pages 的静态站点。
// 正文按行业拆成懒加载分片，打开某条剧本时只加载它所在的行业。
const fs = require("node:fs");
const path = require("node:path");
const { industries, formulas, scripts, featured, search } = require("../data/library");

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
    search,
    featured: featured.map(meta),
  },
  scripts: scripts.map(meta),
};

fs.writeFileSync(path.join(out, "data.js"), `window.MHJ=${JSON.stringify(payload)};\n`);

const bodiesDir = path.join(out, "bodies");
fs.rmSync(bodiesDir, { recursive: true, force: true });
fs.mkdirSync(bodiesDir, { recursive: true });
for (const ind of industries) {
  const entries = scripts
    .filter((s) => s.industryKey === ind.key)
    .map((s) => [s.id, s.body]);
  fs.writeFileSync(
    path.join(bodiesDir, `${ind.key}.js`),
    `Object.assign(window.MHJ_BODIES=window.MHJ_BODIES||{},{${entries
      .map(([id, body]) => `${JSON.stringify(id)}:${JSON.stringify(body)}`)
      .join(",")}});\n`
  );
}
fs.rmSync(path.join(out, "bodies.js"), { force: true });

fs.copyFileSync(path.join(root, "public/styles.css"), path.join(out, "styles.css"));
fs.copyFileSync(path.join(root, "public/pictos.js"), path.join(out, "pictos.js"));
fs.copyFileSync(path.join(root, "public/app.js"), path.join(out, "app.js"));
fs.rmSync(path.join(out, "fonts"), { recursive: true, force: true });
fs.cpSync(path.join(root, "public", "fonts"), path.join(out, "fonts"), { recursive: true });
fs.copyFileSync(path.join(__dirname, "static-api-shim.js"), path.join(out, "api-shim.js"));
fs.writeFileSync(path.join(out, ".nojekyll"), "");

const html = fs
  .readFileSync(path.join(root, "public/index.html"), "utf8")
  .replace(/href="\/styles\.css(\?[^"]*)?"/, 'href="styles.css$1"')
  .replace(/src="\/pictos\.js(\?[^"]*)?"/, 'src="pictos.js$1"')
  .replace(
    /<script defer src="\/app\.js(\?[^"]*)?"><\/script>/,
    '<script defer src="data.js$1"></script>\n<script defer src="api-shim.js$1"></script>\n<script defer src="app.js$1"></script>'
  );
fs.writeFileSync(path.join(out, "index.html"), html);

const kb = (Buffer.byteLength(fs.readFileSync(path.join(out, "data.js"))) / 1024 / 1024).toFixed(2);
console.log(`docs/ 已生成：${scripts.length} 条剧本，data.js ${kb} MB，正文 ${industries.length} 个行业分片`);
