/* ===== 游戏数据 ===== */
export type CovenantKind = 'core' | 'extra' | 'special';

export interface CovenantLevel {
  n: number;
  text: string;
}

export interface Covenant {
  name: string;
  kind: CovenantKind;
  levels: CovenantLevel[];
  /** false = 数据来自摘要，未与原文逐字核对 */
  verified: boolean;
}

export interface Operator {
  name: string;
  /** 1–6；特殊干员（召唤、补位等）可为空 */
  tier?: number;
  covenants: string[];
  trait?: string;
  traitElite?: string;
  /** 自选编队干员（名单外的自持 6★）：没有阶级和特质，盟约按阵营 */
  pick?: boolean;
}

export interface Item {
  name: string;
  tier: number;
  price?: number;
  effect: string;
}

/* ===== 攻略 ===== */
export type Phase = 'early' | 'mid' | 'late' | 'boss';
export type Dir = 'up' | 'down' | 'left' | 'right';

export interface CovenantPick {
  name: string;
  target?: number;
  note?: string;
}

export interface OpPick {
  name: string;
  note?: string;
  /** 只在干员库里查不到阶时填写，例如「灵巧干员」这类泛指 */
  tier?: number;
  /** 泛指一类干员，而非具体某位 */
  generic?: boolean;
}

export interface CoreOp {
  name: string;
  effect?: string;
  why?: string;
}

export interface Round {
  range: string;
  phase: Phase;
  points: string[];
  buys?: string[];
  buysNote?: string;
}

export interface MapUnit {
  name: string;
  r: number;
  c: number;
  dir?: Dir;
  note?: string;
}

/**
 * 一张站位图。格子默认都是「.」（普通格），地形标注是可选的。
 * tiles 每行一个字符串，每个字符一个格子：
 * . 普通格  # 高台  x 不可部署  R 红门  B 蓝门  空格 无
 */
export interface StrategyMap {
  /** 站位标题，例如「第 14 回合 打 BOSS」 */
  name?: string;
  note?: string;
  /** 战场编号，对应 src/data/battlefields.ts，例如 '03' */
  battlefield?: string;
  /** 常规场地 / 联防场地 / 最终领袖场地 */
  kind?: string;
  /** 场地01–03 */
  fieldNo?: string;
  tiles: string[];
  units: MapUnit[];
}

export interface Strategy {
  id: string;
  title: string;
  subtitle?: string;
  author?: string;
  source?: { name?: string; url?: string };
  difficulty: string[];
  tags: string[];
  updated?: string;
  draft?: boolean;

  summary?: string;
  /** 策略：发起人名字（例如「铃兰」），效果见 src/data/bands.ts */
  band?: string;
  carry?: { alias?: string; name?: string; note?: string };

  covenants: { core: CovenantPick[]; extra: CovenantPick[] };
  coreOps: CoreOp[];
  keyOps: OpPick[];
  optionalOps: OpPick[];
  items: { combat: string[]; growth: string[] };
  ideas: string[];
  rounds: Round[];
  /** 可以有多张站位图（不同场地 / 不同回合） */
  maps: StrategyMap[];
  tips: string[];
}

export const DIFFICULTIES = ['入门协议', '标准模拟', '险境模拟', '绝境模拟', '终极模拟', '极速模拟'];
export const PHASE_LABEL: Record<Phase, string> = { early: '前期', mid: '中期', late: '后期', boss: '决战' };
export const TIER_ROMAN = ['', 'Ⅰ', 'Ⅱ', 'Ⅲ', 'Ⅳ', 'Ⅴ', 'Ⅵ'];
