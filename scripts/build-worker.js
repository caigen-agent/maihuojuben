// 生成 Cloudflare Worker 的静态资源：docs 前端（去掉本地模拟接口）+ 后台 + 按行业打包的正文。
const fs = require("node:fs");
const path = require("node:path");
const { scripts, industries } = require("../data/library");

const root = path.join(__dirname, "..");
const docs = path.join(root, "docs");
const out = path.join(root, "cloudflare", "public");

fs.rmSync(out, { recursive: true, force: true });
fs.mkdirSync(out, { recursive: true });

for (const file of ["styles.css", "app.js", "pictos.js"]) {
  fs.copyFileSync(path.join(docs, file), path.join(out, file));
}
fs.cpSync(path.join(docs, "studio"), path.join(out, "studio"), { recursive: true });
fs.cpSync(path.join(docs, "fonts"), path.join(out, "fonts"), { recursive: true });

const html = fs
  .readFileSync(path.join(docs, "index.html"), "utf8")
  .replace(/\s*<script type="application\/json" id="home-catalog">.*?<\/script>/, "")
  .replace(/\s*<script defer src="api-shim\.js(\?[^"]*)?"><\/script>/, "");
fs.writeFileSync(path.join(out, "index.html"), html);

for (const file of ["admin.html", "admin.css", "admin.js"]) {
  fs.copyFileSync(path.join(root, "public", file), path.join(out, file));
}

// Worker 保留原有完整索引格式，独立于静态站的紧凑格式。
const { catalog, meta } = require("./catalog");
const payload = { catalog, scripts: scripts.map(meta) };
fs.writeFileSync(path.join(out, "data.js"), `window.MHJ=${JSON.stringify(payload)};\n`);

const bodyDir = path.join(out, "script-bodies");
fs.mkdirSync(bodyDir, { recursive: true });
const packs = new Map(industries.map((ind) => [ind.key, {}]));
for (const s of scripts) {
  const pack = packs.get(s.industryKey);
  if (pack) pack[s.id] = s.body;
}
for (const [key, pack] of packs) {
  fs.writeFileSync(path.join(bodyDir, `${key}.json`), JSON.stringify(pack));
}

const size = (fs.statSync(path.join(out, "data.js")).size / 1024 / 1024).toFixed(1);
console.log(
  `cloudflare/public 已生成：${scripts.length} 条正文打进 ${packs.size} 个行业包，data.js ${size} MB`
);
