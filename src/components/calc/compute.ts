import { OPERATORS } from '@/data/operators';
import { TRAITS } from '@/data/traits';
import { COVENANTS } from '@/data/covenants';
import { calculate } from '@/lib/calc';
import { assemble, skillDuration, type CalcOp, type CalcState } from '@/lib/calcEffects';

/** 干员本身的盟约：名单内取 operators.ts；自选干员取按阵营分配的核心盟约（无匹配则协防干员） */
export const ownCovs = (op: Pick<CalcOp, 'name' | 'covenants'>) => op.covenants ?? OPERATORS[op.name]?.covenants ?? [];

/** 干员默认所属盟约；调和干员享受所有已激活的核心盟约 */
export function memberCovs(op: Pick<CalcOp, 'name' | 'covenants'>) {
  const own = ownCovs(op);
  return own.includes('调和') ? [...own, ...COVENANTS.filter((c) => c.kind === 'core').map((c) => c.name)] : own;
}

/** 一次完整计算：整理效果 → 引擎。自选干员没有规程特质 */
export function compute(op: CalcOp, st: CalcState) {
  const a = assemble(op, st, memberCovs(op), op.pick ? undefined : TRAITS[op.name]);
  const sk = a.skill;
  const auto = sk ? skillDuration(sk) : undefined;
  const dur = st.skillDur ?? auto?.dur ?? 0;
  const r = calculate({
    base: { atk: a.form.attr.atk, interval: a.form.attr.interval, aspd: a.form.attr.aspd },
    dtype: a.dtype,
    enemy: st.enemy,
    effects: a.effects,
    skill: sk && { name: sk.name, spType: String(sk.spType), spCost: sk.spCost, initSp: sk.initSp, duration: dur },
    hitsTakenPerSec: st.hitsTakenPerSec,
    fightTime: st.fightTime,
  });
  return { a, r, auto, dur };
}
