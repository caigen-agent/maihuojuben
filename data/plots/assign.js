// 开场、推进、收尾各自包含可表演的动作与对白，编号不参与输出文案。
// 151 为素数。在平面上取 x、y、x+37y 三个坐标，任意两个就能确定另一个。
// 因而只要一对 (x,y) 不重复，(开场,结局)、(推进,结局) 也不可能重复。
const source = require("./openings");
const settings = require("./industries");
const checks = require("./checks");
const n = 151;
function parse(lines, fields) {
  if (lines.length !== n) throw Error("情节模块数量有误");
  const rows = lines.map(line => line.split("|"));
  for (let i=0; i<fields; i++) {
    if (new Set(rows.map(row => row[i])).size !== n || rows.some(row => row.length !== fields || !row[i])) {
      throw Error("情节内容重复或缺项，列 " + i);
    }
  }
  return rows;
}
const openings = Object.entries(source).flatMap(([no, group]) =>
  group.trim().split("\n").map(s => [no, ...s.split("|")])
);
parse(openings.map(row=>row.slice(1).join("|")), 3);
const turns = parse(require("./turns"), 3);
const endings = parse(require("./endings"), 2);
const legacy = new Set([
  "womenswear-177", "menswear-226", "menswear-256", "snacks-161", "fresh-136",
  "fresh-492", "home-225", "home-300", "home-386", "jewelry-056", "jewelry-364",
  "jewelry-432", "farm-166", "farm-203"
]);
const originals = require("./originals");
const spotlights = require("../frames/spotlights");
const { makeFrame } = require("./render");
const reveals = require("./reveals");
const identities = require("./identity");
const extra = new Map();
for(const [no,details] of Object.entries(reveals)) {
  const group = openings.filter(o=>o[0]===no);
  if (details.length !== group.length) throw Error("额外一镜缺失");
  group.forEach((o,i)=>extra.set(o[1],[details[i], ...(no==="05" ? identities[i] : [])].map(x=>x.split("|"))));
}

function compatible(ind, p, open, change, end) {
  const whole = open.join("") + change.join("") + end.join("");
  if (/孩子|儿童|爸妈|家长/.test(whole) && !["baby","education","travel","hotel","fresh","home","snacks","office","restaurant","pets","furniture"].includes(ind.key)) return false;
  if (/送人|家人|礼物|群聊|拍照|大屏|资料发|门口|收礼|第一排|录给|门外|旁观|话筒|好评|差评|举手/.test(whole) && ["clinic","finance","legal"].includes(ind.key)) return false;
  if (/一张地图|开车|回家量|尺寸|卷尺/.test(end[0]) && !["home","furniture","renovation","realestate","digital","auto","womenswear","menswear","carsale","office"].includes(ind.key)) return false;
  if (/隐私信息/.test(change[1]) && !["legal","finance","clinic","knowledge","enterprise","realestate","hr","education","training","carsale","wedding"].includes(ind.key)) return false;
  if (/老师|师父|新人|学员/.test(open[1]) && /老师|师父|新人|学员/.test(change[0])) return false;
  // 需要专业判断的行业仅安排流程、资料或范围核对。避免把私密资料给旁人看。
  if (["legal","finance","clinic"].includes(ind.key) &&
      /直播|人群|门外的人|陌生|小区议事|全家投票|人拍|孩子|问家|路人|路过|给家人|给家庭|家庭群|全家|门外新|支付|购物|发给|群聊|投影|围观|后排|投到|定金|交易|优惠|礼物|收款|降了一档|公开|群里/.test(whole)) return false;
  if (/酒/.test(p.n) && /孩子|儿童|未成年|校园|学员|学生|课堂|家长/.test(whole)) return false;
  if (/人不在|没来|没到场|空椅子/.test(open[1]+open[2]) && /真正要用的人|坐在旁边/.test(end[0])) return false;
  if (/赶|班车|来不及/.test(open[1]+open[2]) && /一杯茶|赶着|不赶|慢慢|改天|多留/.test(end.join(""))) return false;
  if (/不肯进来/.test(open[1]) && /迈步|换位|重演|转身|各自|绕过|坐到|座次/.test(change[1])) return false;
  if (/听不见|原声|静音|沉默|关了配乐/.test(open[1]) && /听一听|耳机|录音|配乐/.test(change[1]+end[0])) return false;
  if (/自己选|不肯|今天专看|撤回|价格|划掉|赠品/.test(open[1]+open[3]) && /降了一档|最贵|当场|收款|赠品|礼包/.test(end[0])) return false;
  if (["franchise","factory","enterprise","hr","training","carsale"].includes(ind.key)
    && /爸爸|爸看|送人|孩子|家里人|家里的|家人|口袋卡|家里的尺度|礼物|收礼人|购物|优惠券/.test(whole)) return false;
  if (open[0] === "05" && /主角被|主讲人/.test(open[1]) && /给顾客|同事给|交给新人/.test(end[0])) return false;
  return true;
}

function planner(featured) {
  // 用固定顺序分配，相同代码和原商品表在两个站点生成完全相同的正文。
  const deck = Array.from({length:n*n}, (_,i)=>i);
  let state = 19081997;
  for (let i=deck.length-1;i>0;i--) {
    state = (Math.imul(1664525, state)+1013904223) >>> 0;
    const j = state % (i+1);
    [deck[i],deck[j]] = [deck[j],deck[i]];
  }
  const products = new Map(), seen = new Set(), sites = new Map();
  const records = [];
  // 分配表固定旧编号的三段情节，修改某个场景时不会重排其他剧本。
  const saved = process.env.REPLAN_STORIES === "1" ? null : require("./plan.json");
  const assignments = {};
  function selected(ind,id,p,ticket,placeIndex,qIndex) {
    const x=ticket%n, y=Math.floor(ticket/n), z=(x+37*y)%n;
    const open=openings[x], change=turns[y], end=endings[z];
    const place=settings[ind.key][0].split("|")[placeIndex];
    const question=settings[ind.key][1].split("|")[qIndex];
    const action=checks[ind.key].split("|")[qIndex];
    if (!place || !question || !action || !compatible(ind,p,open,change,end)) throw Error("需复核分配 "+id);
    assignments[id]=[ticket,placeIndex,qIndex];
    if (originals.has(id)) {
      records.push({id,original:true});
      return originals.get(id);
    }
    records.push({id,opening:open[1],turn:change[0],ending:end[0]});
    const scenes = extra.get(open[1]);
    const reveal = scenes && scenes[(z+y*3)%scenes.length];
    return makeFrame(open,change,end,place,question,(x+79*y)%n,reveal,action);
  }
  const recent = new Map();
  return {
    records, assignments,
    choose(ind, id, p, original) {
      if (spotlights.has(id)) return spotlights.get(id);
      if (legacy.has(id) || featured.has(id)) return original;
      if (saved) return selected(ind,id,p,...saved[id]);
      if (!products.has(p.n)) products.set(p.n,[new Set(),new Set(),new Set()]);
      const [began,turned,closed] = products.get(p.n);
      if (!sites.has(ind.key)) sites.set(ind.key,settings[ind.key].map(x=>x.split("|")));
      const [places, questions] = sites.get(ind.key);
      const actions=checks[ind.key].split("|");
      if (actions.length!==questions.length) throw Error(ind.key);
      for (let i = deck.length-1; i>=0; i--) {
        const ticket = deck[i], x = ticket % n, y = Math.floor(ticket/n), z = (x+37*y)%n;
        if (began.has(x) || turned.has(y) || closed.has(z)) continue;
        if (deck.length-i<350 && [x, y+n, z+2*n].some(slot=>records.length-(recent.get(slot)??-100)<24)) continue;
        const open = openings[x], change = turns[y], end = endings[z];
        if (!compatible(ind,p,open,change,end)) continue;
        const pick = (pool, offset, key) => {
          for (let j=0;j<pool.length;j++) {
            const item = pool[(offset+j)%pool.length];
            if (!seen.has(key+item)) return item;
          }
        };
        const place = pick(places, y, "o"+x);
        const question = pick(questions, x+3*y, "q"+z);
        if (!place || !question || seen.has(ind.key+x+question) || seen.has(ind.key+y+"turn"+question)) continue;
        seen.add(ind.key+x+question);
        seen.add(ind.key+y+"turn"+question);
        seen.add("o"+x+place);
        seen.add("q"+z+question);
        deck[i] = deck[deck.length-1];
        deck.pop();
        began.add(x); turned.add(y); closed.add(z);
        for (const slot of [x, y+n, z+2*n]) recent.set(slot, records.length);
        return selected(ind,id,p,ticket,places.indexOf(place),questions.indexOf(question));
      }
      throw Error("缺少匹配的情节：" + id);
    }
  };
}
module.exports = {planner};
