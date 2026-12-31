const { T45, T60, S } = require("../frames/helpers");
const { alternatives } = require("../frames/revisions");
const short = [[0,1],[1,6],[6,12],[12,18],[18,24],[24,30]];
const proofShots = ["垂直俯拍","从人物肩后靠近","对焦手指停下的位置","固定侧机位","第一视角低头看","从对面反打","横向跟移到局部","前景虚化，保持焦点","平视中近景","从全景推进","顺着实拍回放拉近","缓慢拉远交代环境","取景框左右并列"];
const responses = ["主角让出画面，来人指向疑点","同伴抬手示意再看一次","摄影师循声转向画外","主角回过身，把记录摊开","来人从头看完，忽然追问","主角回到第一处停顿","现场的人把两次观察放在一起","一位旁观者弯身确认","主角把话筒朝向另一边","来人沉默片刻，补了一句","主角指向实际演示的条件","有人从画面边缘探过头来"];
const tones = ["现场声先入，保留停顿","轻敲声起，切同期声","短促弦音后留白","近收动作声，环境声退后","脚步渐近，开口前静半拍","先听见翻动声再切画面","周围声响渐弱，人物声靠前"];
const overrides = {
  "车位转让资料":["将车位实测图与车型宽度、开门空间叠在一起","柱子位置与车门打开的余量"],
  "亲子乐园门票":["把同行孩子的身高记录与项目公示逐项对照","各项目的身高与陪同要求"],
  "美白精华":["在透明试色板上摊开少量样品，镜头从侧面接近","实际质地及标签所列使用条件"],
  "鲨鱼裤":["将样裤套在可弯曲的人台上，侧拍坐下时的腰头","腰头宽度和弯折处"],
  "男士沙滩短裤":["把两条裤腿平铺对齐，再挂到人台上","裤脚宽度与站立时的轮廓"],
  "静音轮胎":["对照样胎上的规格和随附技术资料","轮胎型号、适配范围和测试条件"],
  "安全座椅":["指向产品说明里的适配表和标识","使用限制及专业安装要求"]
};
function demonstration(ind,p) {
  const replacement = overrides[p.n] || alternatives.get(p.n);
  if (replacement) return replacement;
  if (ind.key === "factory") return ["在展示台上对照技术资料，回放专业人员演示「"+p.a+"」的授权素材",p.e];
  if (ind.key === "wellness") return ["对照实物标示，展示包装上的使用说明和限制","规格、适用范围及注意事项"];
  return [p.a,p.e];
}
const spoken = line => "“"+line+"”";
const who = {
  "01":"来人", "02":"场外搭档", "03":"画外音", "04":"当事人", "05":"现场人物",
  "06":"顾客", "07":"当事人", "08":"来人", "09":"主持人"
};
const visual = {
  "01":"跟拍困境", "02":"搭建小舞台", "03":"动作特写", "04":"只拍反应",
  "05":"双人错位构图", "06":"正面近景", "07":"人物纪实", "08":"主观视角", "09":"节目开场"
};
const actionCuts = ["手部特写，保持动作连续", "当事人视角，一镜拍完", "左右同屏，近景与全貌同步", "从肩后拍到当事人的手", "固定机位，保留全过程", "从眼神切向手部", "侧拍，完整保留前后条件", "微距后拉远，交代位置", "动作起点与终点同框", "跟随指尖移动到关键位置", "先拍全貌，再补局部", "完整跟拍，原速回放"];
const bridge = ["来人补充", "客人低声说", "画外音", "同伴接话", "现场留言", "主角转述"];
function makeFrame(open,change,end,place,query,code,extra,check) {
  const [no,hook,start,voice] = open;
  const [pivot,move,reply] = change;
  const [result,last] = end;
  const issue = query + (/^(我想|侧面也|给我)/.test(query) ? "。" : "？");
  const label = hook + "，" + pivot;
  return {
    name:label, formulaNo:no,
    revised: true,
    make({ind,p}) {
      const [action,evidence] = demonstration(ind,p);
      const quick = ["03","07","08"].includes(no);
      const extended = ["02","05","09"].includes(no);
      const time = quick ? short : extended ? T60 : T45;
      const view = proofShots[code%13], reaction = responses[Math.floor(code/13)];
      const rows=[];
      const add=(...args)=>rows.push(S(time[rows.length],...args));
      const condition = "核对「"+evidence+"」";
      const concern = "「"+p.p+"」";
      const detail = "主角"+action+"。";
      const firstVoice = no==="06";
      add(place+"，"+visual[no]+"。"+start, firstVoice ? "顾客："+spoken(voice) : hook+"。", tones[code%tones.length], hook);
      add("切到"+p.n+"，"+view, (firstVoice ? "主角接住追问。" : who[no]+"："+spoken(voice))+
        (quick ? "后期字幕："+concern : bridge[code%bridge.length]+"："+spoken(p.p+"。")), "对白靠前，留一拍反应",p.p);
      add(place+"，"+pivot, move+"。"+spoken(reply), "贴近人物收音，动作落点转场",pivot);
      const extraShot = () => add(extra[0],(no==="02" ? p.n+"拟人旁白" : no==="05" ? "知情人" : "节目现场")+"："+spoken(extra[1]),"转场留出反应",no==="05"?"身份揭晓":p.n);
      if (no==="02" || no==="09") extraShot();
      add(p.s+"，"+actionCuts[code%actionCuts.length], detail+condition+"。","动作同期声，保留实际节奏",p.n+" · 实拍核对");
      if (no==="05") extraShot();
      add(view+"，"+place, reaction+"："+spoken(issue)+check+"。","音乐放轻，保留问话",query);
      add(result, spoken(last), "跟随动作收音，尾声淡出",last);
      const proof = p.n+"在"+p.s+"实拍，"+detail+condition+"，不推断长期效果。";
      const scenes = {
        "01":[start,voice,"把困扰"+concern+"落到具体情境。"+move,proof,result],
        "02":[start,p.n+"接下难题"+concern,move+"。"+reply,proof,result+"。"+last],
        "03":[start,voice,proof,move+"。追问："+issue,last],
        "04":[start+"。"+voice,proof,move+"。"+result,issue,reply+" "+last],
        "05":[start,voice+" "+move,proof,extra?.[0]+"。"+issue,result+"。"+last],
        "06":[voice,move,proof,issue,result+"。"+last],
        "07":[hook,start+"。"+voice,move+"。"+proof,issue,result+"。"+last],
        "08":[start,concern+"、"+pivot+"、"+query,move,proof,result+"。"+last],
        "09":[hook,start,move+"。"+reply,proof,result+"。"+last]
      };
      return {title:label+"｜"+p.n,rows,analysis:scenes[no]};
    }
  };
}
module.exports = {makeFrame};
module.exports.demonstration = demonstration;
