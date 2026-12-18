/*
 * 伤害计算引擎（纯函数，不依赖 React）
 *
 * 公式（与 PRTS / 社区 DPS 计算器一致的通用写法）：
 *   攻击力   ATK = (基础攻击 + 直接加算) × (1 + Σ攻击力%) × Π独立乘区
 *   攻击间隔 T   = (基础间隔 + Σ间隔增减) × Π间隔倍率 ÷ (攻速 / 100)，攻速 = clamp(100 + Σ攻速, 10, 600)
 *   单次伤害 物理 = max(ATK×倍率 − 有效防御, 5%×ATK×倍率)
 *            法术 = max(ATK×倍率 × (1 − 有效法抗/100), 5%×ATK×倍率)
 *            真实 = ATK×倍率；弱点 = max(物理, 法术)
 *            之后 × Π伤害倍率
 *   概率效果 按所有触发 / 不触发组合穷举，期望 = Σ 概率 × 该组合伤害（因为防御是减法，不能直接乘期望倍率）
 *   技能循环 平均 DPS = (技能 DPS × 持续 + 普攻 DPS × 充能时间) ÷ (持续 + 充能时间)
 * 未计入：30 帧取整、攻击前后摇、弹道飞行时间、敌人移动 / 闪避。
 */

export type DmgType = 'phys' | 'arts' | 'true' | 'weak' | 'heal';
export type Scope = 'all' | 'skill' | 'normal';
export type Kind =
  | 'atkPct' | 'atkFlat' | 'atkMul' | 'aspd' | 'intervalAdd' | 'intervalMul'
  | 'scale' | 'dmgMul' | 'hits' | 'targets'
  | 'defIgnorePct' | 'defIgnoreFlat' | 'resIgnorePct' | 'resIgnoreFlat'
  | 'crit' | 'extraHit' | 'procFlat' | 'dot' | 'aura' | 'element'
  | 'spRegen' | 'spCostMul' | 'spRefund' | 'dmgType';

export interface Effect {
  id: string;
  /** 来源，如「天赋·熔火」「盟约·炎(3)」 */
  src: string;
  /** 给人看的说明 */
  text: string;
  kind: Kind;
  /** 主数值：百分比一律用小数（0.25 = 25%） */
  v: number;
  /** 副数值：crit 的倍率、procFlat 的伤害、spRefund 的技力、dot 的层数上限 */
  v2?: number;
  /** crit：'scale' 攻击倍率变为 v2；'atk' 攻击力% 额外 +v2 */
  mode?: 'scale' | 'atk';
  dtype?: DmgType;
  /** extraHit：'hit' 每段伤害都触发（奥术、骨刺刀），'attack' 每次攻击一次（默认） */
  per?: 'hit' | 'attack';
  /** aura：每秒固定伤害（不随攻击力）；不填则按 v × 攻击力 */
  flat?: number;
  /** aura：同时受影响的敌人数；不填则 = 敌人数量 */
  count?: number;
  /** extraHit：溅射，只打主目标以外的其他敌人（数量 = 敌人数 − 命中目标数） */
  splash?: boolean;
  /** aura：无来源的场地伤害（不算干员本体） */
  field?: boolean;
  /** 计算过程里补充的说明 */
  note?: string;
  scope: Scope;
  on: boolean;
  /** 自动解析出的效果（可关闭） */
  auto?: boolean;
}

export const KIND_LABEL: Record<Kind, string> = {
  atkPct: '攻击力 +%', atkFlat: '基础攻击力 +', atkMul: '攻击力 ×（独立乘区）', aspd: '攻击速度 +',
  intervalAdd: '攻击间隔 +秒', intervalMul: '攻击间隔 ×', scale: '攻击倍率 ×', dmgMul: '伤害倍率 ×',
  hits: '每次攻击段数 ×', targets: '最大目标数', defIgnorePct: '无视防御 %', defIgnoreFlat: '无视防御 点',
  resIgnorePct: '无视法抗 %', resIgnoreFlat: '无视法抗 点', crit: '概率暴击', extraHit: '每次攻击附加伤害',
  procFlat: '概率固定伤害', dot: '持续伤害（层）', aura: '每秒范围 / 场地伤害', element: '元素损伤（不扣血）', spRegen: '技力回复 +/秒', spCostMul: '技力消耗 ×',
  spRefund: '技能结束概率回技力', dmgType: '伤害类型',
};

export const DTYPE_LABEL: Record<DmgType, string> = { phys: '物理', arts: '法术', true: '真实', weak: '弱点', heal: '治疗' };

export interface Enemy {
  def: number; res: number; count: number;
  /** 受到物理 / 法术伤害的倍率（Boss 减伤阶段、闪避期望等），默认 1 */
  physTaken?: number; artsTaken?: number;
  /** 单次伤害上限（领袖作战阶段 300,000） */
  hitCap?: number;
  /** 生命值（用于击杀用时） */
  hp?: number;
}
interface Taken { phys: number; arts: number; cap: number }

export interface SkillInput {
  name: string;
  spType: string; // INCREASE_WITH_TIME | INCREASE_WHEN_ATTACK | INCREASE_WHEN_TAKEN_DAMAGE | 8(被动)
  spCost: number;
  initSp: number;
  /** >0 持续秒数；0 下次攻击型；<0 持续无限 */
  duration: number;
}

export interface CalcInput {
  base: { atk: number; interval: number; aspd: number };
  dtype: { normal: DmgType; skill: DmgType };
  enemy: Enemy;
  effects: Effect[];
  skill?: SkillInput;
  /** 受击回技力的技能：每秒受击次数 */
  hitsTakenPerSec: number;
  /** 计算总伤的战斗时长（秒） */
  fightTime: number;
}

export interface Step { label: string; formula: string; value: string; note?: string }

export interface Outcome { label: string; p: number; dmg: number }

/** 伤害构成里的一行 */
export interface Source {
  key: string;
  label: string;
  dtype: DmgType;
  /** 每次攻击（所有目标合计）带来的伤害 */
  atk: number;
  /** 与攻击无关、按秒结算的伤害（持续伤害、光环、场地） */
  time: number;
  dps: number;
  /** 元素损伤等不直接扣血的数值 */
  nonHp?: boolean;
  formula: string;
}

export interface PhaseResult {
  atk: number;
  interval: number;
  aspd: number;
  dtype: DmgType;
  /** 每个目标每次攻击的期望伤害（含附加伤害） */
  perAttack: number;
  targets: number;
  hits: number;
  dps: number;
  dotDps: number;
  outcomes: Outcome[];
  sources: Source[];
  steps: Step[];
}

export interface CycleResult {
  steps: Step[];
  avgDps: number;
  chargeTime: number;
  firstChargeTime: number;
  /** 一次技能期间造成的总伤害 */
  skillTotal: number;
  fightTotal: number;
  timeline: { t0: number; t1: number; kind: 'normal' | 'skill' }[];
  /** 各伤害来源在循环 / 整场战斗中的平均 DPS 与总伤 */
  sources: { key: string; label: string; dtype: DmgType; nonHp?: boolean; normal: number; skill: number; avg: number; total: number }[];
}

export interface CalcResult { normal: PhaseResult; skill?: PhaseResult; cycle?: CycleResult }

/* ---------- 工具 ---------- */
export const fmt = (n: number, d = 1) => {
  if (!Number.isFinite(n)) return n > 0 ? '∞' : '—';
  const r = Number(n.toFixed(d));
  return r.toLocaleString('zh-CN', { maximumFractionDigits: d });
};
const pct = (x: number, d = 1) => `${fmt(x * 100, d)}%`;
const sum = (a: number[]) => a.reduce((s, x) => s + x, 0);
const prod = (a: number[]) => a.reduce((s, x) => s * x, 1);
const terms = (es: Effect[], show: (e: Effect) => string) => es.map((e) => `${show(e)}〔${e.src}〕`).join(' + ');

const active = (effects: Effect[], phase: 'normal' | 'skill') =>
  effects.filter((e) => e.on && (e.scope === 'all' || e.scope === phase));

/** 对单次原始伤害套防御 / 法抗 */
function typed(raw: number, t: DmgType, def: number, res: number, tk: Taken = { phys: 1, arts: 1, cap: Infinity }) {
  const phys = Math.max(raw - def, raw * 0.05) * tk.phys;
  const arts = Math.max(raw * (1 - res / 100), raw * 0.05) * tk.arts;
  let d: number;
  switch (t) {
    case 'phys': d = phys; break;
    case 'arts': d = arts; break;
    case 'weak': d = Math.max(phys, arts); break;
    default: d = raw;
  }
  return Math.min(d, tk.cap);
}

/* ---------- 单个阶段（普攻 / 技能期间） ---------- */
export function calcPhase(input: CalcInput, phase: 'normal' | 'skill'): PhaseResult {
  const es = active(input.effects, phase);
  const of = (k: Kind) => es.filter((e) => e.kind === k);
  const steps: Step[] = [];
  const { base, enemy } = input;

  // 1. 攻击力
  const flat = of('atkFlat'), pcts = of('atkPct'), muls = of('atkMul');
  const B = base.atk + sum(flat.map((e) => e.v));
  const A = sum(pcts.map((e) => e.v));
  const M = prod(muls.map((e) => e.v));
  const atk = B * (1 + A) * M;
  steps.push({
    label: '基础攻击力', value: fmt(B, 0),
    formula: flat.length ? `${base.atk}〔面板〕 + ${terms(flat, (e) => fmt(e.v, 0))}` : `${base.atk}〔面板〕`,
  });
  steps.push({
    label: '攻击力加成 Σ%', value: pct(A),
    formula: pcts.length ? terms(pcts, (e) => pct(e.v)) : '无',
  });
  if (muls.length) steps.push({ label: '独立乘区', value: `×${fmt(M, 3)}`, formula: terms(muls, (e) => `×${fmt(e.v, 3)}`) });
  steps.push({
    label: '最终攻击力', value: fmt(atk, 1),
    formula: `${fmt(B, 0)} × (1 + ${pct(A)})${muls.length ? ` × ${fmt(M, 3)}` : ''} = ${fmt(atk, 1)}`,
  });

  // 2. 攻击间隔
  const as = of('aspd'), ia = of('intervalAdd'), im = of('intervalMul');
  const aspdRaw = base.aspd + sum(as.map((e) => e.v));
  const aspd = Math.min(600, Math.max(10, aspdRaw));
  const T0 = (base.interval + sum(ia.map((e) => e.v))) * prod(im.map((e) => e.v));
  const interval = T0 / (aspd / 100);
  steps.push({
    label: '攻击速度', value: fmt(aspd, 0),
    formula: `${base.aspd}${as.length ? ' + ' + terms(as, (e) => fmt(e.v, 1)) : ''}${aspd !== aspdRaw ? `（上下限 10~600，原值 ${fmt(aspdRaw, 0)}）` : ''}`,
  });
  steps.push({
    label: '攻击间隔', value: `${fmt(interval, 3)} 秒`,
    formula: `(${base.interval}${ia.length ? ' + ' + terms(ia, (e) => fmt(e.v, 3)) : ''})${im.length ? ' × ' + terms(im, (e) => fmt(e.v, 3)) : ''} ÷ (${fmt(aspd, 0)} / 100) = ${fmt(interval, 3)}`,
    note: '未按 30 帧取整',
  });

  // 3. 伤害类型与敌人防御
  const tEff = of('dmgType').at(-1);
  const dtype = tEff?.dtype ?? input.dtype[phase];
  const dPct = Math.min(1, sum(of('defIgnorePct').map((e) => e.v)));
  const dFlat = sum(of('defIgnoreFlat').map((e) => e.v));
  const rPct = Math.min(1, sum(of('resIgnorePct').map((e) => e.v)));
  const rFlat = sum(of('resIgnoreFlat').map((e) => e.v));
  const def = Math.max(0, enemy.def * (1 - dPct) - dFlat);
  const res = Math.min(100, Math.max(0, enemy.res * (1 - rPct) - rFlat));
  steps.push({
    label: '伤害类型', value: DTYPE_LABEL[dtype],
    formula: tEff ? `${tEff.src}` : '干员 / 技能默认',
    note: dtype === 'weak' ? '弱点伤害：按物理和法术分别结算，取较高者' : undefined,
  });
  if (dtype === 'phys' || dtype === 'weak')
    steps.push({
      label: '有效防御', value: fmt(def, 1),
      formula: `max(0, ${enemy.def} × (1 − ${pct(dPct)}) − ${fmt(dFlat, 0)})`,
    });
  if (dtype === 'arts' || dtype === 'weak')
    steps.push({
      label: '有效法抗', value: fmt(res, 1),
      formula: `clamp(${enemy.res} × (1 − ${pct(rPct)}) − ${fmt(rFlat, 0)}, 0, 100)`,
    });

  const tk: Taken = { phys: enemy.physTaken ?? 1, arts: enemy.artsTaken ?? 1, cap: enemy.hitCap ?? Infinity };
  if (tk.phys !== 1 || tk.arts !== 1)
    steps.push({ label: '敌人承伤倍率', value: `物理 ×${fmt(tk.phys, 2)} / 法术 ×${fmt(tk.arts, 2)}`, formula: '敌人减伤 / 闪避阶段，真实伤害不受影响' });
  if (Number.isFinite(tk.cap)) steps.push({ label: '单次伤害上限', value: fmt(tk.cap, 0), formula: '领袖作战阶段单次伤害不超过此值' });

  // 4. 单次伤害（含概率组合）
  const scales = of('scale'), dmuls = of('dmgMul'), crits = of('crit');
  const S = prod(scales.map((e) => e.v));
  const D = prod(dmuls.map((e) => e.v));
  if (scales.length) steps.push({ label: '攻击倍率', value: `×${fmt(S, 3)}`, formula: terms(scales, (e) => `×${fmt(e.v, 3)}`) });
  if (dmuls.length) steps.push({ label: '伤害倍率', value: `×${fmt(D, 3)}`, formula: terms(dmuls, (e) => `×${fmt(e.v, 3)}`) });

  const outcomes: Outcome[] = [];
  const n = Math.min(crits.length, 8);
  for (let mask = 0; mask < 1 << n; mask++) {
    let p = 1, s = S, a = A;
    const names: string[] = [];
    for (let i = 0; i < n; i++) {
      const c = crits[i];
      const prob = Math.min(1, Math.max(0, c.v));
      if (mask & (1 << i)) {
        p *= prob;
        names.push(c.src);
        if (c.mode === 'atk') a += c.v2 ?? 0;
        else s *= c.v2 ?? 1;
      } else p *= 1 - prob;
    }
    if (p === 0) continue;
    const atkO = B * (1 + a) * M;
    const raw = atkO * s;
    outcomes.push({ label: names.length ? `触发 ${names.join('、')}` : '不触发', p, dmg: typed(raw, dtype, def, res, tk) * D });
  }
  const hitExp = sum(outcomes.map((o) => o.p * o.dmg));
  const base0 = outcomes.find((o) => o.label === '不触发') ?? outcomes[0];
  steps.push({
    label: '单段伤害', value: fmt(base0?.dmg ?? 0, 1),
    formula: `${DTYPE_LABEL[dtype]}(${fmt(atk, 1)} × ${fmt(S, 3)})${D !== 1 ? ` × ${fmt(D, 3)}` : ''}`
      + (dtype === 'phys' ? ` = max(${fmt(atk * S, 1)} − ${fmt(def, 1)}, 5%)` : dtype === 'arts' ? ` = ${fmt(atk * S, 1)} × ${fmt(1 - res / 100, 3)}` : ''),
    note: (atk * S - def) < atk * S * 0.05 && (dtype === 'phys') ? '触发 5% 保底伤害' : undefined,
  });
  if (crits.length) {
    steps.push({
      label: '概率期望', value: fmt(hitExp, 1),
      formula: outcomes.map((o) => `${pct(o.p, 2)} × ${fmt(o.dmg, 1)}`).join(' + '),
      note: outcomes.map((o) => `${o.label}：概率 ${pct(o.p, 2)}，伤害 ${fmt(o.dmg, 1)}`).join('；'),
    });
  }

  // 5. 段数、目标数
  const hitsE = of('hits');
  const hits = prod(hitsE.map((e) => e.v));
  const tgt = of('targets');
  const maxT = tgt.length ? Math.max(...tgt.map((e) => e.v)) : 1;
  const targets = Math.max(1, Math.min(maxT, enemy.count));
  if (hitsE.length) steps.push({ label: '每次攻击段数', value: fmt(hits, 2), formula: terms(hitsE, (e) => `×${fmt(e.v, 2)}`) });
  if (tgt.length) steps.push({ label: '命中目标数', value: String(targets), formula: `min(最大 ${maxT}, 敌人 ${enemy.count})` });

  const sources: Source[] = [];
  const mainAtk = hits * hitExp * targets;
  sources.push({
    key: 'main', label: '干员本体', dtype, atk: mainAtk, time: 0, dps: mainAtk / interval,
    formula: `${fmt(hits, 2)} 段 × ${fmt(hitExp, 1)} × ${targets} 目标 ÷ ${fmt(interval, 3)} 秒`,
  });
  steps.push({
    label: '本体 DPS', value: fmt(mainAtk / interval, 1),
    formula: `${fmt(hits, 2)} × ${fmt(hitExp, 1)} × ${targets} ÷ ${fmt(interval, 3)}`,
  });

  // 6. 附加伤害：每段 / 每次攻击
  for (const e of of('extraHit')) {
    const t = e.dtype ?? 'arts';
    const one = typed(atk * e.v, t, def, res, tk) * D;
    const times = e.per === 'hit' ? hits : 1;
    const tg = e.splash ? Math.max(0, enemy.count - targets) : e.count ?? targets;
    const perA = one * times * tg;
    sources.push({
      key: e.id, label: `附加 · ${e.src}`, dtype: t, atk: perA, time: 0, dps: perA / interval,
      formula: `${DTYPE_LABEL[t]}(${fmt(atk, 1)} × ${pct(e.v)})${D !== 1 ? ` × ${fmt(D, 3)}` : ''} = ${fmt(one, 1)}；× ${fmt(times, 2)} ${e.per === 'hit' ? '段' : '次'} × ${tg} 目标${e.splash ? `（溅射：敌人 ${enemy.count} − 主目标 ${targets}）` : ''} ÷ ${fmt(interval, 3)} 秒`,
    });
    steps.push({
      label: `附加伤害〔${e.src}〕`, value: `${fmt(one, 1)} / ${e.per === 'hit' ? '段' : '次'}`,
      formula: `${DTYPE_LABEL[t]}(${fmt(atk, 1)} × ${pct(e.v)})${D !== 1 ? ` × ${fmt(D, 3)}` : ''}${e.per === 'hit' ? `，每次攻击 ${fmt(hits, 2)} 段` : ''}`,
      note: e.note,
    });
  }
  // 概率固定伤害（叙拉古等）：每次攻击判定一次
  for (const e of of('procFlat')) {
    const t = e.dtype ?? 'true';
    const one = typed(e.v2 ?? 0, t, def, res, tk);
    const exp = e.v * one;
    const perA = exp * targets;
    sources.push({
      key: e.id, label: `概率 · ${e.src}`, dtype: t, atk: perA, time: 0, dps: perA / interval,
      formula: `${pct(e.v, 2)} × ${fmt(one, 0)} = ${fmt(exp, 1)}/次；× ${targets} 目标 ÷ ${fmt(interval, 3)} 秒`,
    });
    steps.push({
      label: `概率伤害〔${e.src}〕`, value: `期望 ${fmt(exp, 1)} / 次`,
      formula: `${pct(e.v, 2)} × ${DTYPE_LABEL[t]} ${fmt(e.v2 ?? 0, 0)}；平均每 ${fmt(1 / Math.max(e.v, 1e-9), 1)} 次攻击触发一次，约 ${fmt(Math.max(e.v, 1e-9) ** -1 * interval, 1)} 秒`,
      note: e.note,
    });
  }
  // 元素损伤：只记录，不算扣血
  for (const e of of('element')) {
    const perA = atk * e.v * targets;
    sources.push({
      key: e.id, label: `元素损伤 · ${e.src}`, dtype: 'true', atk: perA, time: 0, dps: perA / interval, nonHp: true,
      formula: `${fmt(atk, 1)} × ${pct(e.v)} × ${targets} 目标 ÷ ${fmt(interval, 3)} 秒（元素损伤累积，不直接扣血）`,
    });
  }

  // 7. 按秒结算：持续伤害、光环、场地
  let dotDps = 0;
  for (const e of of('dot')) {
    const cap = e.v2 ?? 10;
    const stacks = Math.min(cap, (hits * 10) / interval);
    const per = typed(atk * e.v, 'arts', def, res, tk);
    const d = stacks * per * targets;
    dotDps += d / targets;
    sources.push({
      key: e.id, label: `持续 · ${e.src}`, dtype: 'arts', atk: 0, time: d, dps: d,
      formula: `稳定层数 min(${cap}, ${fmt(hits, 2)} 段 × 10 秒 ÷ ${fmt(interval, 3)}) = ${fmt(stacks, 2)}；× 法术(${fmt(atk, 1)} × ${pct(e.v, 2)}) = ${fmt(per, 1)} × ${targets} 目标`,
    });
    steps.push({
      label: `持续伤害〔${e.src}〕`, value: `${fmt(d, 1)}/秒`,
      formula: `${fmt(stacks, 2)} 层 × 法术(${fmt(atk, 1)} × ${pct(e.v, 2)}) × ${targets} 目标`,
      note: e.note,
    });
  }
  for (const e of of('aura')) {
    const t = e.dtype ?? 'arts';
    const n = Math.max(0, e.count ?? enemy.count);
    const raw = e.flat ?? atk * e.v;
    const one = typed(raw, t, def, res, tk);
    const d = one * n;
    sources.push({
      key: e.id, label: `${e.field ? '场地' : '范围'} · ${e.src}`, dtype: t, atk: 0, time: d, dps: d,
      formula: `${DTYPE_LABEL[t]}(${e.flat !== undefined ? fmt(e.flat, 1) : `${fmt(atk, 1)} × ${pct(e.v)}`}) = ${fmt(one, 1)}/秒 × ${n} 个敌人`,
    });
    steps.push({
      label: `${e.field ? '场地伤害' : '范围伤害'}〔${e.src}〕`, value: `${fmt(d, 1)}/秒`,
      formula: `${DTYPE_LABEL[t]}(${e.flat !== undefined ? `${fmt(e.flat, 1)}/秒` : `${fmt(atk, 1)} × ${pct(e.v)}`}) × ${n}`,
      note: e.note,
    });
  }

  const hp = sources.filter((x) => !x.nonHp);
  const dps = sum(hp.map((x) => x.dps));
  const perAttack = sum(hp.map((x) => x.atk)) / targets;
  steps.push({
    label: dtype === 'heal' ? 'HPS（每秒治疗）' : 'DPS 合计', value: fmt(dps, 1),
    formula: hp.map((x) => `${fmt(x.dps, 1)}〔${x.label}〕`).join(' + '),
  });

  return { atk, interval, aspd, dtype, perAttack, targets, hits, dps, dotDps, outcomes, steps, sources };
}

/* ---------- 技能循环 ---------- */
interface Val { dps: number; atk: number; time: number }

function calcCycle(input: CalcInput, n: PhaseResult, s: PhaseResult): CycleResult {
  const sk = input.skill!;
  const steps: Step[] = [];
  const es = input.effects.filter((e) => e.on);
  const regen = es.filter((e) => e.kind === 'spRegen');
  const costMul = es.filter((e) => e.kind === 'spCostMul');
  const refunds = es.filter((e) => e.kind === 'spRefund');
  const T = input.fightTime;
  const nAll: Val = { dps: n.dps, atk: n.perAttack * n.targets, time: n.dps - (n.perAttack * n.targets) / n.interval };
  const sAll: Val = { dps: s.dps, atk: s.perAttack * s.targets, time: s.dps - (s.perAttack * s.targets) / s.interval };

  const passive = sk.spType === '8' || (sk.spCost === 0 && sk.duration <= 0);
  let avgOf: (a: Val, b: Val) => number;
  let timeline: CycleResult['timeline'] = [];
  let normalSec = 0, skillSec = 0, instants = 0;
  let chargeTime = 0, firstChargeTime = 0, skillTotal = 0;

  if (passive) {
    steps.push({ label: '技能类型', value: '被动 / 常驻', formula: '技能效果全程生效，平均 DPS = 技能期间 DPS' });
    avgOf = (_a, b) => b.dps;
    timeline = [{ t0: 0, t1: T, kind: 'skill' }];
    skillSec = T;
  } else {
    const cost = sk.spCost * prod(costMul.map((e) => e.v));
    const refund = sum(refunds.map((e) => e.v * (e.v2 ?? 0)));
    const effCost = Math.max(1, cost - refund);
    steps.push({
      label: '技力消耗', value: fmt(cost, 2),
      formula: `${sk.spCost}${costMul.length ? ' × ' + terms(costMul, (e) => fmt(e.v, 2)) : ''}`,
    });
    if (refunds.length)
      steps.push({
        label: '技能结束回技力（期望）', value: fmt(refund, 2),
        formula: terms(refunds, (e) => `${pct(e.v)} × ${e.v2}`),
        note: `每轮实际需要充能 ${fmt(cost, 2)} − ${fmt(refund, 2)} = ${fmt(effCost, 2)}（首轮不享受）`,
      });

    let rate: number, rateText: string;
    if (sk.spType === 'INCREASE_WHEN_ATTACK') {
      rate = 1 / n.interval;
      rateText = `攻击回复：每次攻击 +1 技力，普攻间隔 ${fmt(n.interval, 3)} 秒 → ${fmt(rate, 3)} 技力/秒`;
    } else if (sk.spType === 'INCREASE_WHEN_TAKEN_DAMAGE') {
      rate = input.hitsTakenPerSec;
      rateText = `受击回复：按每秒受击 ${input.hitsTakenPerSec} 次估算`;
    } else {
      rate = 1 + sum(regen.map((e) => e.v));
      rateText = `自动回复：1${regen.length ? ' + ' + terms(regen, (e) => fmt(e.v, 3)) : ''} = ${fmt(rate, 3)} 技力/秒`;
    }
    steps.push({ label: '充能速度', value: `${fmt(rate, 3)}/秒`, formula: rateText });
    chargeTime = effCost / rate;
    firstChargeTime = Math.max(0, cost - sk.initSp) / rate;
    steps.push({ label: '每轮充能时间', value: `${fmt(chargeTime, 2)} 秒`, formula: `${fmt(effCost, 2)} ÷ ${fmt(rate, 3)}` });
    steps.push({ label: '首次开启', value: `${fmt(firstChargeTime, 2)} 秒`, formula: `(${fmt(cost, 2)} − 初始技力 ${sk.initSp}) ÷ ${fmt(rate, 3)}` });

    const D = sk.duration > 0 ? sk.duration : sk.duration < 0 ? Infinity : 0;
    if (sk.duration > 0) {
      const Tc = chargeTime;
      avgOf = (a, b) => (b.dps * D + a.dps * Tc) / (D + Tc);
      skillTotal = s.dps * D;
      steps.push({ label: '一次技能总伤', value: fmt(skillTotal, 0), formula: `${fmt(s.dps, 1)} × ${D} 秒` });
      steps.push({
        label: '循环平均 DPS', value: fmt(avgOf(nAll, sAll), 1),
        formula: `(${fmt(s.dps, 1)} × ${D} + ${fmt(n.dps, 1)} × ${fmt(Tc, 2)}) ÷ (${D} + ${fmt(Tc, 2)})`,
        note: '技能期间不回复技力',
      });
    } else if (sk.duration === 0) {
      skillTotal = sAll.atk;
      if (sk.spType === 'INCREASE_WHEN_ATTACK') {
        const k = effCost;
        avgOf = (a, b) => (k * a.atk + b.atk) / ((k + 1) * n.interval) + a.time;
        steps.push({
          label: '循环平均 DPS', value: fmt(avgOf(nAll, sAll), 1),
          formula: `(${fmt(k, 2)} 次普攻 × ${fmt(nAll.atk, 1)} + 技能一击 ${fmt(sAll.atk, 1)}) ÷ (${fmt(k + 1, 2)} × ${fmt(n.interval, 3)} 秒)${nAll.time ? ` + 按秒伤害 ${fmt(nAll.time, 1)}` : ''}`,
          note: '每 (技力消耗 + 1) 次攻击中有 1 次是技能攻击',
        });
      } else {
        const cyc = Math.max(chargeTime, n.interval);
        avgOf = (a, b) => a.dps + (b.atk - a.atk) / cyc;
        steps.push({
          label: '循环平均 DPS', value: fmt(avgOf(nAll, sAll), 1),
          formula: `${fmt(n.dps, 1)} + (技能一击 ${fmt(sAll.atk, 1)} − 普攻一击 ${fmt(nAll.atk, 1)}) ÷ ${fmt(cyc, 2)} 秒`,
          note: '可充能多次的技能按每次充满立即释放计算',
        });
      }
    } else {
      skillTotal = Infinity;
      avgOf = (_a, b) => b.dps;
      steps.push({ label: '持续时间无限', value: fmt(s.dps, 1), formula: `开启后一直保持技能期间 DPS（首次开启前为普攻 ${fmt(n.dps, 1)}）` });
    }

    // 时间轴
    let t = 0, first = true;
    while (t < T && timeline.length < 400) {
      const c = first ? firstChargeTime : chargeTime;
      first = false;
      const t1 = Math.min(T, t + c);
      if (t1 > t) { timeline.push({ t0: t, t1, kind: 'normal' }); normalSec += t1 - t; }
      t = t1;
      if (t >= T) break;
      if (D === 0) {
        instants++;
        timeline.push({ t0: t, t1: Math.min(T, t + 0.001), kind: 'skill' });
        if (sk.spType === 'INCREASE_WHEN_ATTACK') t += n.interval;
        continue;
      }
      const t2 = Math.min(T, t + D);
      timeline.push({ t0: t, t1: t2, kind: 'skill' });
      skillSec += t2 - t;
      t = t2;
    }
  }

  const totalOf = (a: Val, b: Val) => a.dps * normalSec + b.dps * skillSec + instants * (b.atk - a.atk);
  const fightTotal = totalOf(nAll, sAll);
  steps.push({
    label: `${T} 秒总伤害`, value: fmt(fightTotal, 0),
    formula: `普攻 ${fmt(n.dps, 1)} × ${fmt(normalSec, 1)} 秒 + 技能 ${fmt(s.dps, 1)} × ${fmt(skillSec, 1)} 秒${instants ? ` + ${instants} 次技能一击 × (${fmt(sAll.atk, 1)} − ${fmt(nAll.atk, 1)})` : ''}`,
    note: `${T} 秒内平均 ${fmt(fightTotal / T, 1)}/秒`,
  });

  // 各来源
  const keys = [...new Set([...n.sources.map((x) => x.key), ...s.sources.map((x) => x.key)])];
  const zero: Val = { dps: 0, atk: 0, time: 0 };
  const sources = keys.map((k) => {
    const a = n.sources.find((x) => x.key === k), b = s.sources.find((x) => x.key === k);
    const av: Val = a ? { dps: a.dps, atk: a.atk, time: a.time } : zero;
    const bv: Val = b ? { dps: b.dps, atk: b.atk, time: b.time } : zero;
    const ref = (b ?? a)!;
    return { key: k, label: ref.label, dtype: ref.dtype, nonHp: ref.nonHp, normal: av.dps, skill: bv.dps, avg: avgOf(av, bv), total: totalOf(av, bv) };
  });

  return { steps, avgDps: avgOf(nAll, sAll), chargeTime, firstChargeTime, skillTotal, fightTotal, timeline, sources };
}

export function calculate(input: CalcInput): CalcResult {
  const normal = calcPhase(input, 'normal');
  if (!input.skill) return { normal };
  const skill = calcPhase(input, 'skill');
  return { normal, skill, cycle: calcCycle(input, normal, skill) };
}
