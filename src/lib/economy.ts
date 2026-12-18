/*
 * 资金与调度中心等级：按回合给出“买谁、什么时候升级”的购买计划。
 *
 * 规则（PRTS 卫戍协议/帮助v2）：
 *  - 调度中心等级上限 6；刷新出的干员等阶 ≤ 调度中心等级
 *  - 升级消耗每回合 -1（最低 0），升级后升至下一级的消耗重置为初始值
 *  - 休整期结束时清零本回合剩余资金（资金不能存到下回合）
 *  - 拥有 3 名同一初始干员时强制晋级为【精锐】；晋级时临时置入 3 名比调度中心等级高 1 阶（最多 6 阶）的干员，选 1 名免费获得
 * 数值：升级费用、各阶价格、特殊价格、装备价格取官方数据（src/data/econ.ts，由 scripts/build-econ-data.mjs 生成）；
 * 每回合资金官方数据里没有（服务器下发），按用户给的：第 1 回合 4、每回合 +1、上限 12（不含盟约 / 特质 / 策略给的额外资金）。
 * 额外资金和降价（远见、老鲤）依赖模拟出的层数，由 optimize.ts 迭代求解后通过 bonus 传进来。
 */
import { EQUIP_PRICE_MIN, OP_PRICE, SHOP_SLOTS, TIER_PRICE, UPGRADE_COST_STANDARD } from '@/data/econ';
import type { SimOp, SimResult } from '@/lib/sim';

export interface EconConfig {
  /** 默认值版本：旧版本保存的设置换成新默认值 */
  ver: number;
  enabled: boolean;
  /** 每回合基础资金，下标 0 = 第 1 回合 */
  income: number[];
  /** 升到 L 级的初始消耗，下标 = L（2–6） */
  upCost: number[];
  /** 各阶干员（初始）价格，下标 = 阶（1–6）；特质写了“购买价格为 N”的干员按官方数据单独算 */
  price: number[];
  startLevel: number;
  /** 每回合留给刷新的资金（理想情况想要的干员直接出现，默认 0） */
  reserve: number;
  /** 计入远见（每 10 层 +2 资金、80 / 150 层远见干员降价）、老鲤的额外资金，溯光星源按实际花费 */
  extras: boolean;
  /** 每件装备的价格（默认最便宜的 Ⅰ 阶装备）；携带装备人数 > 0 时每回合最多买 1 件（商店只有 1 个装备栏位） */
  equipPrice: number;
}

export const incomeRule = (n: number) => Array.from({ length: n }, (_, i) => Math.min(12, 4 + i));
export const DEFAULT_ECON: EconConfig = {
  ver: 3,
  enabled: true,
  income: incomeRule(14),
  upCost: [...UPGRADE_COST_STANDARD],
  price: [...TIER_PRICE],
  startLevel: 1,
  reserve: 0,
  extras: true,
  equipPrice: EQUIP_PRICE_MIN,
};
export const MAX_LEVEL = 6;

/** 要买的干员：阶、要几份（精锐 = 3 份初始）、单价、是否远见 */
export interface Unit { name: string; tier: number; copies: number; carry?: boolean; price: number; visi: boolean; covs?: string[] }

/** 购买计划里会算进去的策略（id 见 src/data/bands.ts）；铃兰【御守之力】在 sim.ts 里算 */
export const ECON_BANDS: Record<string, string> = {
  band_closeout: '指令费用从 9 开始、每回合 -1；比单买便宜时用它一次拿下当前调度中心的全部干员（理想：刷出来的都是还缺的）',
  band_victoria: '每购买 3 名维多利亚干员送 1 件装备（计入携带装备人数）',
  band_kjerag: '每回合第一次买的谢拉格干员只要 1 资金',
  band_kjerag2: '第 4、7、10、13 回合各送 1 名耶拉',
};
export const unitPrice = (name: string, tier: number, econ: EconConfig) => OP_PRICE[name] ?? econ.price[tier] ?? TIER_PRICE[tier] ?? 3;

/** 由模拟结果反推的额外资金和远见降价（下标 0 = 第 1 回合） */
export interface Bonus { money: number[]; visiCut: number[]; notes: string[][] }
export const noBonus = (rounds: number): Bonus => ({ money: Array(rounds).fill(0), visiCut: Array(rounds).fill(0), notes: Array.from({ length: rounds }, () => []) });

/** 购买策略：各级最早第几回合升级、先升级还是先买人、买人顺序 */
export interface Policy {
  /** minUp[L]：最早第几回合升到 L 级 */
  minUp: number[];
  /** true：只要有人等着更高等级，就先升级再买人 */
  eager: boolean;
  /** spread：先每人一份再补精锐；carryFirst：主 C 先买满 3 份；depth：逐个买满 */
  order: 'spread' | 'carryFirst' | 'depth';
}
export const DEFAULT_POLICY: Policy = { minUp: [0, 0, 1, 1, 1, 1, 1], eager: false, order: 'carryFirst' };

export interface EconAction { k: 'buy' | 'up' | 'free' | 'elite' | 'reserve' | 'equip' | 'band'; name?: string; tier?: number; cost: number; level?: number; cut?: number; note?: string }
export interface EconRow {
  round: number;
  income: number;
  /** 额外资金（远见 / 老鲤） */
  bonus: number;
  bonusNotes: string[];
  levelStart: number;
  levelEnd: number;
  /** 本回合开始时升到下一级的消耗 */
  upCostStart: number | null;
  spent: number;
  /** 被清零的剩余资金 */
  left: number;
  actions: EconAction[];
}
export interface Schedule {
  join: Record<string, number>;
  eliteAt: Record<string, number>;
  /** 每回合（战斗时）的调度中心等级 */
  level: number[];
  /** 每回合花掉的资金（溯光星源用） */
  spent: number[];
  /** 每回合结束时累计买到的装备件数 */
  equip: number[];
  rows: EconRow[];
  /** 到最后一回合也买不到 / 没买满的 */
  missing: { name: string; got: number; need: number; why: string }[];
  policy: Policy;
}

export function schedule(units: Unit[], econ: EconConfig, rounds: number, policy: Policy = DEFAULT_POLICY, bonus: Bonus = noBonus(rounds), equipWanted = 0, band = ''): Schedule {
  const byName = new Map(units.map((u) => [u.name, u]));
  // 任务队列：每一项是一份初始干员
  const tasks: { name: string; tier: number; done: boolean }[] = [];
  const push = (u: Unit, n: number) => { for (let i = 0; i < n; i++) tasks.push({ name: u.name, tier: u.tier, done: false }); };
  if (policy.order === 'depth') units.forEach((u) => push(u, u.copies));
  else {
    const first = policy.order === 'carryFirst' ? units.filter((u) => u.carry) : [];
    first.forEach((u) => push(u, u.copies));
    units.filter((u) => !first.includes(u)).forEach((u) => push(u, 1));
    units.filter((u) => !first.includes(u)).forEach((u) => push(u, u.copies - 1));
  }
  const got: Record<string, number> = {};
  const need = Object.fromEntries(units.map((u) => [u.name, u.copies]));
  const join: Record<string, number> = {};
  const eliteAt: Record<string, number> = {};
  const levelArr: number[] = [];
  const spentArr: number[] = [];
  const equipArr: number[] = [];
  const rows: EconRow[] = [];
  let L = Math.min(MAX_LEVEL, Math.max(1, econ.startLevel));
  let since = 1; // 上次升级（或开局）所在回合
  let equips = 0;
  let closeout = 9; // 拜松【打包速递】当前费用
  let vicBought = 0; // 洛洛【自发制造】累计购买的维多利亚干员
  const hasCov = (name: string, c: string) => !!byName.get(name)?.covs?.includes(c);

  const upCostAt = (r: number) => (L >= MAX_LEVEL ? null : Math.max(0, (econ.upCost[L + 1] ?? 99) - (r - since)));

  for (let r = 1; r <= rounds; r++) {
    const income = econ.income[r - 1] ?? econ.income.at(-1) ?? 0;
    const extra = bonus.money[r - 1] ?? 0;
    const cut = bonus.visiCut[r - 1] ?? 0;
    let money = income + extra;
    const row: EconRow = { round: r, income, bonus: extra, bonusNotes: bonus.notes[r - 1] ?? [], levelStart: L, levelEnd: L, upCostStart: upCostAt(r), spent: 0, left: 0, actions: [] };
    let kjeragCheap = band === 'band_kjerag';
    const priceOf = (t: { name: string }) => {
      const u = byName.get(t.name)!;
      if (kjeragCheap && hasCov(t.name, '谢拉格')) return Math.min(1, u.price);
      return Math.max(0, u.price - (u.visi ? cut : 0));
    };
    if (econ.reserve > 0) {
      const v = Math.min(money, econ.reserve);
      money -= v; row.spent += v;
      row.actions.push({ k: 'reserve', cost: v });
    }

    const gain = (t: (typeof tasks)[number], free: boolean) => {
      t.done = true;
      got[t.name] = (got[t.name] ?? 0) + 1;
      if (got[t.name] === 1) join[t.name] = r;
      if (free) row.actions.push({ k: 'free', name: t.name, tier: t.tier, cost: 0 });
      if (got[t.name] === 3 && need[t.name] >= 3) {
        eliteAt[t.name] = r;
        row.actions.push({ k: 'elite', name: t.name, cost: 0 });
        // 晋级奖励：免费拿 1 名比调度中心等级高 1 阶的干员（理想：正好是阵容里还缺的）
        const tier = Math.min(MAX_LEVEL, L + 1);
        const f = tasks.find((x) => !x.done && x.tier === tier);
        if (f) gain(f, true);
      }
    };
    const buy = (t: (typeof tasks)[number]) => {
      const c = priceOf(t);
      money -= c; row.spent += c;
      const u = byName.get(t.name)!;
      const cheap = kjeragCheap && hasCov(t.name, '谢拉格');
      if (cheap) kjeragCheap = false;
      row.actions.push({ k: 'buy', name: t.name, tier: t.tier, cost: c, cut: !cheap && u.visi && cut ? Math.min(cut, u.price) : undefined, note: cheap ? '雪域礼赠' : undefined });
      gain(t, false);
      if (band === 'band_victoria' && hasCov(t.name, '维多利亚') && ++vicBought % 3 === 0) {
        equips++;
        row.actions.push({ k: 'band', cost: 0, note: '自发制造：送 1 件装备' });
      }
    };
    // 耶拉【不融信念】：第 4、7、10、13 回合进入休整期时送 1 名耶拉
    if (band === 'band_kjerag2' && [4, 7, 10, 13].includes(r)) {
      const t = tasks.find((x) => !x.done && x.name === '耶拉');
      if (t) { row.actions.push({ k: 'band', cost: 0, note: '不融信念：送耶拉' }); gain(t, false); }
    }
    // 拜松【打包速递】：一次拿下当前调度中心的全部干员（理想：刷出来的正好都是还缺的），比单买便宜才用
    const tryCloseout = () => {
      if (band !== 'band_closeout' || closeout > money) return false;
      const take = tasks.filter((t) => !t.done && t.tier <= L).slice(0, SHOP_SLOTS[L] ?? 3);
      const worth = take.reduce((s, t) => s + priceOf(t), 0);
      if (!take.length || worth <= closeout) return false;
      money -= closeout; row.spent += closeout;
      const names = [...new Set(take.map((t) => t.name))].map((n) => { const k = take.filter((t) => t.name === n).length; return k > 1 ? `${n}×${k}` : n; });
      row.actions.push({ k: 'band', cost: closeout, note: `打包速递：拿下 ${names.join('、')}` });
      closeout = 9;
      for (const t of take) if (!t.done) gain(t, false);
      return true;
    };
    const upgrade = () => {
      const c = upCostAt(r)!;
      money -= c; row.spent += c;
      L++; since = r;
      row.actions.push({ k: 'up', cost: c, level: L });
    };
    const canUp = () => L < MAX_LEVEL && r >= (policy.minUp[L + 1] ?? 1) && money >= upCostAt(r)!;
    const buyable = () => tasks.find((t) => !t.done && t.tier <= L && priceOf(t) <= money);

    for (let guard = 0; guard < 200; guard++) {
      const next = tasks.find((t) => !t.done);
      if (!next) break;
      const blocked = tasks.some((t) => !t.done && t.tier > L);
      if (next.tier > L || (policy.eager && blocked)) {
        if (blocked && canUp()) { upgrade(); continue; }
      }
      if (tryCloseout()) continue;
      if (next.tier <= L && priceOf(next) <= money) { buy(next); continue; }
      const other = buyable();
      if (other) { buy(other); continue; }
      if (blocked && canUp()) { upgrade(); continue; }
      break;
    }
    // 装备：每回合商店只有 1 个装备栏位（不刷新），用剩下的钱买
    if (equips < equipWanted && money >= econ.equipPrice) {
      money -= econ.equipPrice; row.spent += econ.equipPrice; equips++;
      row.actions.push({ k: 'equip', cost: econ.equipPrice });
    }
    // 剩下的钱会被清零：够升级就升级（等级更高也不吃亏，调度中心等级类特质还会更多）
    while (L < MAX_LEVEL && money >= upCostAt(r)! && r >= (policy.minUp[L + 1] ?? 1)) upgrade();
    row.levelEnd = L;
    row.left = money;
    if (band === 'band_closeout') closeout = Math.max(0, closeout - 1);
    levelArr.push(L);
    spentArr.push(row.spent);
    equipArr.push(equips);
    rows.push(row);
  }

  const missing = units
    .filter((u) => (got[u.name] ?? 0) < u.copies)
    .map((u) => ({
      name: u.name, got: got[u.name] ?? 0, need: u.copies,
      why: u.tier > L ? `需要调度中心 ${u.tier} 级，最终只到 ${L} 级` : '资金不够',
    }));
  return { join, eliteAt, level: levelArr, spent: spentArr, equip: equipArr, rows, missing, policy };
}

/**
 * 由模拟结果算额外资金：
 *  - 远见（已激活）：每叠加 10 层 +2 资金（按回合结束时的固定层数，下回合到账）；首次达到 80 / 150 层后远见干员购买价 -1 / 再 -1
 *  - “使下个休整期额外获得 N 资金”的特质（老鲤，整备区也生效）
 */
export function bonusOf(team: SimOp[], bench: SimOp[], sim: SimResult, rounds: number): Bonus {
  const b = noBonus(rounds);
  const traitAt = (o: SimOp, r: number) => (o.eliteAt !== undefined && r >= o.eliteAt ? o.traitElite : o.trait) ?? '';
  for (let r = 2; r <= rounds; r++) {
    const prev = sim.rows[r - 2];
    const before = sim.rows[r - 3]?.fixed['远见'] ?? 0;
    const now = prev?.fixed['远见'] ?? 0;
    if ((prev?.active['远见'] ?? 0) > 0) {
      const k = Math.floor(now / 10) - Math.floor(before / 10);
      if (k > 0) { b.money[r - 1] += 2 * k; b.notes[r - 1].push(`远见 +${2 * k}`); }
    }
    const top = Math.max(...sim.rows.slice(0, r - 1).map((x) => x.fixed['远见'] ?? 0), 0);
    b.visiCut[r - 1] = top >= 150 ? 2 : top >= 80 ? 1 : 0;
    for (const o of [...team.filter((t) => t.join <= r - 1), ...bench]) {
      const m = traitAt(o, r - 1).match(/下个休整期额外获得(\d+)资金/);
      if (m) { b.money[r - 1] += Number(m[1]); b.notes[r - 1].push(`${o.name} +${m[1]}`); }
    }
  }
  return b;
}
export const sameBonus = (a: Bonus, b: Bonus) => a.money.every((v, i) => v === b.money[i]) && a.visiCut.every((v, i) => v === b.visiCut[i]);

/** 对给定阵容搜索更好的升级时机 / 买人顺序（坐标下降），score 越大越好 */
export function refinePolicy(units: Unit[], rounds: number, run: (p: Policy) => { value: number; sch: Schedule }): Schedule {
  const maxTier = Math.max(1, ...units.map((u) => u.tier));
  let { value: bestV, sch: best } = run(DEFAULT_POLICY);
  const tryP = (p: Policy) => {
    const { value, sch } = run(p);
    if (value > bestV + Math.abs(bestV) * 1e-9) { best = sch; bestV = value; return true; }
    return false;
  };
  for (const order of ['carryFirst', 'spread', 'depth'] as const) for (const eager of [false, true]) tryP({ ...best.policy, order, eager });
  for (let pass = 0; pass < 2; pass++) {
    let improved = false;
    for (let lv = 2; lv <= Math.min(MAX_LEVEL, maxTier); lv++) {
      for (let r = 1; r <= rounds; r++) {
        const minUp = [...best.policy.minUp];
        minUp[lv] = r;
        // 保持单调：低等级不会比高等级晚
        for (let k = 2; k < lv; k++) minUp[k] = Math.min(minUp[k], r);
        for (let k = lv + 1; k <= MAX_LEVEL; k++) minUp[k] = Math.max(minUp[k], r);
        if (tryP({ ...best.policy, minUp })) improved = true;
      }
    }
    if (!improved) break;
  }
  return best;
}
