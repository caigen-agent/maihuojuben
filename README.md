# 卖货剧本

10000 条按行业写好的短视频卖货剧本。登录后按行业挑一条，把【】里的关键词换成自己的产品、顾客和场景，整段复制给任意 AI 视频工具，就能开拍。

## 特点

- **10000 条剧本**：20 个行业，每个行业 500 条。
- **500 个爆款桥段**：每个桥段有自己的场景、人物关系和反转，同一行业里每个桥段只用一次。
- **9 个创意公式**：选题找麻烦、元素重组、黄金一秒、预期与反转、身份错位、产品接住摩擦、夸人式发言、收口动作、嫁接法。
- **免费使用**：注册登录后全部剧本可读、可复制，没有会员和充值。
- **按行业取材**：每条剧本的产品、痛点、证明和场景都来自本行业素材。
- **可直接开拍**：每条含适用产品、核心主角、目标受众、台词字数、创意公式拆解、五列分镜表、制作与合规卡。

## 运行

需要 Node.js 22.5 以上（使用内置 `node:sqlite`）。

```bash
node server.js
```

打开 <http://localhost:4399>，用能收信的邮箱注册即可使用。数据库在首次启动时自动创建于 `data/app.db`。

## 运营后台

后台在 <http://localhost:4399/admin>，用管理口令登录。口令通过环境变量设置：

```bash
ADMIN_TOKEN=你的口令 node server.js
```

没设置 `ADMIN_TOKEN` 时，会读取 `data/admin-token.txt`（本地测试口令放这里，文件不进仓库）；文件也不存在时临时生成一个，并打印在启动日志里。

后台能看到：注册用户列表（昵称、邮箱、注册时间、复制次数、最近复制时间）、每个用户复制过哪些剧本、近 14 天注册和复制走势、被复制最多的剧本，支持按邮箱或昵称搜索。登录失败 8 次会锁 10 分钟，后台会话 12 小时过期。

后台读的是当前服务的数据库：本地是 `data/app.db`，线上是 Cloudflare D1。线上后台地址和口令设置见下一节。

## 在线版

<https://maihuojuben.quanlian-exam.workers.dev>

线上是 Cloudflare Workers + D1：注册、登录、复制计数、运营后台都能收到真实数据，不依赖本机。后台在 <https://maihuojuben.quanlian-exam.workers.dev/admin>。

改完前端或剧本后，先重建静态资源，再部署：

```bash
node scripts/build-docs.js
node scripts/build-worker.js
```

```bash
cd cloudflare && npx wrangler deploy
```

后台口令存在 Worker 的 `ADMIN_TOKEN` secret 里，第一次部署或换口令时执行：

```bash
cd cloudflare && npx wrangler secret put ADMIN_TOKEN
```

数据库是 D1 `maihuojuben`，首次部署已跑过 `migrations/0001_init.sql`。注册只接受能收信的邮箱：先过格式和临时邮箱黑名单，再查域名的 MX 记录。

GitHub Pages 的 `docs/` 静态版 <https://caigen-agent.github.io/maihuojuben/> 仍可打开，但它用浏览器 localStorage 模拟账号，收集不到注册数据。要看真实访客请用上面的 Worker 地址。

## 目录

```
server.js            Node 版 HTTP 服务、注册登录、剧本接口、运营后台接口
public/              前端页面（原生 HTML / CSS / JS）
public/admin.html    运营后台页面
public/fonts/        Manrope 字体
data/ind-a.js        行业素材库 A（10 个行业）
data/ind-b.js        行业素材库 B（10 个行业）
data/formulas.js     9 个公式的元信息与分析维度
data/frames/         500 个爆款桥段，按公式分文件
data/library.js      组合出 10000 条剧本
scripts/build-docs.js      生成 GitHub Pages 静态版
scripts/build-worker.js    生成 Cloudflare Worker 的静态资源
scripts/static-api-shim.js 静态版在浏览器里模拟接口
cloudflare/          Cloudflare Worker + D1 部署（src/index.js、wrangler.jsonc）
docs/                静态版产物（GitHub Pages 从这里发布）
需求文档.md          产品需求与技术说明
```

## 说明

- 剧本为演示内容，产品名、痛点和场景是行业示例，用户复制后按替换表填真实信息。
- 价格、销量、效果只填真实数字；成片需加 AI 生成内容标识。
- 零第三方依赖，前后端都按原生方式写，改完刷新即见。
