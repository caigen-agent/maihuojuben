# 卖货剧本

1000 条按行业写好的短视频卖货剧本。登录后按行业挑一条，把【】里的关键词换成自己的产品、顾客和场景，整段复制给任意 AI 视频工具，就能开拍。

## 特点

- **1000 条剧本**：20 个行业，每个行业 50 条。
- **9 个创意公式**：选题找麻烦、元素重组、黄金一秒、预期与反转、身份错位、产品接住摩擦、夸人式发言、收口动作、嫁接法。
- **免费使用**：注册登录后全部剧本可读、可复制，没有会员和充值。
- **按行业取材**：每条剧本的产品、痛点、证明和场景都来自本行业素材。
- **可直接开拍**：每条含替换表、人物与声音、逐镜分镜、封面要求、验收与合规。

## 运行

需要 Node.js 22.5 以上（使用内置 `node:sqlite`）。

```bash
node server.js
```

打开 <http://localhost:4399>，注册任意邮箱即可使用。数据库在首次启动时自动创建于 `data/app.db`。

## 在线版

<https://caigen-agent.github.io/maihuojuben/>

GitHub Pages 只能放静态文件，所以线上版是另一套：`docs/` 里是同一份前端，`docs/api-shim.js` 在浏览器里模拟注册登录和复制记录，账号只存在本机浏览器的 localStorage，换设备要重新注册；复制记录也只留在本机。本地 Node 版仍是完整后端。

改完前端或剧本后重新生成静态版：

```bash
node scripts/build-docs.js
```

## 目录

```
server.js            HTTP 服务、注册登录、剧本接口
public/              前端页面（原生 HTML / CSS / JS）
data/ind-a.js        行业素材库 A（10 个行业）
data/ind-b.js        行业素材库 B（10 个行业）
data/formulas.js     9 个公式骨架
data/library.js      组合出 1000 条剧本
scripts/build-docs.js      生成 GitHub Pages 静态版
scripts/static-api-shim.js 静态版在浏览器里模拟接口
docs/                      静态版产物（GitHub Pages 从这里发布）
需求文档.md          产品需求与技术说明
```

## 说明

- 剧本为演示内容，产品名、痛点和场景是行业示例，用户复制后按替换表填真实信息。
- 价格、销量、效果只填真实数字；成片需加 AI 生成内容标识。
- 零第三方依赖，前后端都按原生方式写，改完刷新即见。
