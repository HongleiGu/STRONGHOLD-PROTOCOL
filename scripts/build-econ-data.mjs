// 从 ArknightsGameData 的 activity_table.json（卫戍协议 act3autochess）生成 src/data/econ.ts
// 用法：node scripts/build-econ-data.mjs <activity_table.json> <character_table.json>
import fs from 'node:fs';

const [actPath, charPath] = process.argv.slice(2);
if (!actPath || !charPath) { console.error('usage: build-econ-data.mjs <activity_table.json> <character_table.json>'); process.exit(1); }
const act = JSON.parse(fs.readFileSync(actPath, 'utf8')).activity.AUTOCHESS;
const chars = JSON.parse(fs.readFileSync(charPath, 'utf8'));
const actId = Object.keys(act).at(-1);
const versions = Object.keys(act[actId]);
const verId = versions.at(-1);
const V = act[actId][verId];

/** shopLevelDataDict[mode][L].initialUpgradePrice = 从 L 级升到 L+1 级的初始费用 → 转成“升到 L 级”的下标 */
const upCost = (mode) => {
  const t = V.shopLevelDataDict[mode];
  const out = [0, 0];
  for (let L = 1; L <= 5; L++) out.push(t[L].initialUpgradePrice);
  return out;
};
const slots = (mode) => [0, ...[1, 2, 3, 4, 5, 6].map((L) => V.shopLevelDataDict[mode][L].charChessCount)];
// 规程等级 1–20 共用一张表，检查一下
const singles = Object.keys(V.shopLevelDataDict).filter((k) => /^mode_single_\d+$/.test(k));
const distinct = new Set(singles.map((k) => JSON.stringify(upCost(k))));
if (distinct.size !== 1) console.warn('规程各等级升级费用不同：', [...distinct]);

const tierPrice = [0];
const sellPrice = [0];
for (let t = 1; t <= 6; t++) {
  const a = V.shopCharChessInfoData[t].find((x) => !x.isGolden);
  tierPrice.push(a.purchasePrice);
  sellPrice.push(a.chessSoldPrice);
}

// 特质写了“购买价格为 N”的干员
const opPrice = {};
for (const [id, c] of Object.entries(V.charChessDataDict)) {
  const m = (c.desc ?? '').replace(/<[^>]*>/g, '').match(/购买价格为(\d+)/);
  if (!m || c.isGolden) continue;
  const base = V.chessNormalIdLookupDict[id];
  const charId = V.charShopChessDatas[base]?.charId;
  const name = chars[charId]?.name;
  if (name) opPrice[name] = Number(m[1]);
}

// 装备：最便宜的 Ⅰ 阶装备价格
const equipPrices = Object.values(V.trapShopChessDatas)
  .filter((s) => s.itemType === 'EQUIP' && !s.hideInShop)
  .map((s) => ({ level: s.itemLevel, price: V.trapChessDataDict[s.itemId]?.purchasePrice }))
  .filter((x) => x.price != null);
const cheapestEquip = Math.min(...equipPrices.filter((x) => x.level === 1).map((x) => x.price));

const c = V.constData;
const out = `// 由 scripts/build-econ-data.mjs 从 ArknightsGameData zh_CN activity_table.json 生成（${actId} ${verId}），不要手改
export const ECON_SOURCE = 'ArknightsGameData · activity_table · ${actId} ${verId}';
/** 升到 L 级的初始费用（下标 = L），规程等级 1–20 / 标准联合模拟共用 */
export const UPGRADE_COST_STANDARD = ${JSON.stringify(upCost('mode_single_1'))};
/** 极速模拟 */
export const UPGRADE_COST_FAST = ${JSON.stringify(upCost('mode_single_funny'))};
/** 每次刷新的干员栏位数（下标 = 调度中心等级） */
export const SHOP_SLOTS = ${JSON.stringify(slots('mode_single_1'))};
/** 各阶干员（初始）购买价格，下标 = 阶 */
export const TIER_PRICE = ${JSON.stringify(tierPrice)};
export const SELL_PRICE = ${JSON.stringify(sellPrice)};
/** 特质写了“购买价格为 N”的干员 */
export const OP_PRICE: Record<string, number> = ${JSON.stringify(opPrice)};
/** 商店里最便宜的 Ⅰ 阶装备 */
export const EQUIP_PRICE_MIN = ${cheapestEquip};
export const REFRESH_PRICE = ${c.shopRefreshPrice};
export const MAX_BATTLE = ${c.maxBattleChessCnt};
export const MAX_DECK = ${c.maxDeckChessCnt};
export const MAX_DECK_EQUIP = ${c.maxDeckEquipmentChessCnt};
`;
fs.writeFileSync(new URL('../src/data/econ.ts', import.meta.url), out);
console.log(out);

/* ---------- 策略（bandDataListDict）→ src/data/bands.ts ---------- */
// 游戏数据里没有策略的发起人名字，按 PRTS「S.W.E.E.P.策略报告」页的【策略名】对应
const LEADER = {
  众志合一: '阿米娅', 坚不可摧: '歌利亚', 加急调派: '大帝', 食腐之蝶: '卡莱莎', 统御号令: '伊奥莱塔·罗素', 意志鼓舞: '百炼嘉维尔',
  内部货源: '天空盒', 纸片替身: '风丸', 溃心领域: '妮芙', 幻画为真: '夕', 条文修正: '但书', 全场聚焦: '大嘴莫布', 集结指示: '杰西卡',
  重点监护: '华法琳', 药枚实验: '桑葚', 全力熔铸: '奥达', 以己之长: '陈', 得闲饮茶: '老鲤', 协力共进: '芬', 外勤医疗: 'Touch',
  暴躁铁皮: '森蚺', 宝藏探机: '寻宝人', 至纯凝结: '缪尔赛思', 消解空间: 'Misery', 变形同构: '“变形者集群”', 私募基金: '小贾斯汀',
  御守之力: '铃兰', 强制休整: '苏苏洛', 不稳定要素: '昆图斯', 献身护卫: '信仰搅拌机', '好多委托！': '“追随者们”', 利滚利: '坎诺特',
  '“神秘顾客”': '鸭爵', 最佳品味: '琳琅诗怀雅', 替身娃娃: '巫恋', 东之极道: '三船光平', 人才锁定: '雅拉', 专享情报: '渡桥',
  精巧设计: 'Mechanist', '电气化！': '布丁', 打包速递: '拜松', 优等生: 'Pith', 正直教官: '坚雷', 二重奏: '复奏', 黑白相易: '望',
  广交豪杰: '杜遥夜', 沙洲梦魇: '娜仁图亚', 博学多通: '佩佩', 自发制造: '洛洛', 人才盲盒: '哈洛德', 猎人战法: '歌蕾蒂娅',
  崇高牺牲: '克莱门莎', 骑士团长: '焰尾', 业务指标: '玛恩纳', 不融信念: '耶拉', 雪域礼赠: '休露丝', 量体裁衣: '裁度', 团伙行动: '贾维',
  流动乐章: '车尔尼', 无惧风雪: '怒潮凛冬', 出航时刻: '引星棘刺',
};
const bondName = Object.fromEntries(Object.entries(V.bondInfoDict ?? {}).map(([id, b]) => [id, b.name]));
const bands = Object.values(V.bandDataListDict)
  .sort((a, b) => a.sortId - b.sortId)
  .map((b) => {
    const text = b.bandDesc.replace(/\\n/g, '\n').replace(/<@[^>]*>|<\/>/g, '');
    const title = text.match(/^【([^】]+)】/)?.[1] ?? b.bandId;
    if (!LEADER[title]) console.warn('策略没有发起人名字：', title);
    return {
      id: b.bandId, leader: LEADER[title] ?? '', title, hp: b.totalHp,
      desc: text.replace(/^【[^】]+】\n?/, ''),
      covs: (b.relateBondList ?? []).map((x) => bondName[x] ?? x),
      fastOff: (b.inactiveModeIdList ?? []).includes('mode_single_funny'),
    };
  });
fs.writeFileSync(new URL('../src/data/bands.ts', import.meta.url), `// 由 scripts/build-econ-data.mjs 生成（${actId} ${verId} bandDataListDict），不要手改；发起人名字来自 PRTS 策略报告
export interface Band { id: string; leader: string; title: string; hp: number; desc: string; covs: string[]; fastOff: boolean }
export const BANDS: Band[] = ${JSON.stringify(bands, null, 1)};
export const bandByLeader = (n: string) => BANDS.find((b) => b.leader === n || b.title === n || b.id === n);
`);
console.log('bands', bands.length);
