// 由 scripts/build-econ-data.mjs 从 ArknightsGameData zh_CN activity_table.json 生成（act3autochess V3_1_1），不要手改
export const ECON_SOURCE = 'ArknightsGameData · activity_table · act3autochess V3_1_1';
/** 升到 L 级的初始费用（下标 = L），规程等级 1–20 / 标准联合模拟共用 */
export const UPGRADE_COST_STANDARD = [0,0,5,8,11,12,13];
/** 极速模拟 */
export const UPGRADE_COST_FAST = [0,0,1,1,5,8,10];
/** 每次刷新的干员栏位数（下标 = 调度中心等级） */
export const SHOP_SLOTS = [0,3,4,4,5,5,5];
/** 各阶干员（初始）购买价格，下标 = 阶 */
export const TIER_PRICE = [0,2,3,3,3,4,4];
export const SELL_PRICE = [0,1,1,1,1,1,1];
/** 特质写了“购买价格为 N”的干员 */
export const OP_PRICE: Record<string, number> = {"至简":1,"真理":1};
/** 商店里最便宜的 Ⅰ 阶装备 */
export const EQUIP_PRICE_MIN = 1;
export const REFRESH_PRICE = 1;
export const MAX_BATTLE = 8;
export const MAX_DECK = 10;
export const MAX_DECK_EQUIP = 5;
