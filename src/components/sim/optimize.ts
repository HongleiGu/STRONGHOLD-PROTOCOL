/*
 * 理想阵容搜索：选人（贪心 + 换人）→ 站位与朝向（爬山）
 * 目标：主 C 的循环平均 DPS（用伤害计算器的引擎，按最终回合战斗中的层数），或某个盟约 / 全部盟约的最终层数。
 */
import { COV_CALC, type CalcData, type CalcOp, type CalcState } from '@/lib/calcEffects';
import {
  LEVEL5_COVS, THRESHOLDS, activation, parsedOf, positional, simulate, traitOf,
  type Placed, type RoundRow, type SimOp, type SimResult, type SimSettings,
} from '@/lib/sim';
import type { Dir } from '@/lib/types';
import {
  DEFAULT_ECON, DEFAULT_POLICY, bonusOf, noBonus, refinePolicy, sameBonus, schedule, unitPrice,
  type Bonus, type EconConfig, type Policy, type Schedule, type Unit,
} from '@/lib/economy';
import { compute, memberCovs } from '../calc/compute';

export type Goal = 'dps' | 'cov' | 'total';
export interface SimConfig {
  rounds: number;
  goal: Goal;
  carry: string;
  goalCov: string;
  /** 重点盟约：选人时优先凑齐它们的激活人数 */
  focus: string[];
  pins: string[];
  excludes: string[];
  maxPicks: number;
  level5: boolean;
  elite: boolean;
  centerLevel: number;
  equipped: number;
  /** 带上限效果的达成率（1 = 理想） */
  rate: number;
  bench: string[];
  rows: number; cols: number;
  /** 各阶最早第几回合能拿到（理想 = 全部第 1 回合） */
  tierJoin: number[];
  enemy: { def: number; res: number; count: number };
  /** 资金与调度中心等级（开启后 tierJoin / centerLevel 不再使用） */
  econ: EconConfig;
  /** 策略（src/data/bands.ts 的 id）；'' = 不算 */
  band: string;
  /** 固定的升本节奏 / 买人顺序（参考方案按攻略给）；没有就自动搜索 */
  policy?: Policy | null;
  /** 自选干员放在几阶的栏位（官方：Ⅴ / Ⅵ 阶各 6 个自选栏位），默认 6 */
  pickTier?: Record<string, number>;
  /** 转职（变形同构体 / 冰块等）后额外属于的盟约 */
  convert?: Record<string, string[]>;
  /** 载入的参考方案 id（src/data/guidePlans.ts） */
  guide?: string;
}

export const DEFAULT_CONFIG: SimConfig = {
  rounds: 14, goal: 'dps', carry: '', goalCov: '', focus: [], pins: [], excludes: [], maxPicks: 4, level5: true, elite: true,
  centerLevel: 6, equipped: 8, rate: 1, bench: [], rows: 4, cols: 8, tierJoin: [1, 1, 1, 1, 1, 1], enemy: { def: 300, res: 20, count: 1 }, econ: DEFAULT_ECON, band: '', policy: null,
};

export interface Plan {
  team: SimOp[];
  place: Placed[];
  sim: SimResult;
  value: number;
  /** 主 C 用到的盟约设置（带入计算器） */
  carryState?: CalcState;
  schedule?: Schedule;
  log: string[];
}

/** 阵容 → 要买的份数（精锐 = 3 份初始；自选按 Ⅵ 阶） */
export function unitsOf(data: CalcData, team: SimOp[], cfg: SimConfig): Unit[] {
  return team.map((o) => {
    const op = data.ops[o.name];
    const tier = op?.pick ? cfg.pickTier?.[o.name] ?? 6 : op?.tier ?? 6;
    return {
      name: o.name, tier, copies: cfg.elite ? 3 : 1, carry: cfg.goal === 'dps' && o.name === cfg.carry,
      price: unitPrice(o.name, tier, cfg.econ), visi: o.covs.includes('远见'), covs: o.covs,
    };
  });
}

/**
 * 考虑资金时的一次完整模拟：排购买计划 → 模拟层数 → 由层数算额外资金（远见 / 老鲤）→ 重新排计划，直到额外资金不再变化（最多 4 次）
 */
export function runEcon(data: CalcData, cfg: SimConfig, team0: SimOp[], place: Placed[], settings: SimSettings, policy: Policy) {
  const units = unitsOf(data, team0, cfg);
  const loop = cfg.econ.extras && [...team0, ...settings.bench].some((o) => o.covs.includes('远见') || /下个休整期额外获得/.test((o.trait ?? '') + (traitOf(o.name, true) ?? '')));
  let bonus: Bonus = noBonus(cfg.rounds);
  let sch!: Schedule, team!: SimOp[], sim!: SimResult;
  for (let it = 0; it < 4; it++) {
    sch = schedule(units, cfg.econ, cfg.rounds, policy, bonus, cfg.equipped, cfg.band);
    team = applySchedule(team0, sch, cfg);
    sim = simulate(team, place, {
      ...settings, centerByRound: sch.level, equippedByRound: sch.equip,
      spentByRound: cfg.econ.extras ? sch.spent : undefined,
    });
    if (!loop) break;
    const nb = bonusOf(team, settings.bench, sim, cfg.rounds);
    if (sameBonus(nb, bonus)) break;
    bonus = nb;
  }
  return { sch, team, sim };
}

/** 按购买计划改写每名干员的获得回合和精锐回合 */
export function applySchedule(team: SimOp[], sch: Schedule, cfg: SimConfig): SimOp[] {
  return team.map((o) => {
    const join = sch.join[o.name] ?? Infinity;
    if (!cfg.elite) return { ...o, join };
    return { ...o, join, trait: traitOf(o.name, false), traitElite: traitOf(o.name, true), eliteAt: sch.eliteAt[o.name] ?? Infinity };
  });
}

/** 某回合主 C 是否已精锐 */
const carryElite = (team: SimOp[], cfg: SimConfig, round: number) => {
  if (!cfg.elite) return false;
  if (!cfg.econ.enabled) return true;
  const c = team.find((t) => t.name === cfg.carry);
  return !!c && (c.eliteAt ?? Infinity) <= round;
};

const DIRS: Dir[] = ['right', 'up', 'down', 'left'];
const MAX_FIELD = 8;

export function makeOp(data: CalcData, name: string, cfg: SimConfig): SimOp | null {
  const op = data.ops[name];
  if (!op) return null;
  let covs = [...new Set([...memberCovs(op), ...(cfg.convert?.[name] ?? [])])];
  if (!cfg.level5) covs = covs.filter((c) => !LEVEL5_COVS.includes(c));
  const tier = op.pick ? cfg.pickTier?.[name] : op.tier;
  return {
    name, covs, tier,
    trait: op.pick ? undefined : traitOf(name, cfg.elite),
    join: cfg.tierJoin[(tier ?? 6) - 1] ?? 1,
  };
}

/** 主 C 的计算器状态：盟约档位按场上人数，层数按最终回合战斗中（叠满） */
export function carryState(op: CalcOp, team: SimOp[], place: Placed[], row: RoundRow | undefined, cfg: SimConfig, elite = cfg.elite): CalcState {
  const f = elite ? op.forms.elite : op.forms.normal;
  const { counts, level } = activation(team, []);
  const final = row?.battle ?? {};
  const covs: CalcState['covs'] = {};
  const cp = place.find((p) => p.name === op.name);
  for (const c of new Set([...Object.keys(level), ...Object.keys(final)])) {
    const def = COV_CALC[c];
    const lv = def ? Math.max(0, ...def.levels.filter((n) => (counts[c] ?? 0) >= n)) : (final[c] ?? 0) > 0 ? 1 : 0;
    if (!lv) continue;
    let param = def?.param?.def ?? 0;
    if (c === '灵巧' && cp) {
      const range8 = (final[c] ?? 0) >= 40;
      param = place.some((p) => p.name !== op.name && team.find((t) => t.name === p.name)?.covs.includes('灵巧') &&
        (range8 ? Math.max(Math.abs(p.r - cp.r), Math.abs(p.c - cp.c)) === 1 : Math.abs(p.r - cp.r) + Math.abs(p.c - cp.c) === 1)) ? 1 : 0;
    }
    if (c === '卡西米尔') param = team.length;
    // 转职后多出来的盟约：计算器按成员算
    const conv = team.find((t) => t.name === op.name)?.covs.includes(c) && !memberCovs(op).includes(c);
    covs[c] = { level: lv, layers: Math.round(final[c] ?? 0), param, ...(conv ? { member: true } : {}) };
  }
  return {
    op: op.name, form: elite ? 'elite' : 'normal', skill: f.skills.at(-1)?.no ?? 0, module: f.modules[0]?.id ?? '',
    enemy: { ...cfg.enemy }, covs, equips: [], simBonus: 0, customs: [], toggles: {}, dtypeOverride: { normal: '', skill: '' },
    fightTime: 60, hitsTakenPerSec: 1,
  };
}

interface Score { value: number; progress: number; layers: number }
const better = (a: Score, b: Score | null) => {
  if (!b) return true;
  const tol = Math.max(1e-9, Math.abs(b.value) * 1e-9);
  if (a.value > b.value + tol) return true;
  if (a.value < b.value - tol) return false;
  if (a.progress > b.progress + 1e-9) return true;
  if (a.progress < b.progress - 1e-9) return false;
  return a.layers > b.layers + 1e-9;
};

export async function optimize(data: CalcData, cfg: SimConfig, onProgress?: (p: number, msg: string) => void): Promise<Plan> {
  const log: string[] = [];
  const settings: SimSettings = {
    rounds: cfg.rounds, centerLevel: cfg.centerLevel, equipped: cfg.equipped, rate: cfg.rate, rows: cfg.rows, cols: cfg.cols, band: cfg.band,
    bench: cfg.bench.map((n) => makeOp(data, n, cfg)).filter((x): x is SimOp => !!x),
  };
  const carry = cfg.goal === 'dps' ? data.ops[cfg.carry] : undefined;
  const benchNames = new Set(cfg.bench);
  const pool = Object.keys(data.ops)
    .filter((n) => !cfg.excludes.includes(n) && !benchNames.has(n))
    .map((n) => makeOp(data, n, cfg)).filter((x): x is SimOp => !!x);
  const isPick = (n: string) => !!data.ops[n]?.pick;
  const focus = cfg.focus.length ? cfg.focus : carry ? memberCovs(carry) : cfg.goal === 'cov' && cfg.goalCov ? [cfg.goalCov] : [];

  /* 哪些盟约会影响目标：主 C 模式下逐个盟约试探（给满档 + 50 层看 DPS 变不变） */
  const relevant = new Set<string>();
  if (carry) {
    const base: CalcState = carryState(carry, [], [], undefined, cfg);
    const v0 = compute(carry, base).r.cycle?.avgDps ?? 0;
    for (const c of Object.keys(THRESHOLDS)) {
      if (!cfg.level5 && LEVEL5_COVS.includes(c)) continue;
      const def = COV_CALC[c];
      const st = { ...base, covs: { [c]: { level: def ? Math.max(...def.levels) : 1, layers: 50, param: def?.param?.def ?? 0 } } };
      if (Math.abs((compute(carry, st).r.cycle?.avgDps ?? 0) - v0) > 1e-6) relevant.add(c);
    }
    log.push(`会影响 ${carry.name} 伤害的盟约：${[...relevant].join('、') || '无'}`);
  } else if (cfg.goal === 'cov') relevant.add(cfg.goalCov);
  else Object.keys(THRESHOLDS).forEach((c) => relevant.add(c));
  focus.forEach((c) => relevant.add(c));

  /** 候选是否可能影响目标：属于相关盟约，或能给相关盟约 / 泛指的盟约加层数，或有站位类效果 */
  const useful = (o: SimOp) => {
    if (o.covs.some((c) => relevant.has(c))) return true;
    const p = parsedOf(o.trait);
    if (p.specials.length) return true;
    return p.rules.some((r) => r.target.k === 'covs' ? r.target.covs.some((c) => relevant.has(c)) : r.target.k !== 'self' && r.target.k !== 'selfAny');
  };
  const candPool = pool.filter(useful);
  log.push(`候选 ${candPool.length} 名（其余干员对目标没有影响）`);

  /* DPS 缓存：只按会影响主 C 的盟约状态 */
  const dpsCache = new Map<string, number>();
  let computes = 0;
  const dpsOf = (st: CalcState) => {
    const k = st.form + JSON.stringify(Object.entries(st.covs).filter(([c]) => relevant.has(c)).sort());
    let v = dpsCache.get(k);
    if (v === undefined) { v = compute(carry!, st).r.cycle?.avgDps ?? 0; computes++; dpsCache.set(k, v); }
    return v;
  };

  let evals = 0;
  const tick = async () => { if (++evals % 40 === 0) await new Promise((r) => setTimeout(r)); };

  const econ = cfg.econ.enabled;
  const basePolicy = cfg.policy ?? DEFAULT_POLICY;
  const evaluate = (team0: SimOp[], place: Placed[], policy: Policy = basePolicy): { s: Score; sim: SimResult; sch?: Schedule } => {
    let team = team0, sch: Schedule | undefined, sim: SimResult;
    if (econ) ({ team, sch, sim } = runEcon(data, cfg, team0, place, settings, policy));
    else sim = simulate(team, place, settings);
    const fin = sim.final.battle;
    let value: number;
    if (carry) value = dpsOf(carryState(carry, team.filter((t) => t.join <= cfg.rounds), place, sim.final, cfg, carryElite(team, cfg, cfg.rounds)));
    else if (cfg.goal === 'cov') value = fin[cfg.goalCov] ?? 0;
    else value = Object.entries(fin).filter(([c]) => (sim.final.active[c] ?? 0) > 0).reduce((s, [, v]) => s + v, 0);
    const { counts } = activation(team.filter((t) => t.join <= cfg.rounds), settings.bench);
    let progress = 0;
    for (const c of focus) {
      const ts = THRESHOLDS[c] ?? [];
      const next = ts.find((t) => (counts[c] ?? 0) < t) ?? ts.at(-1) ?? 1;
      progress += Math.min(counts[c] ?? 0, next) / next + ts.filter((t) => (counts[c] ?? 0) >= t).length;
    }
    const layers = Object.values(fin).reduce((s, v) => s + v, 0);
    return { s: { value, progress, layers }, sim, sch };
  };

  /* ---------- 摆放候选 ---------- */
  const key = (r: number, c: number) => `${r},${c}`;
  const center = { r: Math.floor((cfg.rows - 1) / 2), c: Math.floor((cfg.cols - 1) / 2) };
  const cellsByDist = (() => {
    const all: [number, number][] = [];
    for (let r = 0; r < cfg.rows; r++) for (let c = 0; c < cfg.cols; c++) all.push([r, c]);
    return all.sort((a, b) => (Math.abs(a[0] - center.r) + Math.abs(a[1] - center.c)) - (Math.abs(b[0] - center.r) + Math.abs(b[1] - center.c)));
  })();
  const spotsFor = (cand: SimOp, place: Placed[], teamPositional: boolean): Placed[] => {
    const used = new Set(place.map((p) => key(p.r, p.c)));
    const free = cellsByDist.filter(([r, c]) => !used.has(key(r, c)));
    if (!free.length) return [];
    const candPos = positional(parsedOf(cand.trait));
    const touchesLingqiao = cand.covs.includes('灵巧') || place.some((p) => p.name === carry?.name);
    if (!candPos && !teamPositional && !touchesLingqiao) return [{ name: cand.name, r: free[0][0], c: free[0][1], dir: 'right' }];
    const near = free.filter(([r, c]) => !place.length || place.some((p) => Math.max(Math.abs(p.r - r), Math.abs(p.c - c)) <= 1));
    const cells = (near.length ? near : free).slice(0, candPos ? 12 : 8);
    const out: Placed[] = [];
    for (const [r, c] of cells) for (const d of candPos ? DIRS : (['right'] as Dir[])) out.push({ name: cand.name, r, c, dir: d });
    return out;
  };

  /* ---------- 1. 选人：贪心 ---------- */
  let team: SimOp[] = [];
  let place: Placed[] = [];
  // 必选干员按给定顺序（= 购买优先级）；主 C 不在必选里时排最前
  const must = [...new Set([...(carry && !cfg.pins.includes(carry.name) ? [carry.name] : []), ...cfg.pins])];
  for (const n of must) {
    const o = makeOp(data, n, cfg); if (!o) continue;
    const spot = spotsFor(o, place, true)[0];
    if (!spot) break;
    team.push(o); place.push(spot);
  }
  const fixed = new Set(must);
  const teamPositional = () => team.some((t) => positional(parsedOf(t.trait)));

  /** 把候选插到 at 位（队伍顺序 = 考虑资金时的购买优先级），试几个格子 */
  const bestInsert = async (base: SimOp[], basePlace: Placed[], cand: SimOp, at = base.length) => {
    let best: { s: Score; place: Placed[] } | null = null;
    const t = [...base.slice(0, at), cand, ...base.slice(at)];
    for (const spot of spotsFor(cand, basePlace, teamPositional())) {
      const pl = [...basePlace, spot];
      const { s } = evaluate(t, pl);
      await tick();
      if (!best || better(s, best.s)) best = { s, place: pl };
    }
    return best;
  };

  const picksIn = (t: SimOp[]) => t.filter((o) => isPick(o.name)).length;
  while (team.length < MAX_FIELD) {
    let best: { cand: SimOp; s: Score; place: Placed[] } | null = null;
    const cands = candPool.filter((o) => !team.some((t) => t.name === o.name) && (!isPick(o.name) || picksIn(team) < cfg.maxPicks));
    for (let i = 0; i < cands.length; i++) {
      const r = await bestInsert(team, place, cands[i]);
      if (r && (!best || better(r.s, best.s))) best = { cand: cands[i], ...r };
      if (i % 20 === 0) onProgress?.((team.length + i / cands.length) / MAX_FIELD * 0.5, `选第 ${team.length + 1} 名干员…`);
    }
    if (!best) break;
    // 加人已经不提升目标、也不推进重点盟约：剩下的位置留空（自由位）
    const now = evaluate(team, place).s;
    if (team.length >= must.length && !better(best.s, now) || (best.s.value <= now.value + 1e-9 && best.s.progress <= now.progress + 1e-9 && team.length > must.length && best.s.layers <= now.layers + 1e-9)) {
      log.push(`第 ${team.length + 1} 名起再加人对目标没有提升，留作自由位`);
      break;
    }
    team = [...team, best.cand];
    place = best.place;
    log.push(`第 ${team.length} 名：${best.cand.name}（目标值 ${best.s.value.toFixed(1)}）`);
  }

  /* ---------- 2. 换人：逐个位置尝试替换 ---------- */
  let cur = evaluate(team, place).s;
  for (let pass = 0; pass < 2; pass++) {
    let improved = false;
    for (let i = 0; i < team.length; i++) {
      if (fixed.has(team[i].name)) continue;
      onProgress?.(0.5 + (pass * team.length + i) / (2 * team.length) * 0.3, `第 ${pass + 1} 轮换人：${team[i].name}…`);
      const rest = team.filter((_, j) => j !== i);
      const restPlace = place.filter((p) => p.name !== team[i].name);
      for (const cand of candPool) {
        if (team.some((t) => t.name === cand.name)) continue;
        if (isPick(cand.name) && picksIn(rest) >= cfg.maxPicks) continue;
        const r = await bestInsert(rest, restPlace, cand, i);
        if (r && better(r.s, cur)) {
          log.push(`换人：${team[i].name} → ${cand.name}（${cur.value.toFixed(1)} → ${r.s.value.toFixed(1)}）`);
          team = [...rest.slice(0, i), cand, ...rest.slice(i)];
          place = r.place; cur = r.s; improved = true;
          break;
        }
      }
    }
    if (!improved) break;
  }

  /* ---------- 3. 站位与朝向：爬山 ---------- */
  onProgress?.(0.85, '调整站位和朝向…');
  let seed = 12345;
  const rnd = (n: number) => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed % n; };
  for (let it = 0; it < 600; it++) {
    const pl = place.map((p) => ({ ...p }));
    const u = pl[rnd(pl.length)];
    const move = rnd(3);
    if (move === 0) u.dir = DIRS[rnd(4)];
    else if (move === 1) {
      const used = new Set(pl.map((p) => key(p.r, p.c)));
      const free = cellsByDist.filter(([r, c]) => !used.has(key(r, c)));
      const [r, c] = free[rnd(free.length)]; u.r = r; u.c = c;
    } else {
      const v = pl[rnd(pl.length)];
      [u.r, v.r] = [v.r, u.r]; [u.c, v.c] = [v.c, u.c];
    }
    const { s } = evaluate(team, pl);
    await tick();
    if (!better(cur, s)) { place = pl; cur = s; }
  }
  // 朝向不影响结果的干员统一朝右（面向敌人来的方向）
  for (const p of place) {
    if (p.dir === 'right') continue;
    const pl = place.map((x) => (x === p ? { ...x, dir: 'right' as Dir } : x));
    const { s } = evaluate(team, pl);
    if (!better(cur, s)) { place = pl; cur = s; }
  }
  // 整体平移到左上角
  const minR = Math.min(...place.map((p) => p.r)), minC = Math.min(...place.map((p) => p.c));
  place = place.map((p) => ({ ...p, r: p.r - minR, c: p.c - minC }));

  let policy = basePolicy;
  if (econ) {
    onProgress?.(0.95, '调整升级时机和买人顺序…');
    const before = evaluate(team, place).s.value;
    const best = refinePolicy(unitsOf(data, team, cfg), cfg.rounds, (p) => { const e = evaluate(team, place, p); return { value: e.s.value, sch: e.sch! }; });
    const after = evaluate(team, place, best.policy).s.value;
    const ups = (sch: Schedule) => [2, 3, 4, 5, 6].map((L) => { const i = sch.level.findIndex((x) => x >= L); return i < 0 ? '—' : String(i + 1); }).join('/');
    if (cfg.policy) {
      // 参考方案：保留攻略的节奏，只把搜索到的节奏写进日志作对比
      const guideSch = evaluate(team, place).sch!;
      log.push(`按攻略的升本节奏（2–6 级到达回合 ${ups(guideSch)}）：目标值 ${before.toFixed(1)}`);
      log.push(`自动搜索的节奏（${ups(best)}）：目标值 ${after.toFixed(1)}（${after >= before ? '+' : ''}${before ? ((after / before - 1) * 100).toFixed(1) : '—'}%）`);
    } else {
      policy = best.policy;
      log.push(`购买计划：${policy.order === 'carryFirst' ? '主 C 先买满 3 份' : policy.order === 'depth' ? '逐个买满' : '先每人一份再补精锐'}、${policy.eager ? '优先升级' : '优先买人'}；目标值 ${before.toFixed(1)} → ${after.toFixed(1)}`);
    }
  }
  const { s, sim, sch } = evaluate(team, place, policy);
  onProgress?.(1, '完成');
  log.push(`共评估 ${evals} 种组合，实际计算伤害 ${computes} 次`);
  const teamE = sch ? applySchedule(team, sch, cfg) : team;
  return {
    team, place, sim, value: s.value, schedule: sch,
    carryState: carry ? carryState(carry, teamE.filter((t) => t.join <= cfg.rounds), place, sim.final, cfg, carryElite(teamE, cfg, cfg.rounds)) : undefined, log,
  };
}

/** 不搜索，只模拟给定阵容（玩家手动调整后重新计算）；主 C 每回合的 DPS 也一起算 */
export function evaluatePlan(data: CalcData, cfg: SimConfig, team0: SimOp[], place: Placed[], policy: Policy = DEFAULT_POLICY) {
  const settings: SimSettings = {
    rounds: cfg.rounds, centerLevel: cfg.centerLevel, equipped: cfg.equipped, rate: cfg.rate, rows: cfg.rows, cols: cfg.cols, band: cfg.band,
    bench: cfg.bench.map((n) => makeOp(data, n, cfg)).filter((x): x is SimOp => !!x),
  };
  let team = team0, sch: Schedule | undefined, sim: SimResult;
  if (cfg.econ.enabled) ({ team, sch, sim } = runEcon(data, cfg, team0, place, settings, policy));
  else sim = simulate(team, place, settings);
  const carry = cfg.goal === 'dps' ? data.ops[cfg.carry] : undefined;
  const st = carry ? carryState(carry, team.filter((t) => t.join <= cfg.rounds), place, sim.final, cfg, carryElite(team, cfg, cfg.rounds)) : undefined;
  const has = (row: RoundRow) => !carry || team.some((t) => t.name === carry.name && t.join <= row.round);
  const perRound = carry ? sim.rows.map((row) => (has(row) ? compute(carry, carryState(carry, team.filter((t) => t.join <= row.round), place, row, cfg, carryElite(team, cfg, row.round))).r.cycle?.avgDps ?? 0 : 0)) : [];
  return { sim, carryState: st, perRound, team, schedule: sch };
}
