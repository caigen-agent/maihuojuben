// 显式重排时才运行。常规构建读取已提交的 plan.json。
process.env.REPLAN_STORIES = "1";
const { assignments } = require("../data/library");
const out = require("node:path").join(__dirname,"../data/plots/plan.json");
const entries = Object.entries(assignments).map(([id,v]) => '  "' + id + '": ' + JSON.stringify(v));
require("node:fs").writeFileSync(out, "{\n" + entries.join(",\n") + "\n}\n");
