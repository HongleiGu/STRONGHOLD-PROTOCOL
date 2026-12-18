/*
 * 把干员数据 + 玩家设置（盟约层数、装备、自定义）整理成计算用的效果列表。
 * 自动解析只认把握大的写法；其余字段在页面上原样列出，玩家可以手动补。
 */
import type { DmgType, Effect, Enemy, Kind, Scope } from './calc';

/** 敌人设置：通用数值 + 选中的领袖 */
export interface EnemySetting extends Enemy {
  boss?: string;
  core?: boolean;
  level?: string;
  phase?: number;
  /** 领袖作战阶段单次伤害上限 300,000 */
  leaderCap?: boolean;
}

/* ---------- calc-ops.json 的结构 ---------- */
export type BB = Record<string, number | string>;
export interface CalcTalent { index: number; prefab: string; name: string; desc: string; bb: BB }
export interface CalcSkill {
  no: number; id: string; name: string; desc: string; bb: BB;
  skillType: number | string; durationType: number | string; duration: number;
  spType: string | number; spCost: number; initSp: number;
}
export interface CalcModule {
  id: string; name: string; type: string; stage: number; attr: BB;
  trait: { desc: string; override: boolean; bb: BB } | null;
  talent: (CalcTalent & { index: number }) | null;
}
export interface CalcForm {
  phase: number; level: number; skillLevel: number; moduleStage: number; note?: string;
  attr: { hp: number; atk: number; def: number; res: number; interval: number; aspd: number; block: number; cost: number; respawn: number };
  trait: { desc: string; bb: BB };
  talents: CalcTalent[];
  skills: CalcSkill[];
  modules: CalcModule[];
}
export interface CalcOp {
  name: string; id: string; tier: number; rarity: number; profession: string; subProf: string; position: string;
  forms: { normal: CalcForm; elite: CalcForm; elite5?: CalcForm };
  /** 自选编队干员（名单外的自持 6★）：盟约按阵营分配，没有特质 */
  pick?: boolean; covenants?: string[]; nation?: string;
}
export type FormKey = 'normal' | 'elite' | 'elite5';
export interface CalcData { source: string; generated: string; ops: Record<string, CalcOp> }

export const PROFESSION_LABEL: Record<string, string> = {
  PIONEER: '先锋', WARRIOR: '近卫', TANK: '重装', SNIPER: '狙击', CASTER: '术师', MEDIC: '医疗', SUPPORT: '辅助', SPECIAL: '特种',
};

/* ---------- 玩家设置 ---------- */
export interface CovSetting {
  level: number; layers: number; param: number;
  /** 手动指定是否算作本盟约干员（调和、变形同构体、随身身份牌等）；不填按干员数据 */
  member?: boolean;
}
export interface EquipSetting { name: string; adv: boolean; stacks: number }
export interface CalcState {
  op: string;
  form: FormKey;
  skill: number; // 技能序号，0 = 不用技能
  module: string; // 模组 id，'' = 不装
  enemy: EnemySetting;
  covs: Record<string, CovSetting>;
  equips: EquipSetting[];
  simBonus: number; // 模拟作战属性加成（攻击力）
  customs: Effect[];
  toggles: Record<string, boolean>;
  dtypeOverride: { normal: DmgType | ''; skill: DmgType | '' };
  /** 技能持续时间手动覆盖，null = 自动 */
  skillDur?: number | null;
  fightTime: number;
  hitsTakenPerSec: number;
}

/* ---------- 黑板解析 ---------- */
const num = (v: unknown) => (typeof v === 'number' ? v : undefined);
const CONTROL_WORDS = /闪避|晕眩|束缚|停顿|寒冷|冻结|沉睡|恐惧|浮空|击退|抵挡|护盾|推开|拖拽/;

interface ParseOut { effects: Effect[]; raw: [string, number | string][] }

/**
 * 解析一段黑板。defaultOn：技能效果默认开；天赋只对“攻击力 / 攻速 / 暴击 / 连击”默认开，其余带条件的默认关。
 */
export function parseBB(
  bb: BB, desc: string, src: string, scope: Scope, idp: string, baseInterval: number, isTalent: boolean, block = 1,
): ParseOut {
  const effects: Effect[] = [];
  const used = new Set<string>();
  const add = (kind: Kind, v: number, text: string, extra: Partial<Effect> = {}, on = true) =>
    effects.push({ id: `${idp}:${kind}:${effects.length}`, src, text, kind, v, scope, on, auto: true, ...extra });
  const get = (...keys: string[]) => {
    for (const k of keys) { const v = num(bb[k]); if (v !== undefined) { used.add(k); return v; } }
    return undefined;
  };
  const prob = num(bb.prob) ?? num(bb['attack@prob']);
  const probText = /几率|概率/.test(desc);
  const isCrit = prob !== undefined && probText && !CONTROL_WORDS.test(desc.replace(/，并.*$/, ''));

  // 连续攻击两次（慕斯）
  if (prob !== undefined && /连续攻击两次|攻击两次/.test(desc)) {
    used.add('prob');
    add('hits', 1 + prob, `${Math.round(prob * 100)}% 几率攻击两次 → 期望段数 ${1 + prob}`);
  }

  const atk = get('atk', 'attack@atk');
  let scale = get('atk_scale', 'attack@atk_scale', 'base_atk_scale', 'attack@base_atk_scale');
  // 描述里明确写了“相当于攻击力 X% 的伤害 / 攻击力提升至 X%”而数据字段对不上时，以描述为准
  let scaleNote = '';
  const dm = !isTalent ? desc.match(/相当于攻击力(\d+)%的(?:物理|法术|真实)?伤害|攻击力(?:提升|提高)至(\d+)%/) : null;
  if (dm && !(prob !== undefined && probText)) {
    const fromDesc = Number(dm[1] ?? dm[2]) / 100;
    if (scale === undefined || Math.abs(scale - fromDesc) > 1e-6) {
      scaleNote = scale === undefined ? '（取自技能描述）' : `（技能描述为 ${Math.round(fromDesc * 100)}%，数据字段 atk_scale = ${scale}，以描述为准）`;
      scale = fromDesc;
    }
  }
  if (isCrit && scale !== undefined) {
    used.add('prob');
    add('crit', prob!, `${Math.round(prob! * 100)}% 几率攻击倍率变为 ${Math.round(scale * 100)}%`, { v2: scale, mode: 'scale' });
    if (atk !== undefined) add('atkPct', atk, `攻击力 ${atk >= 0 ? '+' : ''}${Math.round(atk * 100)}%`, {}, !isTalent || atk > 0);
  } else if (isCrit && atk !== undefined && /攻击力\+/.test(desc)) {
    used.add('prob');
    add('crit', prob!, `${Math.round(prob! * 100)}% 几率当次攻击力 +${Math.round(atk * 100)}%`, { v2: atk, mode: 'atk' });
  } else {
    if (atk !== undefined) add('atkPct', atk, `攻击力 ${atk >= 0 ? '+' : ''}${Math.round(atk * 100)}%`, {}, atk > 0 && !(isTalent && /时|若|当/.test(desc.split(/攻击力/)[0])));
    if (scale !== undefined) add('scale', scale, `攻击倍率 ${Math.round(scale * 100)}%${scaleNote}`, {}, !isTalent);
  }

  const times = get('times', 'attack@times');
  if (times !== undefined) add('hits', times, `${times} 连击`);
  else {
    // 新干员常不给 times 字段，只在描述里写“攻击变为二连击”
    // 取第一处（主状态）；同一分句里有“若 / 触发 / …时，”的是条件效果，默认不勾
    const cm = desc.match(/(?:攻击变为|以)([二两三四五])连击/);
    const conditional = (idx: number) => /若|触发|时，/.test(desc.slice(0, idx).split(/[。；\n]/).at(-1) ?? '');
    if (cm) { const n = '  二三四五'.indexOf(cm[1]) || 2; add('hits', n, `${n} 连击（取自描述）`, {}, !isTalent && !conditional(cm.index!)); }
    // “每次攻击造成 N 次伤害”；“额外造成 N 次余震”之类是附加伤害，不是段数
    const cn = !cm && !isTalent ? desc.match(/每次攻击[^。；\n]*?造成(\d+)次/) : null;
    if (cn && !/额外/.test(cn[0])) add('hits', Number(cn[1]), `每次攻击造成 ${cn[1]} 次伤害（取自描述）`, {}, !conditional(cn.index!));
  }
  // 溅射：对目标周围其他敌人造成攻击力 X% 的伤害
  const spl = get('splash_atk_scale', 'attack@splash_atk_scale');
  if (spl !== undefined) {
    const t: DmgType | undefined = /法术伤害/.test(desc) ? 'arts' : /真实伤害/.test(desc) ? 'true' : /物理伤害/.test(desc) ? 'phys' : undefined;
    add('extraHit', spl, `溅射：周围其他敌人受到攻击力 ${Math.round(spl * 100)}% 的伤害`, { splash: true, dtype: t, note: '只算主目标以外的敌人；按敌人数量 − 命中目标数' }, !isTalent);
  }
  // “每击倒一只召唤物下次伤害 +X%，最多 N 次”之类：满层倍率，默认不勾
  const xs = num(bb.extra_atk_scale);
  const xn = num(bb.max_stack_cnt);
  if (xs !== undefined && xn && /伤害提升/.test(desc)) {
    used.add('extra_atk_scale'); used.add('max_stack_cnt');
    add('dmgMul', 1 + xs * xn, `伤害 +${Math.round(xs * 100)}% × ${xn} 次（满层）`, {}, false);
  }
  const aspd = get('attack_speed', 'attack@attack_speed');
  if (aspd !== undefined) add('aspd', aspd, `攻击速度 ${aspd >= 0 ? '+' : ''}${aspd}`, {}, !isTalent || !/时|若|当/.test(desc.split(/攻击速度/)[0]));
  const bat = get('base_attack_time', 'attack@base_attack_time');
  if (bat !== undefined) {
    const sec = bat < 0 ? bat : bat * baseInterval;
    add('intervalAdd', sec, bat < 0 ? `攻击间隔 ${bat} 秒` : `攻击间隔 +${Math.round(bat * 100)}%（${baseInterval} × ${bat} = +${+sec.toFixed(3)} 秒）`);
  }
  // “受到的伤害降低”之类是承伤，不是输出
  const takenOnly = /受到[^，。；]*伤害(降低|减少|-)/.test(desc);
  const ds = takenOnly ? undefined : get('damage_scale', 'attack@damage_scale');
  if (ds !== undefined) {
    const stacks = num(bb.max_stack_cnt);
    if (ds < 1 && stacks) { used.add('max_stack_cnt'); add('dmgMul', 1 + ds * stacks, `伤害 +${Math.round(ds * 100)}% × ${stacks} 层（满层）`, {}, false); }
    else add('dmgMul', ds, `伤害倍率 ${Math.round(ds * 100)}%`, {}, !isTalent);
  }
  const mt = get('max_target', 'attack@max_target');
  if (mt !== undefined) add('targets', mt, `最多同时攻击 ${mt} 个目标`);
  const dpf = get('def_penetrate_fixed');
  if (dpf !== undefined) {
    const st = num(bb.max_stack_cnt);
    if (st) used.add('max_stack_cnt');
    add('defIgnoreFlat', dpf * (st ?? 1), st ? `无视防御 ${dpf} × ${st} 层（满层）` : `无视防御 ${dpf}`, {}, false);
  }
  const dp = get('def_penetrate');
  if (dp !== undefined) {
    if (prob !== undefined) used.add('prob');
    add('defIgnorePct', dp * (prob ?? 1), prob !== undefined ? `${Math.round(prob * 100)}% 概率无视 ${Math.round(dp * 100)}% 防御（按期望折算）` : `无视 ${Math.round(dp * 100)}% 防御`, {}, prob === undefined);
  }
  const rpf = get('magic_resist_penetrate_fixed');
  if (rpf !== undefined) add('resIgnoreFlat', rpf, `无视 ${rpf} 法术抗性`);
  const rpp = get('magic_resist_penetrate');
  if (rpp !== undefined) add('resIgnorePct', rpp, `无视 ${Math.round(rpp * 100)}% 法术抗性`);
  if (/攻击阻挡的所有敌人/.test(desc)) {
    const extra = num(bb.block_cnt) ?? 0;
    if (extra) used.add('block_cnt');
    add('targets', block + extra, `同时攻击阻挡的所有敌人（阻挡 ${block}${extra ? ` + ${extra}` : ''}）`);
  }
  const mr = num(bb.magic_resistance);
  if (mr !== undefined && /无视.*法术抗性/.test(desc)) { used.add('magic_resistance'); add('resIgnoreFlat', Math.abs(mr), `无视 ${Math.abs(mr)} 法术抗性`); }
  const spr = get('sp_recovery_per_sec');
  if (spr !== undefined) add('spRegen', spr, `技力回复 +${spr}/秒`, {}, !isTalent);

  const raw = Object.entries(bb).filter(([k]) => !used.has(k));
  return { effects, raw };
}

/* ---------- 伤害类型默认值 ---------- */
export function defaultDtype(op: CalcOp, form: CalcForm, skillDesc?: string, extraDescs: string[] = []): { normal: DmgType; skill: DmgType } {
  const t = form.trait.desc;
  let normal: DmgType = 'phys';
  if (op.profession === 'MEDIC' || /恢复友方|治疗友方/.test(t)) normal = 'heal';
  else if (extraDescs.some((d) => /攻击变为弱点伤害|攻击造成弱点伤害/.test(d))) return { normal: 'weak', skill: 'weak' };
  else if (op.profession === 'CASTER' || /法术伤害/.test(t)) normal = 'arts';
  let skill: DmgType = normal;
  if (skillDesc && normal === 'phys') {
    if (/真实伤害/.test(skillDesc) && !/物理伤害/.test(skillDesc)) skill = 'true';
    else if (/法术伤害/.test(skillDesc) && !/物理伤害/.test(skillDesc)) skill = 'arts';
  }
  return { normal, skill };
}

/* ---------- 盟约 ---------- */
export interface CovCalc {
  /** 档位（激活人数），对应效果 */
  levels: number[];
  /** 额外参数（如部署次数） */
  param?: { label: string; def: number };
  /** 是否作用于此干员 */
  applies: (ctx: CovCtx) => boolean;
  build: (L: number, lv: number, param: number, ctx: CovCtx) => Draft[];
  note?: string;
}
export interface CovCtx { isMember: boolean; ranged: boolean; elite: boolean; equipCount: number; advEquipCount: number }

/** 预设效果草稿：src / id / on 由 assemble 补上 */
export type Draft = Pick<Effect, 'kind' | 'v' | 'text'>
  & Partial<Pick<Effect, 'v2' | 'mode' | 'dtype' | 'scope' | 'per' | 'flat' | 'count' | 'field' | 'note'>>
  & { /** 默认不勾选（有条件的效果） */ off?: boolean };
const E = (kind: Kind, v: number, text: string, extra: Partial<Draft> = {}): Draft => ({ kind, v, text, ...extra });

export const COV_CALC: Record<string, CovCalc> = {
  炎: {
    levels: [3, 6], applies: (c) => c.isMember,
    build: (L, lv) => {
      const out = [E('atkPct', (23 + 0.9 * L) / 100, `攻击力 +(23+0.9×${L})%`)];
      if (lv >= 6) out.push(E('element', 0.2, '每次攻击附带 20% 攻击力的随机元素损伤（神经 / 侵蚀 / 灼燃 / 凋亡 / 狂躁 等概率）',
        { note: '元素损伤积满才触发爆发，本身不扣血；敌人元素损伤恢复速度另 +(80+1.5×层数)%' }));
      return out;
    },
  },
  萨尔贡: {
    levels: [3, 6], applies: (c) => c.isMember, param: { label: '持续时间内萨尔贡开技能次数', def: 1 },
    build: (L, lv, n) => {
      const out = [E('aspd', Math.min(300, 12 * n), `开技能时攻速 +12 × ${n} 次（上限 300），持续 ${(5 + 0.22 * L).toFixed(1)} 秒`)];
      if (lv >= 6) {
        out.push(E('aura', 0, `流沙：每 5 秒 (5000+25×${L}) 法术伤害`,
          { flat: (5000 + 25 * L) / 5, dtype: 'arts', field: true, note: `${5000 + 25 * L} ÷ 5 秒；流沙在开技能时生成于攻击范围内，按所有敌人都站在流沙上估算；无来源环境伤害` }));
        out.push(E('aura', 0, `技能期间流沙：每秒 (1200+8×${L}) 法术伤害`,
          { flat: 1200 + 8 * L, dtype: 'arts', field: true, scope: 'skill', note: '只在技能持续期间；按所有敌人都在流沙上估算' }));
      }
      return out;
    },
  },
  维多利亚: {
    levels: [3, 6], applies: (c) => c.isMember,
    build: (L, lv, _p, c) => {
      const out: Draft[] = [];
      if (c.equipCount > 0) out.push(E('dmgMul', 1.25 + 0.008 * L, `携带装备：伤害 (125+0.8×${L})%`));
      if (lv >= 6) {
        const v = 0.4 * (c.equipCount - c.advEquipCount) + 0.8 * c.advEquipCount;
        if (v) out.push(E('atkPct', v, `每件装备攻击力 +40%（进阶 +80%）：${c.equipCount - c.advEquipCount} 件基础 + ${c.advEquipCount} 件进阶`));
      }
      return out;
    },
    note: '每 25 层获得一把随机特殊效果的维式重锤（不直接计入）',
  },
  谢拉格: {
    levels: [3, 6], applies: (c) => c.isMember, param: { label: '目标寒冷 / 冻结（1 是 0 否）', def: 0 },
    build: (L, _lv, cold) => [cold ? E('dmgMul', 1.35 + 0.01 * L, `对寒冷 / 冻结敌人伤害 (135+1×${L})%`) : E('dmgMul', 1.25, '伤害 125%')],
    note: '6 档每 25 秒寒风使敌人寒冷 (20+0.1×层数) 秒，可把参数设为 1 按对寒冷目标计算',
  },
  阿戈尔: {
    levels: [3, 6], applies: (c) => c.isMember, param: { label: '吞噬干员的基础攻击力', def: 0 },
    build: (_L, _lv, a) => (a ? [E('atkFlat', a, `吞噬身前干员，获得其基础攻击力 ${a}`)] : []),
    note: '主要加生命；吞噬身前干员时对其造成 5000 物理流失，并获得其基础攻击力和阻挡数',
  },
  叙拉古: {
    levels: [3, 6], applies: (c) => c.isMember, param: { label: '处于隐匿或离开隐匿 10 秒内（1 是 0 否）', def: 1 },
    build: (L, lv, inWindow) => {
      const out = [E('aspd', 25 + 0.8 * L, `部署后攻速 +(25+0.8×${L})，持续 ${(32 + 0.4 * L).toFixed(0)} 秒`)];
      if (lv >= 6) out.push(E('procFlat', 0.03, `每次攻击 3% 概率造成 (5000+50×${L}) 真实伤害并恐惧 3 秒`, {
        v2: 5000 + 50 * L, dtype: 'true', off: !inWindow,
        note: '只有普通伤害会判定；所有叙拉古干员共用伪随机计数：初始 0.139%，每次未触发 +0.139%，最多 720 次必定触发，平均每 33.29 次攻击触发一次 = 3.00%，与原文 3% 一致',
      }));
      return out;
    },
    note: '6 档部署后进入与 3 档等时长的隐匿；概率真伤只在隐匿中及离开隐匿后 10 秒内生效',
  },
  卡西米尔: {
    levels: [3, 6], applies: (c) => c.isMember, param: { label: '已部署干员数', def: 3 },
    build: (L, lv, n) => {
      const out = [E('atkPct', Math.min(0.2 * n, (50 + L) / 100), `每部署 1 名 +20% × ${n}（上限 ${50 + L}%）`)];
      if (lv >= 6) out.push(E('extraHit', 0.55, '开技能后或部署 30 秒内，每次攻击附带 55% 攻击力的真实伤害', { dtype: 'true', note: '真实附加伤害；附加类攻击不会再触发' }));
      return out;
    },
  },
  乌萨斯: {
    levels: [3, 6], applies: (c) => c.isMember, param: { label: '正在阻挡的敌人数（6 档）', def: 1 },
    build: (L, lv, blocked) => {
      const out = [E('atkPct', (35 + 0.75 * L) / 100, `攻击力 +(35+0.75×${L})%（层数含临时层）`)];
      if (lv >= 6) out.push(E('aura', (50 + 0.25 * L) / 100, `阻挡的每个敌人每秒受到 (50+0.25×${L})% 攻击力的法术伤害`,
        { dtype: 'arts', count: blocked, note: '受到伤害的 (15+0.05×层数)% 转为 10 秒生命流失（生存效果，不计入输出）' }));
      return out;
    },
  },
  伊比利亚: {
    levels: [3, 6], applies: (c) => c.isMember, param: { label: '传导可波及的周围敌人数（6 档）', def: 1 },
    build: (L, lv, others) => {
      const out = [E('dot', ((11 + 0.06 * L) / 100) * (lv >= 6 ? 2 : 1),
        `每次造成伤害叠 1 层，每层每秒 (11+0.06×${L})% 攻击力法术伤害${lv >= 6 ? ' ×2' : ''}，最多 10 层，10 秒`,
        { v2: 10, note: 'PRTS 注：为法术流失，不受脆弱 / 闪避 / 减伤影响；是否受法抗原文没写，这里按受法抗计算' })];
      if (lv >= 6) out.push(E('extraHit', 0.2 * 3, '每次造成伤害 20% 概率传导，对周围敌人造成 300% 攻击力法术伤害',
        { dtype: 'arts', per: 'hit', count: others, note: `期望 = 20% × 300% = 60% 攻击力 / 段，波及 ${others} 个周围敌人` }));
      return out;
    },
  },
  莱塔尼亚: {
    levels: [3, 6], applies: (c) => c.isMember,
    build: (L, lv) => {
      const out = [E('atkPct', (30 + L) / 100, `攻击力 +(30+1×${L})%`)];
      if (lv >= 6) out.push(E('aspd', 20, '6 档：在场时攻速 +20'));
      return out;
    },
    note: '召唤物「一个小节 / 一个乐部」的伤害未计入',
  },
  奥术: {
    levels: [2, 3], applies: () => true,
    build: (L, lv, _p, c) => {
      const out: Draft[] = [];
      if (c.isMember) out.push(E('extraHit', (20 + 0.4 * L) / 100, `每次造成伤害额外附加 (20+0.4×${L})% 攻击力的法术伤害`,
        { dtype: 'arts', per: 'hit', note: '法术附加伤害；附加类伤害不会再触发' }));
      if (lv >= 3) out.push(E('resIgnoreFlat', 30 + 0.05 * L, `敌人每次受到伤害法抗 −1，最多 −(30+0.05×${L})（按叠满计算）`));
      return out;
    },
    note: '3 档的法抗削减对所有干员的攻击都生效，按叠满计算；隐匿失效效果不影响数值',
  },
  坚守: {
    levels: [2, 3], applies: () => true, param: { label: '每秒受击次数（3 档反伤，仅坚守干员）', def: 1 },
    build: (L, lv, hitsPerSec, c) => {
      if (lv < 3) return [];
      const vuln = E('dmgMul', 1.4, '反伤使伤害来源 5 秒内 40% 脆弱（攻击的正是打坚守干员的敌人时才算，所有干员都吃）', { off: true });
      if (!c.isMember) return [vuln];
      return [
        E('aura', 0, `坚守干员受到伤害时对伤害来源造成 (850+10×${L}) 法术伤害（每 0.2 秒至多一次）`,
          { flat: (850 + 10 * L) * Math.min(5, hitsPerSec), dtype: 'arts', count: 1, note: `${850 + 10 * L} × min(5, 每秒受击 ${hitsPerSec})` }),
        vuln,
      ];
    },
    note: '2 档只加生命；3 档的反伤只有坚守干员会打出，但它造成的 40% 脆弱所有干员都能吃到',
  },
  精准: {
    levels: [2, 3], applies: (c) => c.isMember || c.ranged,
    build: (L, lv, _p, c) => {
      const out: Draft[] = [];
      if (c.isMember || lv >= 3) out.push(E('atkPct', (10 + 1.2 * L) / 100, `攻击力 +(10+1.2×${L})%`));
      if (lv >= 3) out.push(E('defIgnorePct', 0.3, '无视 30% 防御'), E('resIgnorePct', 0.3, '无视 30% 法抗'));
      return out;
    },
    note: '3 档时作用范围扩大到所有远程干员',
  },
  迅捷: {
    levels: [2], applies: (c) => c.isMember || true,
    build: (L, _lv, _p, c) => {
      const p = Math.min(1, (20 + 0.35 * L) / 100);
      const out: Draft[] = [];
      if (c.isMember) out.push(E('spRefund', p, `技能结束 (20+0.35×${L})% 概率回复 12 技力`, { v2: 12 }));
      if (L >= 40) out.push(E('spRefund', p, '40 层：技能结束同概率额外回复 15 技力', { v2: 15 }));
      return out;
    },
  },
  灵巧: {
    levels: [2], applies: () => true, param: { label: '非灵巧干员：在灵巧干员周围（1 是 0 否）', def: 1 },
    build: (L, _lv, near, c) => {
      if (!c.isMember && !near) return [];
      const range = L >= 40 ? '周围 8 格' : '周围 4 格';
      return [E('aspd', 10 + L, c.isMember ? `灵巧干员攻速 +(10+1×${L})` : `在灵巧干员${range}内：攻速 +(10+1×${L})`)];
    },
    note: '灵巧干员本身和其周围的干员都生效：40 层前周围 4 格，40 层起周围 8 格',
  },
  突袭: {
    levels: [2], applies: () => true,
    build: (L, _lv, _p, c) => {
      const out: Draft[] = [];
      if (c.isMember) out.push(E('atkPct', (25 + L) / 100, `再部署到敌人身边期间攻击 +(25+1×${L})%`));
      if (L >= 50) out.push(E('aspd', 50, '50 层：所有干员攻速 +50'));
      return out;
    },
  },
  独行: {
    levels: [1], applies: (c) => c.isMember,
    build: () => [E('atkPct', 0.6, '场上只有 1 名独行干员时攻击力 +60%')],
  },
  协防干员: {
    levels: [2], applies: (c) => c.isMember,
    build: (_L, _lv, _p, c) => [E('dmgMul', c.elite ? 1.4 : 1.2, `协防干员造成 ${c.elite ? 140 : 120}% 伤害`)],
  },
  绝技: {
    levels: [2, 5], applies: (c) => c.elite,
    build: (_L, lv) => {
      const out = [E('atkPct', 0.3, '2 名精锐在场：精锐干员攻击力 +30%')];
      if (lv >= 5) out.push(E('spCostMul', 0.7, '精锐干员技力消耗 −30%'));
      return out;
    },
  },
};

/* ---------- 装备 ---------- */
export interface EquipCalc {
  stackLabel?: string; maxStacks?: number;
  build: (adv: boolean, stacks: number) => Draft[];
  conditional?: boolean;
}
const ab = (a: number, b: number) => (adv: boolean) => (adv ? b : a);

export const EQUIP_CALC: Record<string, EquipCalc> = {
  维式重锤: { build: (x) => [E('atkPct', ab(0.15, 0.25)(x), '攻击力 +15%（进阶 +25%）')] },
  源石溶剂: { build: (x) => [E('atkPct', ab(0.4, 0.6)(x), '攻击力 +40%（+60%），每秒受 60 真实伤害')] },
  战栗维式重锤: { build: (x) => [E('atkPct', ab(0.2, 0.35)(x), '攻击力 +20%（+35%）')] },
  坚固维式重锤: { build: (x) => [E('atkPct', ab(0.25, 0.45)(x), '攻击力 +25%（+45%）')] },
  加速维式重锤: { build: (x) => [E('atkPct', ab(0.25, 0.45)(x), '攻击力 +25%（+45%）'), E('aspd', 30, '攻速 +30')] },
  灼燃维式重锤: {
    build: (x) => [E('atkPct', ab(0.3, 0.5)(x), '攻击力 +30%（+50%）'),
      E('element', 0.1, '造成法术伤害时附带 10% 攻击力的灼燃损伤', { off: true, note: '只对法术伤害生效' })],
  },
  电流维式重锤: { build: (x) => [E('atkPct', ab(0.3, 0.5)(x), '攻击力 +30%（+50%）；5% 概率麻痹，对麻痹目标无视 30% 防御和法抗（未计入）')] },
  阿戈尔重刃: { build: (x) => [E('atkPct', ab(0.4, 0.6)(x), '攻击力 +40%（+60%）'), E('aspd', -10, '攻速 −10')] },
  叙拉古正装: { build: (x) => [E('aspd', ab(15, 25)(x), '攻速 +15（+25）')] },
  炎国短刀: {
    stackLabel: '已开技能次数', maxStacks: 10,
    build: (x, n) => [E('atkPct', ab(0.05, 0.08)(x) * n, `每次开技能攻击力 +${x ? 8 : 5}% × ${n} 次（最多 10）`)],
  },
  灵巧涡轮手套: {
    stackLabel: '已叠层数（每秒 1 层）', maxStacks: 20,
    build: (x, n) => [E('aspd', ab(2, 3)(x) * n, `攻速 +${x ? 3 : 2} × ${n} 层（受伤清空）`)],
  },
  萨尔贡浓茶: { build: (x) => [E('spRegen', ab(0.15, 0.25)(x), '技力回复 +0.15（+0.25）/秒')] },
  精准狙击镜: { conditional: true, build: (x) => [E('dmgMul', ab(1.3, 1.5)(x), '距离超过 3 格的目标伤害 +30%（+50%）')] },
  乌萨斯呼吸器: {
    stackLabel: '叠加次数（再部署叠加）', maxStacks: 3,
    build: (x, n) => [E('atkPct', ab(0.2, 0.3)(x) * Math.max(1, n), `攻击力 +${x ? 30 : 20}% × ${Math.max(1, n)}`)],
  },
  伊比利亚骨刺刀: {
    build: (x) => [E('extraHit', 0.25 * (x ? 2 : 1), `每次造成非附加伤害时额外 ${x ? 2 : 1} 次 25% 攻击力法术伤害`, { dtype: 'arts', per: 'hit' })],
  },
  卡西米尔竞技旗: { conditional: true, build: (x) => [E('dmgMul', ab(1.35, 1.6)(x), '部署后 15 秒内造成 135%（160%）伤害')] },
  可靠怀表: { build: (x) => [E('spCostMul', ab(0.8, 0.6)(x), '技力消耗 −20%（−40%）'), E('aspd', -25, '技能期间攻速 −25', { scope: 'skill' as Scope })] },
  驱逐者警棍: { conditional: true, build: () => [E('dmgMul', 1.3, '对晕眩 / 冻结 / 恐惧的敌人伤害 +30%')] },
  动能单手弩: { build: () => [E('crit', 0.3, '30% 概率当次攻击力提升至 130%', { v2: 1.3, mode: 'scale' as const })] },
  双模机械臂: {
    build: (x) => [E('atkPct', ab(0.3, 0.5)(x), '攻击力 +30%（+50%）'), E('dmgType', 0, '物理 / 法术伤害变为弱点伤害', { dtype: 'weak' as DmgType })],
  },
  佣兵名牌: {
    stackLabel: '已激活盟约数', maxStacks: 8,
    build: (x, n) => [E('atkPct', ab(0.06, 0.12)(x) * n, `每个已激活盟约攻击力 +${x ? 12 : 6}% × ${n}`)],
  },
  瓶装烈性反应: { conditional: true, build: (x) => [E('dmgMul', ab(1.3, 1.5)(x), '对元素爆发中的敌人伤害 +30%（+50%）')] },
  天马之枪: { build: () => [E('atkPct', 0.5, '攻击力 +50%')] },
  动能加速器: {
    stackLabel: '已叠层数', maxStacks: 60,
    build: (_x, n) => [E('aspd', 2 * n, `每次攻击攻速 +2 × ${n} 层（最多 60）`)],
  },
  汲取者之心: { build: () => [E('atkPct', 0.3, '攻击力 +30%'), E('aspd', 30, '攻速 +30')] },
  汲取者之镰: { build: () => [E('atkPct', 0.3, '攻击力 +30%（转述原文为“攻击 +30”，待核实）'), E('aspd', 30, '攻速 +30')] },
  动能轰击弩: {
    stackLabel: '已叠层数', maxStacks: 60,
    build: (_x, n) => [E('crit', 0.3, '30% 概率当次攻击力提升至 130%', { v2: 1.3, mode: 'scale' as const }), E('aspd', 2 * n, `攻速 +2 × ${n} 层`)],
  },
  驱逐者防暴装备: { conditional: true, build: () => [E('dmgMul', 1.3, '对异常状态敌人伤害 +30%')] },
  天马之耀: { build: () => [E('atkPct', 0.5, '攻击力 +50%'), E('extraHit', 0.3, '攻击附带 30% 真实伤害', { dtype: 'true' as DmgType })] },
};

/* ---------- 规程特质解析 ---------- */
export function traitEffects(text: string | undefined, layers: Record<string, number>, idp: string): Effect[] {
  if (!text) return [];
  const out: Effect[] = [];
  const add = (kind: Kind, v: number, t: string, extra: Partial<Effect> = {}) =>
    out.push({ id: `${idp}:${kind}:${out.length}`, src: '规程特质', text: t, kind, v, scope: 'all', on: true, auto: true, ...extra });
  let m = text.match(/攻击力和生命上限\+(\d+)%/);
  if (m) add('atkPct', Number(m[1]) / 100, `攻击力 +${m[1]}%`);
  if (/弱点伤害/.test(text)) add('dmgType', 0, '伤害变为弱点伤害', { dtype: 'weak' });
  for (const seg of text.split(/[；\n]/)) {
    m = seg.match(/((?:【[^】]+】)+)(?:盟约)?每叠加(\d+)层，本干员(.*)/);
    if (!m) continue;
    const covs = [...m[1].matchAll(/【([^】]+)】/g)].map((x) => x[1]);
    const L = covs.reduce((s, c) => s + (layers[c] ?? 0), 0);
    const k = Math.floor(L / Number(m[2]));
    const who = `${covs.map((c) => `${c} ${layers[c] ?? 0}`).join(' + ')} 层 ÷ ${m[2]} = ${k}`;
    const rest = m[3];
    let r = rest.match(/攻击力\+(\d+)%/);
    if (r) add('atkPct', (k * Number(r[1])) / 100, `${who}；攻击力 +${r[1]}% × ${k}`);
    r = rest.match(/攻击速度\+(\d+)/);
    if (r) add('aspd', k * Number(r[1]), `${who}；攻速 +${r[1]} × ${k}`);
    r = rest.match(/技力自然回复速度\+([\d.]+)\/秒/);
    if (r) add('spRegen', k * Number(r[1]), `${who}；技力回复 +${r[1]} × ${k}`);
    r = rest.match(/基础攻击力\+(\d+)/);
    if (r) add('atkFlat', k * Number(r[1]), `${who}；基础攻击 +${r[1]} × ${k}（部署后 100 秒内）`);
  }
  return out;
}

export const newCustom = (n: number): Effect => ({
  id: `custom:${Date.now()}:${n}`, src: '自定义', text: '', kind: 'atkPct', v: 0, scope: 'all', on: true,
});

/* ---------- 汇总 ---------- */
export interface RawGroup { src: string; desc: string; raw: [string, number | string][] }
export interface Assembled {
  form: CalcForm;
  module?: CalcModule;
  talents: CalcTalent[];
  skill?: CalcSkill;
  effects: Effect[];
  raws: RawGroup[];
  dtype: { normal: DmgType; skill: DmgType };
  covNotes: string[];
}

export function assemble(
  op: CalcOp, st: CalcState, opCovenants: string[], guideTrait: [string, string?] | undefined,
): Assembled {
  const form = op.forms[st.form] ?? op.forms.elite;
  const module = form.modules.find((m) => m.id === st.module);
  const talents = form.talents.map((t) =>
    module?.talent && module.talent.index === t.index ? { ...module.talent, name: `${module.talent.name}（模组强化）` } : t);
  const skill = form.skills.find((s) => s.no === st.skill);
  const effects: Effect[] = [];
  const raws: RawGroup[] = [];
  const iv = form.attr.interval;
  const blk = form.attr.block;

  const fromDraft = ({ off, ...d }: Draft, src: string, id: string): Effect => ({ id, src, on: !off, scope: d.scope ?? 'all', ...d });

  // 职业特性：同时攻击阻挡的所有敌人
  {
    const p = parseBB({}, form.trait.desc, `特性`, 'all', 'trait', iv, false, blk);
    effects.push(...p.effects);
  }

  if (st.simBonus) effects.push({ id: 'sim', src: '模拟作战属性加成', text: `攻击力 +${st.simBonus}%`, kind: 'atkPct', v: st.simBonus / 100, scope: 'all', on: true });

  if (module) {
    const a = module.attr;
    if (typeof a.atk === 'number') effects.push({ id: 'mod:atk', src: `模组 ${module.type}`, text: `攻击力 +${a.atk}`, kind: 'atkFlat', v: a.atk, scope: 'all', on: true, auto: true });
    if (typeof a.attack_speed === 'number') effects.push({ id: 'mod:aspd', src: `模组 ${module.type}`, text: `攻速 +${a.attack_speed}`, kind: 'aspd', v: a.attack_speed, scope: 'all', on: true, auto: true });
    if (module.trait) {
      const p = parseBB(module.trait.bb, module.trait.desc, `模组特性 ${module.type}`, 'all', 'modtrait', iv, true, blk);
      effects.push(...p.effects);
      if (p.raw.length) raws.push({ src: `模组特性 ${module.type}`, desc: module.trait.desc, raw: p.raw });
    }
  }

  talents.forEach((t) => {
    const p = parseBB(t.bb, t.desc, `天赋·${t.name}`, 'all', `talent:${t.index}`, iv, true, blk);
    effects.push(...p.effects);
    if (p.raw.length) raws.push({ src: `天赋·${t.name}`, desc: t.desc, raw: p.raw });
  });

  if (skill) {
    const p = parseBB(skill.bb, skill.desc, `技能·${skill.name}`, 'skill', `skill:${skill.no}`, iv, false, blk);
    const ov = SKILL_OVERRIDES[skill.id];
    if (ov?.drop) p.effects.splice(0, p.effects.length, ...p.effects.filter((e) => !ov.drop!.includes(e.kind)));
    effects.push(...p.effects);
    ov?.effects?.forEach((d, i) => effects.push(fromDraft(d, `技能·${skill.name}`, `skillov:${skill.no}:${i}`)));
    if (p.raw.length) raws.push({ src: `技能·${skill.name}`, desc: skill.desc, raw: p.raw });
  }

  const layers = Object.fromEntries(Object.entries(st.covs).map(([k, v]) => [k, v.level > 0 ? v.layers : 0]));
  const gt = guideTrait ? (st.form !== 'normal' ? guideTrait[1] ?? guideTrait[0] : guideTrait[0]) : undefined;
  effects.push(...traitEffects(gt, layers, 'gtrait'));

  const covNotes: string[] = [];
  const ctx: CovCtx = {
    isMember: false, ranged: op.position === 'RANGED', elite: st.form !== 'normal',
    equipCount: st.equips.length, advEquipCount: st.equips.filter((e) => e.adv).length,
  };
  for (const [name, cs] of Object.entries(st.covs)) {
    if (cs.level <= 0) continue;
    const def = COV_CALC[name];
    if (!def) { covNotes.push(`${name}：没有直接的伤害加成，未计入`); continue; }
    const c = { ...ctx, isMember: cs.member ?? opCovenants.includes(name) };
    if (!def.applies(c)) { covNotes.push(`${name}：此干员不受影响`); continue; }
    def.build(cs.layers, cs.level, cs.param, c).forEach((d, i) =>
      effects.push(fromDraft(d, `盟约·${name}(${cs.level})`, `cov:${name}:${i}`)));
    if (def.note) covNotes.push(`${name}：${def.note}`);
  }

  st.equips.forEach((eq, i) => {
    const def = EQUIP_CALC[eq.name];
    if (!def) return;
    def.build(eq.adv, eq.stacks).forEach((d, j) => {
      const e = fromDraft(d, `装备·${eq.name}${eq.adv ? '(进阶)' : ''}`, `equip:${i}:${eq.name}:${j}`);
      if (def.conditional) e.on = false;
      effects.push(e);
    });
  });

  effects.push(...st.customs);
  for (const e of effects) if (st.toggles[e.id] !== undefined) e.on = st.toggles[e.id];

  const dt = defaultDtype(op, form, skill?.desc, [...talents.map((t) => t.desc), module?.trait?.desc ?? '']);
  return {
    form, module, talents, skill, effects, raws, covNotes,
    dtype: { normal: st.dtypeOverride.normal || dt.normal, skill: st.dtypeOverride.skill || dt.skill },
  };
}

/* ---------- 技能特例：数据字段表达不了的机制 ----------
 * 只在描述和字段对不上、通用规则算错时才加；每条都要写清依据。 */
export const SKILL_OVERRIDES: Record<string, { dur?: number; note?: string; drop?: Kind[]; effects?: Draft[] }> = {
  // 赤刃明霄陈 2 技能：开启时连斩 10 次、每次 430% 法术伤害，按一次性爆发算（技能一击 = 10 段 × 430%）；
  // 之后“攻击力 +260%”（字段 chen3_s2[respawn_buff].atk）的持续时间数据里没有，不计入，列在“未自动计入的字段”里
  skchr_chen3_2: {
    dur: 0,
    note: '连斩 10 次按一次性爆发计算（每次 430%）；斩击后的攻击力 +260% 持续时间数据未给出，未计入（可用“自定义加成”补）',
    effects: [{ kind: 'hits', v: 10, text: '开启时连斩 10 次', scope: 'skill' }],
  },
};

/** 技能的实际持续时间：数据里 -1 既可能是“无限”，也可能是充能 / 一次性技能 */
export function skillDuration(sk: CalcSkill): { dur: number; note: string } {
  const ov = SKILL_OVERRIDES[sk.id];
  if (ov?.dur !== undefined) return { dur: ov.dur, note: ov.note ?? '' };
  if (sk.duration > 0) return { dur: sk.duration, note: `数据：持续 ${sk.duration} 秒` };
  if (sk.duration === 0) return { dur: 0, note: '数据：瞬发 / 下次攻击' };
  if (/持续时间无限/.test(sk.desc)) return { dur: -1, note: '描述写明持续时间无限' };
  if (String(sk.durationType) === 'AMMO') return { dur: 0, note: '弹药类技能按次数结束，请按打完弹药的实际时间填写' };
  return { dur: 0, note: '数据为 -1 且描述没写“无限”，按一次性 / 下次攻击计算；有持续效果请手动填写' };
}
