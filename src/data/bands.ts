// 由 scripts/build-econ-data.mjs 生成（act3autochess V3_1_1 bandDataListDict），不要手改；发起人名字来自 PRTS 策略报告
export interface Band { id: string; leader: string; title: string; hp: number; desc: string; covs: string[]; fastOff: boolean }
export const BANDS: Band[] = [
 {
  "id": "band_amiya",
  "leader": "阿米娅",
  "title": "众志合一",
  "hp": 25,
  "desc": "被动效果：场上存在3、4或5种以上激活盟约时，所有干员攻击力、生命上限分别+20%/30%/40%",
  "covs": [],
  "fastOff": false
 },
 {
  "id": "band_sarkazb",
  "leader": "歌利亚",
  "title": "坚不可摧",
  "hp": 40,
  "desc": "被动效果：初始目标生命值为40点",
  "covs": [],
  "fastOff": false
 },
 {
  "id": "band_emperor",
  "leader": "大帝",
  "title": "加急调派",
  "hp": 26,
  "desc": "被动效果：我方干员每次部署后都会使自身在本场战斗内的再部署时间-50%",
  "covs": [],
  "fastOff": false
 },
 {
  "id": "band_qalaisa",
  "leader": "卡莱莎",
  "title": "食腐之蝶",
  "hp": 26,
  "desc": "被动效果：我方干员被击倒时，场上剩余我方单位攻击力+20%（最大+200%，持续至被击倒或战斗结束）",
  "covs": [],
  "fastOff": false
 },
 {
  "id": "band_ioleta",
  "leader": "伊奥莱塔·罗素",
  "title": "统御号令",
  "hp": 29,
  "desc": "被动效果：战斗开始时，场上每有1名精锐干员，精锐干员的攻击力、生命上限+10%",
  "covs": [],
  "fastOff": false
 },
 {
  "id": "band_survive",
  "leader": "百炼嘉维尔",
  "title": "意志鼓舞",
  "hp": 27,
  "desc": "拖拽使用（消耗0）：选择一名我方干员，下次战斗开始时立即击倒并复活，并获得额外2次复活次数",
  "covs": [],
  "fastOff": false
 },
 {
  "id": "band_price",
  "leader": "天空盒",
  "title": "内部货源",
  "hp": 28,
  "desc": "点击使用（消耗0）：下一件购买的装备价格-1（最多减至0）",
  "covs": [],
  "fastOff": false
 },
 {
  "id": "band_transfer",
  "leader": "风丸",
  "title": "纸片替身",
  "hp": 25,
  "desc": "拖拽使用（消耗0）：选择一名调度中心内的干员，使其变为相同等阶的随机干员（每回合限2次）",
  "covs": [],
  "fastOff": false
 },
 {
  "id": "band_dance",
  "leader": "妮芙",
  "title": "溃心领域",
  "hp": 28,
  "desc": "拖拽使用（消耗0）：选择一个可用地块，战斗开始后首次经过该地块的敌人获得恐惧，持续3秒（每回合限1次）\n第4、8、12回合时升级，增加使用次数",
  "covs": [],
  "fastOff": true
 },
 {
  "id": "band_copy",
  "leader": "夕",
  "title": "幻画为真",
  "hp": 28,
  "desc": "拖拽使用（消耗0）：选择一名我方干员，获得他的复制体，包括精锐状态和携带的装备（每场模拟限1次）",
  "covs": [],
  "fastOff": false
 },
 {
  "id": "band_jenga",
  "leader": "但书",
  "title": "条文修正",
  "hp": 26,
  "desc": "第4回合解锁\n拖拽使用（消耗0）：选择一名我方干员，使该干员已激活的所有盟约层数+9（冷却3回合）",
  "covs": [],
  "fastOff": true
 },
 {
  "id": "band_evolve",
  "leader": "大嘴莫布",
  "title": "全场聚焦",
  "hp": 26,
  "desc": "拖拽使用（消耗1）：选择一名我方干员，下次战斗开始时变为精锐干员，持续至战斗结束",
  "covs": [],
  "fastOff": false
 },
 {
  "id": "band_jesica",
  "leader": "杰西卡",
  "title": "集结指示",
  "hp": 22,
  "desc": "被动效果：在第4、7、10、13回合进入休整期时获得1个<寻呼模块>\n<寻呼模块>：装备时销毁，在调度中心出现至多3名拥有该干员第一盟约的其他干员，免费获取其中1名（等阶不高于当前调度中心）",
  "covs": [],
  "fastOff": true
 },
 {
  "id": "band_takecare",
  "leader": "华法琳",
  "title": "重点监护",
  "hp": 24,
  "desc": "被动效果：战斗开始时，使场上每个不同等阶的1个随机我方干员所属的已激活盟约层数+1\n调度中心等级达到3级、5级时升级使盟约层数额外+1",
  "covs": [],
  "fastOff": false
 },
 {
  "id": "band_shield",
  "leader": "桑葚",
  "title": "药枚实验",
  "hp": 24,
  "desc": "拖拽使用（消耗0）：选择一名我方干员，在下次战斗开始时获得效果：每次攻击时有20%的概率获得1层护盾（最多1层）\n第7回合时效果升级",
  "covs": [],
  "fastOff": false
 },
 {
  "id": "band_smith",
  "leader": "奥达",
  "title": "全力熔铸",
  "hp": 26,
  "desc": "被动效果：在第3、6、9、12、14回合进入休整期时获得1件当前调度中心等级的随机装备",
  "covs": [],
  "fastOff": true
 },
 {
  "id": "band_weakness",
  "leader": "陈",
  "title": "以己之长",
  "hp": 26,
  "desc": "被动效果：所有干员造成的物理和法术伤害变为弱点伤害（根据敌人的防御力和法术抗性变更伤害类型），精锐干员额外获得攻击力+16%，攻击速度+16",
  "covs": [],
  "fastOff": false
 },
 {
  "id": "band_lmlee",
  "leader": "老鲤",
  "title": "得闲饮茶",
  "hp": 27,
  "desc": "被动效果：第1、2回合的资金暂存至第3回合发放；第3回合进入休整期时，获得2、4阶随机干员各1名",
  "covs": [],
  "fastOff": false
 },
 {
  "id": "band_fang",
  "leader": "芬",
  "title": "协力共进",
  "hp": 24,
  "desc": "被动效果：第8、10、12、14回合进入休整期时获得1个<信标>\n<信标>：装备时销毁携带干员，在调度中心出现2名同等阶干员，免费获得其中1名；被销毁干员在下回合传递给对应盟约人数最多的队友",
  "covs": [],
  "fastOff": true
 },
 {
  "id": "band_amedic",
  "leader": "Touch",
  "title": "外勤医疗",
  "hp": 28,
  "desc": "被动效果：所有玩家场上出现一名<预备干员-医疗>；战斗开始时，若场上至少有2名精锐干员，则替换为<Touch>",
  "covs": [],
  "fastOff": false
 },
 {
  "id": "band_mech",
  "leader": "森蚺",
  "title": "暴躁铁皮",
  "hp": 29,
  "desc": "被动效果：第1回合获得1名可以装备4件装备的特殊干员<“暴躁铁皮”>",
  "covs": [],
  "fastOff": true
 },
 {
  "id": "band_treasure",
  "leader": "寻宝人",
  "title": "宝藏探机",
  "hp": 22,
  "desc": "拖拽使用（消耗1）：选择一个可用地块，部署1个<“模拟宝藏”>（冷却3回合）\n<“模拟宝藏”>：被敌人触碰就会永久消失，战斗结束时若仍存在则获得额外1资金",
  "covs": [],
  "fastOff": true
 },
 {
  "id": "band_upgrade",
  "leader": "缪尔赛思",
  "title": "至纯凝结",
  "hp": 28,
  "desc": "拖拽使用（消耗0）：选择一名我方干员，立即使该干员晋升为精锐干员（每场模拟限1次）",
  "covs": [],
  "fastOff": false
 },
 {
  "id": "band_breakaway",
  "leader": "Misery",
  "title": "消解空间",
  "hp": 27,
  "desc": "拖拽使用（消耗0）：选择一名我方干员，下场战斗开始后首次受到伤害时使其击倒，并召唤整备区最右侧干员",
  "covs": [],
  "fastOff": true
 },
 {
  "id": "band_damaztic",
  "leader": "“变形者集群”",
  "title": "变形同构",
  "hp": 22,
  "desc": "被动效果：每5回合获得1件特殊装备<变形同构体>\n<变形同构体>：与特定装备一同装备时装备者将视为特定盟约成员",
  "covs": [],
  "fastOff": true
 },
 {
  "id": "band_fund",
  "leader": "小贾斯汀",
  "title": "私募基金",
  "hp": 23,
  "desc": "点击使用（消耗0）：随机获得1-6资金（冷却回合数等同于获得资金）",
  "covs": [],
  "fastOff": false
 },
 {
  "id": "band_gain",
  "leader": "铃兰",
  "title": "御守之力",
  "hp": 20,
  "desc": "拖拽使用（消耗0）：选择一名我方干员，触发该干员的<获得时>类特质",
  "covs": [],
  "fastOff": false
 },
 {
  "id": "band_prepfin",
  "leader": "苏苏洛",
  "title": "强制休整",
  "hp": 21,
  "desc": "拖拽使用（消耗0）：选择一名我方干员，使该干员的<休整期结束时>类特质本回合可以额外触发一次",
  "covs": [],
  "fastOff": false
 },
 {
  "id": "band_mess",
  "leader": "昆图斯",
  "title": "不稳定要素",
  "hp": 24,
  "desc": "第4回合解锁\n拖拽使用（消耗0）：选择一名我方干员，立即使其变为更高一阶的随机干员（最高不超过6阶）",
  "covs": [],
  "fastOff": true
 },
 {
  "id": "band_protect",
  "leader": "信仰搅拌机",
  "title": "献身护卫",
  "hp": 27,
  "desc": "第4回合解锁\n点击使用（消耗0）：自身目标生命值降至与场上最低的玩家相同并获得等同损失生命值的资金（至多10资金），在<休整期结束时>为该玩家回复等额目标生命值",
  "covs": [],
  "fastOff": true
 },
 {
  "id": "band_random",
  "leader": "“追随者们”",
  "title": "好多委托！",
  "hp": 21,
  "desc": "被动效果：每次进入休整期时，从2个随机指令中选择1个并替换当前指令",
  "covs": [],
  "fastOff": true
 },
 {
  "id": "band_cannot",
  "leader": "坎诺特",
  "title": "利滚利",
  "hp": 27,
  "desc": "被动效果：每回合剩余的资金可以继承，剩余至少5资金时，每回合额外获得1资金",
  "covs": [],
  "fastOff": false
 },
 {
  "id": "band_ducklord",
  "leader": "鸭爵",
  "title": "“神秘顾客”",
  "hp": 29,
  "desc": "被动效果：从第5回合起，你和队友遭遇的部分敌人可能会替换为<鸭爵>、<高普尼克>、<流泪小子>、<圆仔>，击倒这些敌人可以获得1资金奖励（包括联防阶段）",
  "covs": [],
  "fastOff": true
 },
 {
  "id": "band_rich",
  "leader": "琳琅诗怀雅",
  "title": "最佳品味",
  "hp": 24,
  "desc": "消耗资金达到60时解锁\n点击使用（消耗0）：随机获取当前调度中心内的1名干员\n消耗资金达到120时升级为获取2名",
  "covs": [],
  "fastOff": true
 },
 {
  "id": "band_substitute",
  "leader": "巫恋",
  "title": "替身娃娃",
  "hp": 25,
  "desc": "被动效果：每回合首次出售初始干员时，改为与调度中心中随机1名干员交换",
  "covs": [],
  "fastOff": true
 },
 {
  "id": "band_sell",
  "leader": "三船光平",
  "title": "东之极道",
  "hp": 22,
  "desc": "拖拽使用（消耗0）：选择一名我方干员，将其出售并为所有已激活盟约叠加等同于该干员等阶的层数",
  "covs": [],
  "fastOff": true
 },
 {
  "id": "band_support",
  "leader": "雅拉",
  "title": "人才锁定",
  "hp": 24,
  "desc": "点击使用（消耗1）：刷新调度中心，必定包含1名比当前调度中心等级更高一阶（最高不超过6阶）的干员（每回合限3次）",
  "covs": [],
  "fastOff": true
 },
 {
  "id": "band_high",
  "leader": "渡桥",
  "title": "专享情报",
  "hp": 30,
  "desc": "点击使用（消耗3）：进行一次特殊刷新：此次刷新出现的干员优先为已部署在场上的干员（每场模拟限1次）",
  "covs": [],
  "fastOff": true
 },
 {
  "id": "band_equipment",
  "leader": "Mechanist",
  "title": "精巧设计",
  "hp": 29,
  "desc": "被动效果：每回合首次装备合并进阶时，在调度中心出现3件装备（可能出现更高一阶的装备）免费获取其中1件\n点击使用（消耗0）：使调度中心出现1件新的装备并替换（每回合限2次）",
  "covs": [],
  "fastOff": true
 },
 {
  "id": "band_pudd",
  "leader": "布丁",
  "title": "电气化！",
  "hp": 23,
  "desc": "拖拽使用（消耗1）：选择调度中心的一件装备使其立刻销毁，并在下次战斗开始时使场上所有还有空栏位的干员暂时获得该装备直到战斗结束（无法对<装备时销毁>的装备使用）",
  "covs": [],
  "fastOff": true
 },
 {
  "id": "band_closeout",
  "leader": "拜松",
  "title": "打包速递",
  "hp": 23,
  "desc": "点击使用（消耗9）：获得当前调度中心中的所有干员，每回合休整期结束时指令消耗资金-1，使用后指令重置并可再次使用",
  "covs": [],
  "fastOff": true
 },
 {
  "id": "band_pith",
  "leader": "Pith",
  "title": "优等生",
  "hp": 24,
  "desc": "被动效果：第1回合获得1名可以造成神经、灼燃、凋亡损伤的特殊干员，其属于【调和】盟约\n【调和】：激活时使场上核心盟约的激活人数+1，【调和】干员享受已激活的核心盟约的效果",
  "covs": [],
  "fastOff": false
 },
 {
  "id": "band_limit",
  "leader": "坚雷",
  "title": "正直教官",
  "hp": 25,
  "desc": "拖拽使用（消耗0）：选择一名我方干员，使其在下场战斗中卫戍能力的叠层上限提升，数量等同于当前回合数",
  "covs": [],
  "fastOff": true
 },
 {
  "id": "band_bonus",
  "leader": "复奏",
  "title": "二重奏",
  "hp": 18,
  "desc": "被动效果：每回合首次晋升精锐干员时，获得1次额外的晋升奖励",
  "covs": [],
  "fastOff": true
 },
 {
  "id": "band_yan2",
  "leader": "望",
  "title": "黑白相易",
  "hp": 23,
  "desc": "拖拽使用（消耗1）：选择一名我方干员移除，获得1名不高于该干员等阶的【炎】干员\n<在场6名不同【炎】干员> 效果替换为战斗开始时收集【炎】干员部分属性召唤“炎佑”\n<在场9名不同【炎】干员> 效果改为召唤两只“炎佑”",
  "covs": [
   "炎"
  ],
  "fastOff": true
 },
 {
  "id": "band_yan",
  "leader": "杜遥夜",
  "title": "广交豪杰",
  "hp": 26,
  "desc": "点击使用（消耗1）：刷新调度中心，优先刷新出1名【炎】干员（每回合限2次）",
  "covs": [
   "炎"
  ],
  "fastOff": false
 },
 {
  "id": "band_sargon",
  "leader": "娜仁图亚",
  "title": "沙洲梦魇",
  "hp": 24,
  "desc": "被动效果：获得3名【萨尔贡】干员后使当前调度中心升级消耗资金-3，调度中心每个等级至多生效1次\n<在场6名不同【萨尔贡】干员> 效果替换为【萨尔贡】干员开启技能会使所有【萨尔贡】干员攻击力增加",
  "covs": [
   "萨尔贡"
  ],
  "fastOff": true
 },
 {
  "id": "band_pepe",
  "leader": "佩佩",
  "title": "博学多通",
  "hp": 23,
  "desc": "被动效果：升级调度中心至2、4和6级后，获得1次特殊刷新：此次刷新出现的干员优先为【萨尔贡】干员",
  "covs": [
   "萨尔贡"
  ],
  "fastOff": false
 },
 {
  "id": "band_victoria",
  "leader": "洛洛",
  "title": "自发制造",
  "hp": 25,
  "desc": "被动效果：每购买3名【维多利亚】干员，获得1件随机装备（等阶不高于当前调度中心）\n<在场6名不同【维多利亚】干员> 效果替换为【维多利亚】干员技能开启后，周围八格干员同时享受该干员携带的装备效果，持续一定时间",
  "covs": [
   "维多利亚"
  ],
  "fastOff": true
 },
 {
  "id": "band_harold",
  "leader": "哈洛德",
  "title": "人才盲盒",
  "hp": 23,
  "desc": "被动效果：从第4回合开始每2回合获得1名【维多利亚】干员（等阶不高于当前调度中心）",
  "covs": [
   "维多利亚"
  ],
  "fastOff": false
 },
 {
  "id": "band_egir",
  "leader": "歌蕾蒂娅",
  "title": "猎人战法",
  "hp": 23,
  "desc": "调度中心等级达到4级解锁\n点击使用（消耗1）：获得1名【阿戈尔】干员（等阶不高于当前调度中心）\n<在场6名不同【阿戈尔】干员> 效果替换为前3名【阿戈尔】干员首次被击倒时召唤整备区最右侧一名可部署至当前位置的【阿戈尔】干员",
  "covs": [
   "阿戈尔"
  ],
  "fastOff": true
 },
 {
  "id": "band_clementia",
  "leader": "克莱门莎",
  "title": "崇高牺牲",
  "hp": 26,
  "desc": "被动效果：【阿戈尔】干员被击倒时，使已激活的【阿戈尔】盟约叠加等同于该干员等阶的层数",
  "covs": [
   "阿戈尔"
  ],
  "fastOff": false
 },
 {
  "id": "band_kazimier",
  "leader": "焰尾",
  "title": "骑士团长",
  "hp": 25,
  "desc": "点击使用（消耗6）：获得1名【卡西米尔】干员（等阶不高于当前调度中心），每回合休整期结束时指令消耗资金-2，使用后指令重置并可再次使用\n<在场6名不同【卡西米尔】干员> 效果替换为【卡西米尔】干员阻挡时每2秒对周围敌人造成真实伤害并晕眩，未阻挡时攻击附带真实伤害",
  "covs": [
   "卡西米尔"
  ],
  "fastOff": true
 },
 {
  "id": "band_mlynar",
  "leader": "玛恩纳",
  "title": "业务指标",
  "hp": 28,
  "desc": "被动效果：每购买1名【卡西米尔】干员，下回合开始时资金+1，每回合至多3资金",
  "covs": [
   "卡西米尔"
  ],
  "fastOff": false
 },
 {
  "id": "band_kjerag2",
  "leader": "耶拉",
  "title": "不融信念",
  "hp": 23,
  "desc": "被动效果：在第4、7、10、13回合进入休整期时获得1名【谢拉格】干员<耶拉>\n<在场6名不同【谢拉格】干员> 效果替换为战斗开始时召唤可自主行动的“不眠雪山”，其攻击力和生命值随谢拉格层数提升而提升",
  "covs": [
   "谢拉格"
  ],
  "fastOff": true
 },
 {
  "id": "band_kjerag",
  "leader": "休露丝",
  "title": "雪域礼赠",
  "hp": 23,
  "desc": "被动效果：每回合首次购买的【谢拉格】干员消耗资金为1",
  "covs": [
   "谢拉格"
  ],
  "fastOff": false
 },
 {
  "id": "band_siracusa",
  "leader": "裁度",
  "title": "量体裁衣",
  "hp": 26,
  "desc": "被动效果：每回合首次主动刷新后获得1资金\n<在场6名不同【叙拉古】干员> 效果替换为【叙拉古】干员每次攻击时有一定概率为敌人随机附加一个异常状态，持续一定时间（受层数影响）；敌人存在2种或以上异常状态时，每秒对自身及周围的敌人造成真实伤害",
  "covs": [
   "叙拉古"
  ],
  "fastOff": true
 },
 {
  "id": "band_bond",
  "leader": "贾维",
  "title": "团伙行动",
  "hp": 24,
  "desc": "被动效果：每回合内主动刷新4次调度中心后，获得1名【叙拉古】干员（等阶不高于当前调度中心），每回合至多触发1次",
  "covs": [
   "叙拉古"
  ],
  "fastOff": false
 },
 {
  "id": "band_lethania",
  "leader": "车尔尼",
  "title": "流动乐章",
  "hp": 24,
  "desc": "点击使用（消耗1）：获得1名【莱塔尼亚】干员（等阶不高于当前调度中心），每次使用后指令消耗资金永久+1",
  "covs": [
   "莱塔尼亚"
  ],
  "fastOff": false
 },
 {
  "id": "band_ursus",
  "leader": "怒潮凛冬",
  "title": "无惧风雪",
  "hp": 26,
  "desc": "点击使用（消耗5）：获得1名【乌萨斯】干员（等阶不高于当前调度中心），每次购买【乌萨斯】干员时指令消耗资金-1，使用后指令重置并可再次使用",
  "covs": [
   "乌萨斯"
  ],
  "fastOff": false
 },
 {
  "id": "band_iberia",
  "leader": "引星棘刺",
  "title": "出航时刻",
  "hp": 23,
  "desc": "拖拽使用（消耗1）：选择一名调度中心内的干员，使其替换为不高于该干员等阶的【伊比利亚】干员（每回合限2次）",
  "covs": [
   "伊比利亚"
  ],
  "fastOff": false
 }
];
export const bandByLeader = (n: string) => BANDS.find((b) => b.leader === n || b.title === n || b.id === n);
