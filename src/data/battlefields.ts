/*
 * 卫戍协议·规程 战场模板
 * 来源：PRTS「卫戍协议·规程/战场一览」。PRTS 只有地图图片，没有格子数据，
 * 所以模板只提供编号、机制说明和地图图片；行列数对照图片自己调。
 * 每个战场有 3 张场地图（PRTS 文件名为 场地1–3），图片已下载到 public/maps/<编号>_<场地>.png。
 */
export interface Battlefield {
  id: string;
  /** 特殊地形 / 地图装置 */
  feature: string;
  appears: string;
}

export const FIELD_KINDS = ['常规场地', '联防场地', '最终领袖场地'] as const;
export const FIELD_NOS = ['1', '2', '3'] as const;

const LATER = '险境、绝境、终极模拟及规程等级 5~20';

export const BATTLEFIELDS: Battlefield[] = [
  { id: '01', feature: '地图装置：阻隔工事', appears: '入门协议、极速模拟、标准模拟、规程等级 1~4 固定；也会出现在险境模拟、规程等级 5~8' },
  { id: '02', feature: '无特殊地形', appears: LATER },
  { id: '03', feature: '地图装置：阻隔工事、射击台（高台干员可部署于其上）', appears: LATER },
  { id: '04', feature: '活性源石：其上的我军和经过的敌军 5 分钟内每秒受 70 真实伤害，攻击力 +20%，攻速 +20；阻隔工事', appears: LATER },
  { id: '05', feature: '源石流发生装置：向前方 3 格吹气流，同向部署的干员攻击提升、逆向降低；同向移动的敌人移速 +50%', appears: LATER },
  { id: '06', feature: '沼泽：每 3 秒叠一层攻速 -5%、移速 -5%（最多 10 层），离开立即清空；阻隔工事', appears: LATER },
  { id: '09', feature: '隐匿模块：其上的单位和敌人获得隐匿；阻隔工事', appears: LATER },
  { id: '10', feature: '盐坨子炮：向前方发射炮弹造成物理溅射，并把周围 1 名重量 ≤3 的地面敌人传送到爆炸中心', appears: LATER },
  { id: '11', feature: '无特殊地形', appears: LATER },
  { id: '12', feature: '优化模块：其上的干员攻速 +25；经过的敌人移速提升至 250%', appears: LATER },
];

export const COMMON_RULES = '部署上限 8；初始 COST 0；远程单位可部署于近战位；阻隔工事会改变敌人路线，被阻挡时敌人会破坏它';

export const findBattlefield = (id?: string) => BATTLEFIELDS.find((b) => b.id === id);

/** 旧数据里场地写成 '01'，统一成 '1' */
export const normFieldNo = (no?: string) => (no ? String(Number(no) || no) : '1');

/** 本地地图图片 */
export const mapImage = (id: string, no?: string) => `/maps/${id}_${normFieldNo(no)}.png`;

/** PRTS 文件页 */
export const prtsImageUrl = (id: string, no?: string) =>
  `https://prts.wiki/w/${encodeURIComponent(`文件:卫戍协议规程_战场${id}_场地${normFieldNo(no)}_地图.png`)}`;
