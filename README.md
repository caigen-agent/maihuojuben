# 卖货剧本

按行业写好的短视频卖货剧本。登录后按行业挑一条，把关键词换成自己的产品、顾客和场景，整段复制给任意 AI 视频工具，就能开拍。剧本库一直在加，站上不标总数。

## 特点

- **35 个行业，每行业 600 条基础稿，另有 500 条爆款改编**。商品和服务涵盖美妆护肤、珠宝配饰、餐饮门店、文旅景区、企业服务等。
- **同类词模糊搜索**：搜「保健品」出健康养生的剧本，搜「丝袜」出连裤袜和光腿神器，搜「AI 课程」出教育培训。不要求一字不差，同类的货都能当参照。
- **跨行业剧情检查**。按开场、推进和结局检查组合，去掉产品名复查标题，并对分镜中的画面、动作与对白做全库相似度筛查。
- **9 个创意公式**：选题找麻烦、元素重组、黄金一秒、预期与反转、身份错位、产品接住摩擦、夸人式发言、收口动作、嫁接法。
- **免费使用**：注册登录后全部剧本可读、可复制，没有会员和充值。
- **按行业取材**：每条剧本的产品、痛点、证明和场景都来自本行业素材。
- **可直接开拍**：每条含适用产品、核心主角、目标受众、台词字数、创意公式拆解、五列分镜表、制作与合规卡。

## 爆款剧本

入口 `#/viral`。首批 25 个公开案例各改编 20 条，覆盖全部 35 个行业。详情保留资料链接、原作线索、热度口径和改编方法。单条视频与无正式剧名的案例用编辑拟题。播放、点赞和估算互动只描述参考案例，不能据此推断成交表现。站内复制只取拍摄稿，来源链接保留在详情。

- `data/viral/sources.json` 按编号顺序列出五个平台的来源与数据说明。新增案例时在末尾追加，已有排序决定编号。
- `stories.txt`、`answers.txt` 与 `index.js` 定义角色、开场、转折、收尾和行业演示。`leads.txt` 单独编写各案例首条。`products.json` 固定编号与商品。
- 两个站点均按同一编号归入行业。发布前重建两套资源，运行 `node scripts/audit-library.js 3632c19` 和 `node scripts/compare-plots.js`。前者核验原有 21,000 条和新增稿件，后者检查剔除商品素材后的分镜相似度。

## 基础剧本去重与复查

本次从 `54092cd` 更新。35 个行业共 21,000 条，沿用原有的编号和商品。保留原来的 35 篇行业专稿、8 条首页选片及 14 条与商品匹配的老故事。新增独立专稿见 `data/plots/originals.js`。其余由 `data/plots/` 的情节素材和行业问题组合。历史复制记录将显示原编号下的新内容。

`plan.json` 固定每个改写编号所用的组合、地点和追问。常规构建只读该表。调整原有素材时保持行序。仅在有意重排组合时使用 `node scripts/plan-stories.js`，重排后重新核验。每个开场、推进和结局可以单独复用，两两配对在全库组合稿内各用一次。同一商品不会在组合稿内重复任一段。

```bash
node scripts/build-docs.js
node scripts/build-worker.js
node scripts/audit-library.js 54092cd /tmp/plot-changes.csv
node scripts/compare-plots.js 54092cd
node scripts/compare-plots.js
```

审计检查编号、商品、保留稿、分镜时间轴、两套构建内容和情节配对。相似度检查以剧本为单位，去除商品及素材字段后，从画面和动作对白中取连续三字集合，计算两两 Dice 系数。0.50 为本项目筛查线，包含边界。重复内容还要结合人物动机、转折与结果检视，不能仅凭系数断定题材完全不同。部分专稿沿用相同的景别说明，动作与故事单独核对。

## 运行

需要 Node.js 22.5 以上（使用内置 `node:sqlite`）。

```bash
node server.js
```

打开 <http://localhost:4399>，用能收信的邮箱注册即可使用。数据库在首次启动时自动创建于 `data/app.db`。

## 运营后台

后台在 <http://localhost:4399/admin>，用管理员账号登录。默认账号 `admin`，默认密码 `maihuo2026`。第一次登录后，在页面底部「登录账号」里改掉默认账号和密码。

没改过账号密码又忘了密码时，删除 `data/app.db` 里的 `admin_user` 记录，重启服务会重新生成默认账号。

后台能看到：注册用户列表（昵称、邮箱、注册时间、复制次数、最近复制时间）、每个用户复制过哪些剧本、近 14 天注册和复制走势、被复制最多的剧本，支持按邮箱或昵称搜索。登录失败 8 次会锁 10 分钟，后台会话 12 小时过期。

后台读的是当前服务的数据库：本地是 `data/app.db`，线上是 Cloudflare D1。线上后台地址和升级步骤见下一节。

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

后台账号密码存在 D1 的 `admin_user` 表里。首次部署或升级时执行一次建表：

```bash
cd cloudflare && npx wrangler d1 execute maihuojuben --remote --file=migrations/0002_admin_user.sql
```

表建好后第一次打开登录页会生成默认账号 `admin` / `maihuo2026`，登录后在后台修改。

数据库是 D1 `maihuojuben`，首次部署已跑过 `migrations/0001_init.sql`。注册只接受能收信的邮箱：先过格式和临时邮箱黑名单，再查域名的 MX 记录。

手机备用站 <https://caigen-agent.github.io/maihuojuben/> 使用 GitHub Pages 发布 `docs/`。当正式站连接超时时，可直接分享这个链接。账号和复制记录只保存在当前浏览器，和正式站互不相通。首次使用请单独注册，避免复用正式站密码。清除站点数据会清除本地记录。

备用站首页内嵌行业、公式和精选卡片，进入剧本库后才加载紧凑索引 `data.js`，正文按行业加载。列表或正文下载失败时可在原页面重试。只更新备用站时，运行 `node scripts/build-docs.js`，提交源码和生成的 `docs/` 并推送至 `main`，无需部署 Worker。

## 目录

```
server.js            Node 版 HTTP 服务、注册登录、剧本接口、运营后台接口
public/              前端页面（原生 HTML / CSS / JS）
public/admin.html    运营后台页面
public/fonts/        Manrope 字体
data/ind-a.js        行业素材库 A（10 个行业的基础货品）
data/ind-b.js        行业素材库 B（10 个行业的基础货品）
data/ind-c.js        每个行业补充 20 个电商高频货品，附行业同义叫法
data/keywords.js     同类词组，搜索时按组扩展
data/formulas.js     9 个公式的元信息与分析维度
data/frames/         500 个爆款桥段，按公式分文件
data/library.js      组合剧本，并导出搜索索引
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
