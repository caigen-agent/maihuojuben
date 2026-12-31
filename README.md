# 卖货剧本

按行业写好的短视频卖货剧本。登录后按行业挑一条，把关键词换成自己的产品、顾客和场景，整段复制给任意 AI 视频工具，就能开拍。剧本库一直在加，站上不标总数。

## 特点

- **35 个行业，每行业 600 条**。商品和服务涵盖美妆护肤、珠宝配饰、餐饮门店、文旅景区、企业服务等。
- **同类词模糊搜索**：搜「保健品」出健康养生的剧本，搜「丝袜」出连裤袜和光腿神器，搜「AI 课程」出教育培训。不要求一字不差，同类的货都能当参照。
- **775 个桥段**。原有 500 个，新增 240 个跨行业桥段和 35 个行业专稿。同一行业内每个桥段只用一次，跨行业允许按不同商品改编。
- **9 个创意公式**：选题找麻烦、元素重组、黄金一秒、预期与反转、身份错位、产品接住摩擦、夸人式发言、收口动作、嫁接法。
- **免费使用**：注册登录后全部剧本可读、可复制，没有会员和充值。
- **按行业取材**：每条剧本的产品、痛点、证明和场景都来自本行业素材。
- **可直接开拍**：每条含适用产品、核心主角、目标受众、台词字数、创意公式拆解、五列分镜表、制作与合规卡。

## 剧本去重与复查

保留原有编号和商品，按同行业桥段编号去重，优先保留首页选片，其余保留首次出现的版本。修订沿用原编号，历史复制记录对应的标题和正文会显示新版。行业专稿在 `data/frames/spotlights.js`，跨行业新桥段在 `data/frames/scenes.js`。行业分配逻辑在 `data/frames/revisions.js`，扩库前需比对旧版，避免改变无关编号。

生成两套发布文件后运行 `node scripts/audit-library.js`，检查编号、标题、正文、分镜、动作栏中的整组引号文本、同行业首镜与画面序列、分镜时间轴以及两套发布文件的一致性。检查基于精确匹配，不判断所有近义故事。复核本次替换可运行 `node scripts/audit-library.js 1c3d646 /tmp/revisions.csv`。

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
