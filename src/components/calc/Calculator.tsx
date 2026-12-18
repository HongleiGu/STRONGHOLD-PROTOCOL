'use client';

import { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { Avatar, CovIcon, ItemIcon } from '@/components/bits';
import { TRAITS } from '@/data/traits';
import { COVENANTS } from '@/data/covenants';
import { findItem } from '@/data/items';
import { BOSSES, HP_LEVELS, HP_LEVEL_LABEL, LEADER_NOTES, bossHp, findBoss } from '@/data/bosses';
import { compute, memberCovs, ownCovs } from './compute';
import { Sensitivity } from './Sensitivity';
import {
  type calculate, fmt, DTYPE_LABEL, KIND_LABEL, type DmgType, type Effect, type Kind, type Scope, type Step,
} from '@/lib/calc';
import {
  COV_CALC, EQUIP_CALC, newCustom, PROFESSION_LABEL,
  type CalcData, type CalcOp, type CalcState, type CovSetting, type EnemySetting, type FormKey,
} from '@/lib/calcEffects';

const STORE = 'weishu-calc';
/** 常见的别名 / 错字 → 游戏内名字 */
const SEARCH_ALIAS: Record<string, string> = { 赤刀明霄陈: '赤刃明霄陈', 明霄陈: '赤刃明霄陈', 莫菲斯: '莫菲丝', 大丑: '暴躁铁皮' };
const DEFAULT_OP = '暴躁铁皮';

const ENEMY_PRESETS = [
  { label: '木桩', def: 0, res: 0 },
  { label: '轻甲', def: 200, res: 10 },
  { label: '中甲', def: 500, res: 20 },
  { label: '重甲', def: 1000, res: 0 },
  { label: '高法抗', def: 300, res: 50 },
];

const SCOPE_LABEL: Record<Scope, string> = { all: '全程', normal: '仅普攻', skill: '仅技能期间' };

/** 自定义效果的输入单位 */
const UNIT: Record<Kind, 'pct' | 'mul' | 'num'> = {
  atkPct: 'pct', atkFlat: 'num', atkMul: 'mul', aspd: 'num', intervalAdd: 'num', intervalMul: 'mul',
  scale: 'mul', dmgMul: 'mul', hits: 'num', targets: 'num', defIgnorePct: 'pct', defIgnoreFlat: 'num',
  resIgnorePct: 'pct', resIgnoreFlat: 'num', crit: 'pct', extraHit: 'pct', procFlat: 'pct', dot: 'pct',
  spRegen: 'num', spCostMul: 'mul', spRefund: 'pct', dmgType: 'num', aura: 'pct', element: 'pct',
};
const CUSTOM_KINDS: Kind[] = ['atkPct', 'atkFlat', 'atkMul', 'aspd', 'intervalAdd', 'scale', 'dmgMul', 'hits', 'targets',
  'defIgnorePct', 'defIgnoreFlat', 'resIgnorePct', 'resIgnoreFlat', 'crit', 'extraHit', 'spRegen', 'spCostMul'];

function valueText(e: Effect) {
  const u = UNIT[e.kind];
  switch (e.kind) {
    case 'crit': return `${fmt(e.v * 100)}% → ${e.mode === 'atk' ? `攻击 +${fmt((e.v2 ?? 0) * 100)}%` : `×${fmt(e.v2 ?? 1, 2)}`}`;
    case 'procFlat': return `${fmt(e.v * 100)}% × ${fmt(e.v2 ?? 0, 0)}`;
    case 'spRefund': return `${fmt(e.v * 100)}% × ${e.v2 ?? 0} 技力`;
    case 'extraHit': return `${fmt(e.v * 100)}% ${DTYPE_LABEL[e.dtype ?? 'arts']} / ${e.per === 'hit' ? '段' : '次'}${e.count !== undefined ? ` × ${e.count} 敌` : ''}`;
    case 'dmgType': return DTYPE_LABEL[e.dtype ?? 'phys'];
    case 'dot': return `${fmt(e.v * 100, 2)}%/层/秒`;
    case 'aura': return `${e.flat !== undefined ? `${fmt(e.flat, 0)}/秒` : `${fmt(e.v * 100, 1)}% 攻击/秒`}${e.count !== undefined ? ` × ${e.count} 敌` : ''}`;
    case 'element': return `${fmt(e.v * 100)}% 攻击 / 次`;
  }
  if (u === 'pct') return `${e.v >= 0 ? '+' : ''}${fmt(e.v * 100)}%`;
  if (u === 'mul') return `×${fmt(e.v, 3)}`;
  return `${e.v >= 0 && e.kind !== 'targets' && e.kind !== 'hits' ? '+' : ''}${fmt(e.v, 3)}`;
}

function initialCovs(op: CalcOp | undefined, prev: Record<string, CovSetting> = {}) {
  const out: Record<string, CovSetting> = {};
  for (const c of op ? ownCovs(op) : []) {
    out[c] = prev[c] ?? { level: 0, layers: 0, param: COV_CALC[c]?.param?.def ?? 0 };
  }
  // 保留玩家手动加的盟约
  for (const [c, v] of Object.entries(prev)) if (!out[c] && v.level > 0) out[c] = v;
  return out;
}

function stateFor(op: CalcOp | undefined, prev?: Partial<CalcState>): CalcState {
  const want = prev?.form ?? 'elite';
  const form: FormKey = op?.forms[want] ? want : 'elite';
  const f = op?.forms[form];
  return {
    op: op?.name ?? '',
    form,
    skill: f?.skills.at(-1)?.no ?? 0,
    module: f?.modules[0]?.id ?? '',
    enemy: prev?.enemy ?? { def: 300, res: 20, count: 1 },
    covs: initialCovs(op, prev?.covs),
    equips: prev?.equips ?? [],
    simBonus: prev?.simBonus ?? 0,
    customs: prev?.customs ?? [],
    toggles: {},
    dtypeOverride: { normal: '', skill: '' },
    fightTime: prev?.fightTime ?? 60,
    hitsTakenPerSec: prev?.hitsTakenPerSec ?? 1,
  };
}

export function Calculator() {
  const params = useSearchParams();
  const [data, setData] = useState<CalcData | null>(null);
  const [err, setErr] = useState('');
  const [st, setSt] = useState<CalcState | null>(null);

  useEffect(() => {
    fetch('/data/calc-ops.json')
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error(`HTTP ${r.status}`))))
      .then((d: CalcData) => {
        setData(d);
        const want = params.get('op');
        let saved: CalcState | null = null;
        try { saved = JSON.parse(localStorage.getItem(STORE) ?? 'null'); } catch { /* 忽略 */ }
        if (want && d.ops[want]) setSt(stateFor(d.ops[want], saved ?? undefined));
        else if (saved && d.ops[saved.op]) setSt({ ...stateFor(d.ops[saved.op]), ...saved });
        else setSt(stateFor(d.ops[DEFAULT_OP]));
      })
      .catch((e) => setErr(String(e)));
  }, [params]);

  useEffect(() => { if (st) localStorage.setItem(STORE, JSON.stringify(st)); }, [st]);

  const op = st && data ? data.ops[st.op] : undefined;

  const view = useMemo(() => (op && st ? compute(op, st) : null), [op, st]);

  if (err) return <p className="empty">计算数据加载失败：{err}</p>;
  if (!data || !st || !op || !view) return <p className="empty">加载干员数据…</p>;

  const set = (p: Partial<CalcState>) => setSt({ ...st, ...p });
  const { a, r, auto, dur } = view;
  const form = a.form;
  const names = Object.values(data.ops).sort((x, y) => x.tier - y.tier).map((o) => o.name);
  const roster = names.filter((n) => !data.ops[n].pick);
  const picks = names.filter((n) => data.ops[n].pick).sort((x, y) =>
    (data.ops[x].covenants?.[0] ?? '').localeCompare(data.ops[y].covenants?.[0] ?? '', 'zh') || x.localeCompare(y, 'zh'));

  const pickOp = (name: string) => { if (data.ops[name]) setSt(stateFor(data.ops[name], st)); };
  const setForm = (f: FormKey) => {
    const ff = op.forms[f];
    if (!ff) return;
    set({
      form: f, toggles: {}, skillDur: null,
      skill: ff.skills.some((s) => s.no === st.skill) ? st.skill : ff.skills.at(-1)?.no ?? 0,
      module: ff.modules.some((m) => m.id === st.module) ? st.module : ff.modules[0]?.id ?? '',
    });
  };
  const setCov = (c: string, p: Partial<CovSetting>) => set({ covs: { ...st.covs, [c]: { ...st.covs[c], ...p } } });
  const toggle = (e: Effect) => {
    if (e.src === '自定义') set({ customs: st.customs.map((c) => (c.id === e.id ? { ...c, on: !c.on } : c)) });
    else set({ toggles: { ...st.toggles, [e.id]: !e.on } });
  };
  const opCovs = ownCovs(op);
  const defMembers = memberCovs(op);
  const otherCovs = COVENANTS.map((c) => c.name).filter((c) => !st.covs[c]);
  const gt = op.pick ? undefined : TRAITS[op.name];
  const skillType = a.skill ? String(a.skill.spType) : '';

  return (
    <div className="calc">
      <header className="calc-head">
        <h1 className="page-title">伤害计算器</h1>
        <p className="page-sub">
          按「卫戍协议·规程」的养成状态计算干员的攻击、DPS 和技能循环；概率效果给出期望值，所有数字都列出计算过程，方便对照核实。
        </p>
      </header>

      <div className="calc-grid">
        {/* ---------------- 设置 ---------------- */}
        <aside className="calc-side">
          <section className="calc-box">
            <h3>干员</h3>
            <div className="calc-op">
              <Avatar name={op.name} tier={op.tier} size="lg" />
              <div>
                <select className="input calc-op-select" value={op.name} onChange={(e) => pickOp(e.target.value)} title="选择干员">
                  {[1, 2, 3, 4, 5, 6].map((t) => (
                    <optgroup key={t} label={`${['', 'Ⅰ', 'Ⅱ', 'Ⅲ', 'Ⅳ', 'Ⅴ', 'Ⅵ'][t]} 阶`}>
                      {roster.filter((n) => data.ops[n].tier === t).map((n) => <option key={n} value={n}>{n}</option>)}
                    </optgroup>
                  ))}
                  <optgroup label={`自选编队 · 名单外的自持 6★（${picks.length} 名）`}>
                    {picks.map((n) => <option key={n} value={n}>{n}（{data.ops[n].covenants?.join('/')}）</option>)}
                  </optgroup>
                </select>
                <input className="input calc-op-search" list="calc-ops" placeholder={`🔍 搜索干员（名单 ${roster.length} 名 + 自选 ${picks.length} 名）`} key={`s-${op.name}`}
                  onChange={(e) => { const v = SEARCH_ALIAS[e.target.value.trim()] ?? e.target.value.trim(); if (data.ops[v]) pickOp(v); }} />
                <datalist id="calc-ops">{names.map((n) => <option key={n} value={n}>{data.ops[n].pick ? `自选 · ${data.ops[n].covenants?.join('/')}` : `${['', 'Ⅰ', 'Ⅱ', 'Ⅲ', 'Ⅳ', 'Ⅴ', 'Ⅵ'][data.ops[n].tier]} 阶`}</option>)}</datalist>
                <div className="calc-meta">
                  {op.pick ? '自选编队（Ⅴ / Ⅵ 阶）' : `${['', 'Ⅰ', 'Ⅱ', 'Ⅲ', 'Ⅳ', 'Ⅴ', 'Ⅵ'][op.tier]} 阶`} · {op.rarity}★ {PROFESSION_LABEL[op.profession] ?? op.profession}
                  {opCovs.length > 0 && <> · {opCovs.join(' / ')}</>}
                </div>
              </div>
            </div>
            <div className="seg">
              {(op.pick ? (['normal', 'elite5', 'elite'] as const) : (['normal', 'elite'] as const)).map((f) => (
                <button key={f} className={`btn ${st.form === f ? "on" : ""}`} onClick={() => setForm(f)}>
                  {f === 'normal' ? '普通' : op.pick ? (f === 'elite5' ? '精锐 · Ⅴ阶' : '精锐 · Ⅵ阶') : '精锐'}
                </button>
              ))}
            </div>
            {op.pick && (
              <p className="calc-hint calc-pick-note">
                自选干员：模拟开始时从自己持有的 6★ 里选，Ⅴ、Ⅵ 阶各 0–2 名（共至多 4 名）；按实际阵营分配核心盟约
                （{op.covenants?.join('/')}），没有对应盟约的分到协防干员；<b>没有任何规程特质</b>。
                PRTS 没写自选干员的养成状态，这里按所在阶的配置计算（Ⅴ阶模组 1 级、Ⅵ阶模组 3 级）。
              </p>
            )}
            <p className="calc-hint">
              精英{form.phase} Lv.{form.level} · 技能等级 {form.skillLevel}{form.moduleStage ? ` · 模组 ${form.moduleStage} 级` : ''} · 信赖 0%
              {form.note && <><br />{form.note}</>}
            </p>
            <label className="calc-field">技能
              <select value={st.skill} onChange={(e) => set({ skill: Number(e.target.value), toggles: {}, skillDur: null })}>
                <option value={0}>不开技能（只算普攻）</option>
                {form.skills.map((s) => <option key={s.no} value={s.no}>{s.no} 技能 · {s.name}</option>)}
              </select>
            </label>
            {a.skill && auto && (
              <label className="calc-field">技能持续时间（秒；0 = 一次性 / 下次攻击，-1 = 无限）
                <input className="input" type="number" step="any" value={dur}
                  onChange={(e) => set({ skillDur: e.target.value === '' ? null : Number(e.target.value) })} />
                <span className="calc-hint">
                  {st.skillDur == null
                    ? `自动：${auto.note}`
                    : <>已手动修改 · <button className="link-btn" onClick={() => set({ skillDur: null })}>恢复自动（{auto.dur}）</button></>}
                </span>
              </label>
            )}
            {form.modules.length > 0 && (
              <label className="calc-field">模组
                <select value={st.module} onChange={(e) => set({ module: e.target.value, toggles: {} })}>
                  <option value="">不装备模组</option>
                  {form.modules.map((m) => <option key={m.id} value={m.id}>{m.type} · {m.name}（{m.stage} 级）</option>)}
                </select>
              </label>
            )}
          </section>

          <section className="calc-box">
            <h3>敌人</h3>
            <BossPicker enemy={st.enemy} onChange={(enemy) => set({ enemy })} />
            <div className="calc-presets">
              {ENEMY_PRESETS.map((p) => (
                <button key={p.label} className="btn small" onClick={() => set({ enemy: { count: st.enemy.count, def: p.def, res: p.res } })}>
                  {p.label} {p.def}/{p.res}
                </button>
              ))}
            </div>
            <div className="calc-row3">
              <label className="calc-field">防御<input className="input" type="number" min={0} value={st.enemy.def} onChange={(e) => set({ enemy: { ...st.enemy, def: Number(e.target.value) } })} /></label>
              <label className="calc-field">法抗<input className="input" type="number" min={0} max={100} value={st.enemy.res} onChange={(e) => set({ enemy: { ...st.enemy, res: Number(e.target.value) } })} /></label>
              <label className="calc-field">数量<input className="input" type="number" min={1} value={st.enemy.count} onChange={(e) => set({ enemy: { ...st.enemy, count: Math.max(1, Number(e.target.value)) } })} /></label>
            </div>
            <div className="calc-row3">
              <label className="calc-field">受物理伤害 ×<input className="input" type="number" step="0.05" min={0} value={st.enemy.physTaken ?? 1} onChange={(e) => set({ enemy: { ...st.enemy, physTaken: Number(e.target.value) } })} /></label>
              <label className="calc-field">受法术伤害 ×<input className="input" type="number" step="0.05" min={0} value={st.enemy.artsTaken ?? 1} onChange={(e) => set({ enemy: { ...st.enemy, artsTaken: Number(e.target.value) } })} /></label>
              <label className="calc-field">生命值<input className="input" type="number" min={0} value={st.enemy.hp ?? ''} placeholder="不填" onChange={(e) => set({ enemy: { ...st.enemy, hp: e.target.value ? Number(e.target.value) : undefined } })} /></label>
            </div>
            <p className="calc-hint">数量只影响能同时打多个目标的技能 / 特性，DPS 为所有目标合计。承伤倍率用于减伤 / 闪避阶段（真实伤害不受影响）；填了生命值会算击杀用时。</p>
          </section>

          <section className="calc-box">
            <h3>盟约</h3>
            {Object.entries(st.covs).map(([c, cs]) => {
              const def = COV_CALC[c];
              return (
                <div key={c} className="calc-cov">
                  <div className="calc-cov-head">
                    <CovIcon name={c} /> <b>{c}</b>
                    {!defMembers.includes(c) && <span className="calc-tag">非本干员盟约</span>}
                    {opCovs.includes('调和') && !opCovs.includes(c) && defMembers.includes(c) && <span className="calc-tag">调和</span>}
                    {!opCovs.includes(c) && (
                      <button className="link-btn" onClick={() => { const { [c]: _, ...rest } = st.covs; set({ covs: rest }); }}>移除</button>
                    )}
                  </div>
                  {def && (
                    <label className="calc-check calc-member" title="调和、变形同构体、随身身份牌等可以让干员算作其他盟约的成员">
                      <input type="checkbox" checked={cs.member ?? defMembers.includes(c)}
                        onChange={(e) => setCov(c, { member: e.target.checked === defMembers.includes(c) ? undefined : e.target.checked })} />
                      算作本盟约干员{cs.member !== undefined && <em>（手动）</em>}
                    </label>
                  )}
                  {def ? (
                    <div className="calc-row3">
                      <label className="calc-field">激活档
                        <select value={cs.level} onChange={(e) => setCov(c, { level: Number(e.target.value) })}>
                          <option value={0}>未激活</option>
                          {def.levels.map((l) => <option key={l} value={l}>{l} 档</option>)}
                        </select>
                      </label>
                      <label className="calc-field">层数<input className="input" type="number" min={0} value={cs.layers} onChange={(e) => setCov(c, { layers: Number(e.target.value) })} /></label>
                      {def.param && (
                        <label className="calc-field" title={def.param.label}>{def.param.label}
                          <input className="input" type="number" min={0} value={cs.param} onChange={(e) => setCov(c, { param: Number(e.target.value) })} />
                        </label>
                      )}
                    </div>
                  ) : (
                    <div className="calc-row3">
                      <label className="calc-field">层数（供特质计算）<input className="input" type="number" min={0} value={cs.layers} onChange={(e) => setCov(c, { layers: Number(e.target.value), level: Number(e.target.value) > 0 ? 1 : 0 })} /></label>
                      <span className="calc-hint">这个盟约没有直接的输出加成</span>
                    </div>
                  )}
                </div>
              );
            })}
            {otherCovs.length > 0 && (
              <select className="input" value="" onChange={(e) => e.target.value && set({ covs: { ...st.covs, [e.target.value]: { level: COV_CALC[e.target.value]?.levels[0] ?? 1, layers: 0, param: COV_CALC[e.target.value]?.param?.def ?? 0 } } })}>
                <option value="">＋ 添加其他盟约（如精准 3 档对所有远程生效）</option>
                {otherCovs.map((c) => <option key={c} value={c}>{c}</option>)}
              </select>
            )}
            <p className="calc-hint">特质里“【某盟约】每叠加 N 层”的加成也按这里填的层数计算。</p>
          </section>

          <section className="calc-box">
            <h3>装备</h3>
            {st.equips.map((eq, i) => {
              const def = EQUIP_CALC[eq.name];
              const upd = (p: Partial<typeof eq>) => set({ equips: st.equips.map((x, j) => (j === i ? { ...x, ...p } : x)) });
              return (
                <div key={i} className="calc-equip">
                  <ItemIcon name={eq.name} tier={findItem(eq.name)?.tier} />
                  <b>{eq.name}</b>
                  <label className="calc-check"><input type="checkbox" checked={eq.adv} onChange={(e) => upd({ adv: e.target.checked })} />进阶</label>
                  {def?.stackLabel && (
                    <label className="calc-check" title={def.stackLabel}>{def.stackLabel}
                      <input className="input xs" type="number" min={0} max={def.maxStacks} value={eq.stacks} onChange={(e) => upd({ stacks: Math.min(def.maxStacks ?? 99, Number(e.target.value)) })} />
                    </label>
                  )}
                  <button className="link-btn" onClick={() => set({ equips: st.equips.filter((_, j) => j !== i) })}>移除</button>
                </div>
              );
            })}
            <select className="input" value="" onChange={(e) => {
              const name = e.target.value;
              if (name) set({ equips: [...st.equips, { name, adv: false, stacks: EQUIP_CALC[name].maxStacks ?? 1 }] });
            }}>
              <option value="">＋ 添加装备</option>
              {Object.keys(EQUIP_CALC).map((n) => <option key={n} value={n}>{['', 'Ⅰ', 'Ⅱ', 'Ⅲ', 'Ⅳ', 'Ⅴ', 'Ⅵ'][findItem(n)?.tier ?? 0]} {n}</option>)}
            </select>
            <p className="calc-hint">只列出影响输出的装备；带条件的（狙击镜、竞技旗等）默认不计入，可在右侧勾选。</p>
          </section>

          <section className="calc-box">
            <h3>其他</h3>
            <label className="calc-field">模拟作战属性加成（按自己账号的实际练度）
              <select value={st.simBonus} onChange={(e) => set({ simBonus: Number(e.target.value) })}>
                <option value={0}>无</option><option value={5}>攻击力 +5%</option><option value={10}>攻击力 +10%</option>
              </select>
            </label>
            <div className="calc-row3">
              <label className="calc-field">战斗时长（秒）<input className="input" type="number" min={1} value={st.fightTime} onChange={(e) => set({ fightTime: Math.max(1, Number(e.target.value)) })} /></label>
              {skillType === 'INCREASE_WHEN_TAKEN_DAMAGE' && (
                <label className="calc-field">每秒受击次数<input className="input" type="number" min={0.1} step={0.1} value={st.hitsTakenPerSec} onChange={(e) => set({ hitsTakenPerSec: Number(e.target.value) })} /></label>
              )}
            </div>
            <div className="calc-row3">
              {(['normal', 'skill'] as const).map((k) => (
                <label key={k} className="calc-field">{k === 'normal' ? '普攻' : '技能'}伤害类型
                  <select value={st.dtypeOverride[k]} onChange={(e) => set({ dtypeOverride: { ...st.dtypeOverride, [k]: e.target.value as DmgType | '' } })}>
                    <option value="">自动（{DTYPE_LABEL[a.dtype[k]]}）</option>
                    {(Object.keys(DTYPE_LABEL) as DmgType[]).map((t) => <option key={t} value={t}>{DTYPE_LABEL[t]}</option>)}
                  </select>
                </label>
              ))}
            </div>
          </section>

          <section className="calc-box">
            <h3>自定义加成</h3>
            <p className="calc-hint">没被自动识别的效果（光环、队友 buff、条件天赋等）在这里手动加。百分比直接填数字，如 25 表示 25%。</p>
            {st.customs.map((c, i) => {
              const u = UNIT[c.kind];
              const upd = (p: Partial<Effect>) => set({ customs: st.customs.map((x, j) => (j === i ? { ...x, ...p } : x)) });
              return (
                <div key={c.id} className="calc-custom">
                  <input className="input" placeholder="名称（如：夜莺光环）" value={c.text} onChange={(e) => upd({ text: e.target.value })} />
                  <select value={c.kind} onChange={(e) => upd({ kind: e.target.value as Kind, v: 0, v2: e.target.value === 'crit' ? 1.5 : undefined, mode: 'scale', dtype: e.target.value === 'extraHit' ? 'arts' : undefined })}>
                    {CUSTOM_KINDS.map((k) => <option key={k} value={k}>{KIND_LABEL[k]}</option>)}
                  </select>
                  <input className="input xs" type="number" step="any" value={u === 'pct' ? +(c.v * 100).toFixed(4) : c.v}
                    onChange={(e) => upd({ v: u === 'pct' ? Number(e.target.value) / 100 : Number(e.target.value) })} />
                  {u === 'pct' && <span>%</span>}
                  {c.kind === 'crit' && <>
                    <span>倍率</span>
                    <input className="input xs" type="number" step="any" value={c.v2 ?? 1} onChange={(e) => upd({ v2: Number(e.target.value) })} />
                  </>}
                  {c.kind === 'extraHit' && (
                    <select value={c.dtype} onChange={(e) => upd({ dtype: e.target.value as DmgType })}>
                      {(['phys', 'arts', 'true'] as DmgType[]).map((t) => <option key={t} value={t}>{DTYPE_LABEL[t]}</option>)}
                    </select>
                  )}
                  <select value={c.scope} onChange={(e) => upd({ scope: e.target.value as Scope })}>
                    {(Object.keys(SCOPE_LABEL) as Scope[]).map((s) => <option key={s} value={s}>{SCOPE_LABEL[s]}</option>)}
                  </select>
                  <button className="link-btn" onClick={() => set({ customs: st.customs.filter((_, j) => j !== i) })}>删除</button>
                </div>
              );
            })}
            <button className="btn small" onClick={() => set({ customs: [...st.customs, newCustom(st.customs.length)] })}>＋ 添加一条</button>
          </section>

          <button className="btn" onClick={() => setSt(stateFor(op))}>重置全部设置</button>
        </aside>

        {/* ---------------- 结果 ---------------- */}
        <div className="calc-main">
          <div className="calc-stats">
            <Stat label="生命" v={form.attr.hp} />
            <Stat label="攻击" v={form.attr.atk} />
            <Stat label="防御" v={form.attr.def} />
            <Stat label="法抗" v={form.attr.res} />
            <Stat label="攻击间隔" v={`${form.attr.interval}s`} />
            <Stat label="阻挡" v={form.attr.block} />
            <Stat label="部署费用" v={form.attr.cost} />
          </div>

          <div className="calc-kpis">
            <Kpi label={r.normal.dtype === 'heal' ? '普攻 HPS' : '普攻 DPS'} v={r.normal.dps} />
            {r.skill && <Kpi label="技能期间 DPS" v={r.skill.dps} accent />}
            {r.cycle && <Kpi label="循环平均 DPS" v={r.cycle.avgDps} />}
            {r.cycle && Number.isFinite(r.cycle.skillTotal) && r.cycle.skillTotal > 0 && <Kpi label="一次技能总伤" v={r.cycle.skillTotal} d={0} />}
            {r.cycle && <Kpi label={`${st.fightTime} 秒总伤害`} v={r.cycle.fightTotal} d={0} />}
            {!r.cycle && <Kpi label={`${st.fightTime} 秒总伤害`} v={r.normal.dps * st.fightTime} d={0} />}
            {st.enemy.hp ? <KillKpi r={r} hp={st.enemy.hp} T={st.fightTime} name={st.enemy.boss} /> : null}
          </div>
          {r.cycle && <Timeline cycle={r.cycle} T={st.fightTime} />}

          <Breakdown r={r} T={st.fightTime} hasSkill={!!a.skill} />

          <Sensitivity op={op} st={st} />

          <section className="calc-box">
            <h3>计入的加成 <small>取消勾选即不计入；带 · 的是自动识别但默认不算的条件效果</small></h3>
            <table className="calc-table">
              <thead><tr><th></th><th>来源</th><th>效果</th><th>类别</th><th>数值</th><th>生效</th></tr></thead>
              <tbody>
                {a.effects.length === 0 && <tr><td colSpan={6} className="calc-hint">没有任何加成：只按面板计算。</td></tr>}
                {a.effects.map((e) => (
                  <tr key={e.id} className={e.on ? '' : 'off'}>
                    <td><input type="checkbox" checked={e.on} onChange={() => toggle(e)} /></td>
                    <td>{e.src}</td>
                    <td>{e.text || '—'}</td>
                    <td>{KIND_LABEL[e.kind]}</td>
                    <td className="num">{valueText(e)}</td>
                    <td>{SCOPE_LABEL[e.scope]}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            {a.covNotes.length > 0 && <ul className="calc-notes">{a.covNotes.map((n) => <li key={n}>{n}</li>)}</ul>}
          </section>

          <section className="calc-box">
            <h3>计算过程</h3>
            <div className={`calc-steps ${r.skill ? 'two' : ''}`}>
              <Steps title="普攻" steps={r.normal.steps} />
              {r.skill && <Steps title={`技能期间 · ${a.skill?.name}`} steps={r.skill.steps} />}
            </div>
            {r.cycle && <Steps title="技能循环" steps={r.cycle.steps} />}
            <p className="calc-hint">
              公式：攻击力 = (基础攻击 + 直接加算) × (1 + Σ攻击力%) × 独立乘区；攻击间隔 = 基础间隔 ÷ (攻速 / 100)；
              物理伤害 = max(攻击 × 倍率 − 防御, 5%)，法术伤害 = max(攻击 × 倍率 × (1 − 法抗%), 5%)；
              概率效果按全部组合穷举求期望。未计入 30 帧取整、攻击前后摇和弹道时间，实战会略低。
            </p>
          </section>

          <section className="calc-box">
            <h3>原文核对</h3>
            <dl className="calc-src">
              <dt>职业特性</dt><dd>{form.trait.desc || '—'}</dd>
              {gt && <><dt>规程特质</dt><dd>{(st.form === 'elite' ? gt[1] ?? gt[0] : gt[0])}</dd></>}
              {a.talents.map((t) => <FragmentDT key={t.index} t={`天赋 · ${t.name}`} d={t.desc} />)}
              {a.skill && (
                <FragmentDT
                  t={`技能 · ${a.skill.name}`}
                  d={`${a.skill.desc}\n【技力】${spTypeLabel(String(a.skill.spType))}，消耗 ${a.skill.spCost}，初始 ${a.skill.initSp}，持续 ${a.skill.duration > 0 ? `${a.skill.duration} 秒` : a.skill.duration < 0 ? '无限' : '瞬发 / 下次攻击'}`}
                />
              )}
              {a.module && (
                <FragmentDT
                  t={`模组 · ${a.module.type}`}
                  d={[`属性：${Object.entries(a.module.attr).map(([k, v]) => `${k} +${v}`).join('，')}`, a.module.trait?.desc && `特性：${a.module.trait.desc}`, a.module.talent?.desc && `天赋：${a.module.talent.desc}`].filter(Boolean).join('\n')}
                />
              )}
            </dl>
            {a.raws.length > 0 && (
              <>
                <h4>未自动计入的数据字段</h4>
                <p className="calc-hint">下面是游戏数据里有、但计算器没有自动换算的字段。如果它影响输出，请对照原文在「自定义加成」里手动加上。</p>
                <ul className="calc-raw">
                  {a.raws.map((g) => (
                    <li key={g.src}><b>{g.src}</b>：{g.raw.map(([k, v]) => `${k} = ${v}`).join('，')}</li>
                  ))}
                </ul>
              </>
            )}
            <p className="calc-hint">
              数据：{data.source}（{data.generated} 生成，PRTS 干员页面用的是同一份游戏数据）；规程特质与养成状态来自 PRTS「卫戍协议·规程」。
            </p>
          </section>
        </div>
      </div>
    </div>
  );
}

function spTypeLabel(t: string) {
  return t === 'INCREASE_WITH_TIME' ? '自动回复' : t === 'INCREASE_WHEN_ATTACK' ? '攻击回复' : t === 'INCREASE_WHEN_TAKEN_DAMAGE' ? '受击回复' : '被动';
}

function FragmentDT({ t, d }: { t: string; d: string }) {
  return <><dt>{t}</dt><dd>{d}</dd></>;
}

function Stat({ label, v }: { label: string; v: string | number }) {
  return <div className="calc-stat"><span>{label}</span><b>{v}</b></div>;
}

function Kpi({ label, v, d = 1, accent }: { label: string; v: number; d?: number; accent?: boolean }) {
  return <div className={`calc-kpi ${accent ? 'accent' : ''}`}><span>{label}</span><b>{fmt(v, d)}</b></div>;
}

function Steps({ title, steps }: { title: string; steps: Step[] }) {
  return (
    <div className="calc-steplist">
      <h4>{title}</h4>
      <ol>
        {steps.map((s, i) => (
          <li key={i}>
            <div className="calc-step-top"><span>{s.label}</span><b>{s.value}</b></div>
            <code>{s.formula}</code>
            {s.note && <small>{s.note}</small>}
          </li>
        ))}
      </ol>
    </div>
  );
}

function Timeline({ cycle, T }: { cycle: NonNullable<ReturnType<typeof calculate>['cycle']>; T: number }) {
  return (
    <div className="calc-timeline" title="时间轴：灰色为普攻 / 充能，橙色为技能期间">
      {cycle.timeline.map((seg, i) => (
        <span key={i} className={seg.kind}
          style={{ left: `${(seg.t0 / T) * 100}%`, width: `max(2px, ${((seg.t1 - seg.t0) / T) * 100}%)` }} />
      ))}
      <em className="t0">0s</em><em className="t1">{T}s</em>
    </div>
  );
}

function Breakdown({ r, T, hasSkill }: { r: ReturnType<typeof calculate>; T: number; hasSkill: boolean }) {
  const rows = r.cycle
    ? r.cycle.sources
    : r.normal.sources.map((x) => ({ key: x.key, label: x.label, dtype: x.dtype, nonHp: x.nonHp, normal: x.dps, skill: x.dps, avg: x.dps, total: x.dps * T }));
  const hp = rows.filter((x) => !x.nonHp);
  const all = hp.reduce((s, x) => s + x.total, 0);
  const sumOf = (k: 'normal' | 'skill' | 'avg' | 'total') => hp.reduce((s, x) => s + x[k], 0);
  return (
    <section className="calc-box">
      <h3>伤害构成 <small>干员本体与各种附加伤害分开计算；每一项的公式见下方「计算过程」</small></h3>
      <table className="calc-table calc-breakdown">
        <thead>
          <tr>
            <th>来源</th><th>类型</th><th className="num">普攻期间 DPS</th>
            {hasSkill && <><th className="num">技能期间 DPS</th><th className="num">循环平均</th></>}
            <th className="num">{T} 秒总伤</th><th className="num">占比</th>
          </tr>
        </thead>
        <tbody>
          {hp.map((x) => (
            <tr key={x.key} className={x.key === 'main' ? 'main' : ''}>
              <td>{x.label}</td>
              <td><span className={`dt dt-${x.dtype}`}>{DTYPE_LABEL[x.dtype]}</span></td>
              <td className="num">{fmt(x.normal, 1)}</td>
              {hasSkill && <><td className="num">{fmt(x.skill, 1)}</td><td className="num">{fmt(x.avg, 1)}</td></>}
              <td className="num">{fmt(x.total, 0)}</td>
              <td className="num">
                <span className="bar"><i style={{ width: `${all ? (x.total / all) * 100 : 0}%` }} /></span>
                {all ? fmt((x.total / all) * 100, 1) : 0}%
              </td>
            </tr>
          ))}
          <tr className="sum">
            <td>合计</td><td></td>
            <td className="num">{fmt(sumOf('normal'), 1)}</td>
            {hasSkill && <><td className="num">{fmt(sumOf('skill'), 1)}</td><td className="num">{fmt(sumOf('avg'), 1)}</td></>}
            <td className="num">{fmt(sumOf('total'), 0)}</td><td className="num">100%</td>
          </tr>
          {rows.filter((x) => x.nonHp).map((x) => (
            <tr key={x.key} className="off">
              <td>{x.label}</td><td>元素损伤</td>
              <td className="num">{fmt(x.normal, 1)}/秒</td>
              {hasSkill && <><td className="num">{fmt(x.skill, 1)}/秒</td><td className="num">{fmt(x.avg, 1)}/秒</td></>}
              <td className="num">{fmt(x.total, 0)}</td><td>不扣血，不计入合计</td>
            </tr>
          ))}
        </tbody>
      </table>
      {rows.length === 1 && <p className="calc-hint">目前只有干员本体伤害。激活奥术、叙拉古、伊比利亚、卡西米尔、乌萨斯、萨尔贡、坚守等盟约或带附加伤害的装备后，这里会分别列出。</p>}
    </section>
  );
}

function BossPicker({ enemy, onChange }: { enemy: EnemySetting; onChange: (e: EnemySetting) => void }) {
  const boss = enemy.boss ? findBoss(enemy.boss) : undefined;
  const apply = (p: Partial<EnemySetting>) => {
    const next: EnemySetting = { ...enemy, ...p };
    const b = next.boss ? findBoss(next.boss) : undefined;
    if (!b) { onChange({ def: next.def, res: next.res, count: next.count }); return; }
    const core = !!next.core && !!b.coreId;
    const stats = { ...b.stats, ...(core ? b.coreStats : {}) };
    const phases = (core && b.corePhases) || b.phases;
    const ph = phases[Math.min(next.phase ?? 0, phases.length - 1)];
    const level = next.level ?? '规程14';
    onChange({
      ...next, core, level, phase: phases.indexOf(ph), count: 1,
      def: ph.def ?? stats.def, res: ph.res ?? stats.res,
      physTaken: ph.physTaken ?? 1, artsTaken: ph.artsTaken ?? 1,
      hp: bossHp(b.name, level, core) ?? bossHp(b.name, level, false),
      hitCap: next.leaderCap === false ? undefined : 300000, leaderCap: next.leaderCap !== false,
    });
  };
  const core = !!enemy.core && !!boss?.coreId;
  const phases = boss ? (core && boss.corePhases) || boss.phases : [];
  const stats = boss ? { ...boss.stats, ...(core ? boss.coreStats : {}) } : undefined;
  return (
    <div className="calc-boss">
      <label className="calc-field">领袖（Boss）
        <select value={enemy.boss ?? ''} onChange={(e) => apply({ boss: e.target.value || undefined, phase: 0, core: false })}>
          <option value="">不选（手动填数值）</option>
          {BOSSES.map((b) => <option key={b.name} value={b.name}>{b.name}</option>)}
        </select>
      </label>
      {boss && stats && (
        <>
          <div className="calc-row3">
            <label className="calc-field">生命值档位
              <select value={enemy.level ?? '规程14'} onChange={(e) => apply({ level: e.target.value })}>
                {HP_LEVELS.map((l) => <option key={l} value={l}>{HP_LEVEL_LABEL[l] ?? l}</option>)}
              </select>
            </label>
            {boss.coreId && (
              <label className="calc-field">回合
                <select value={core ? '1' : '0'} onChange={(e) => apply({ core: e.target.value === '1', phase: 0 })}>
                  <option value="0">普通领袖回合</option><option value="1">隐秘核心回合</option>
                </select>
              </label>
            )}
            {phases.length > 1 && (
              <label className="calc-field">阶段
                <select value={enemy.phase ?? 0} onChange={(e) => apply({ phase: Number(e.target.value) })}>
                  {phases.map((ph, i) => <option key={i} value={i}>{ph.label}</option>)}
                </select>
              </label>
            )}
          </div>
          <div className="calc-boss-stats">
            <span>生命 <b>{enemy.hp?.toLocaleString('zh-CN') ?? '—'}</b></span>
            <span>攻击 <b>{stats.atk}</b></span>
            <span>防御 <b>{stats.def}</b></span>
            <span>法抗 <b>{stats.res}</b></span>
            <span>攻击间隔 <b>{stats.interval}s</b></span>
            <span>伤害 <b>{boss.damageType}</b></span>
          </div>
          {phases[enemy.phase ?? 0]?.note && <p className="calc-hint calc-warn">当前阶段：{phases[enemy.phase ?? 0].note}</p>}
          <details className="calc-boss-more">
            <summary>能力与说明</summary>
            <ul>
              {boss.abilities.map((a) => <li key={a}>{a}</li>)}
              {(boss.notes ?? []).map((a) => <li key={a} className="note">{a}</li>)}
              {LEADER_NOTES.map((a) => <li key={a} className="note">{a}</li>)}
            </ul>
          </details>
          <label className="calc-check">
            <input type="checkbox" checked={enemy.leaderCap !== false} onChange={(e) => apply({ leaderCap: e.target.checked })} />
            单次伤害上限 300,000（领袖作战阶段）
          </label>
          <p className="calc-hint">选了领袖后下面的防御 / 法抗 / 承伤 / 生命已自动填好，仍可手动改。数据：生命来自 PRTS「敌方资料」，其余来自游戏数据（本模式改动以 PRTS 为准）。</p>
        </>
      )}
    </div>
  );
}

/** 击杀用时：沿时间轴累加伤害，超出战斗时长的部分按循环平均外推 */
function killTime(r: ReturnType<typeof calculate>, hp: number, T: number) {
  if (!r.cycle || !r.skill) return r.normal.dps > 0 ? hp / r.normal.dps : Infinity;
  let acc = 0;
  const nA = r.normal.perAttack * r.normal.targets, sA = r.skill.perAttack * r.skill.targets;
  for (const seg of r.cycle.timeline) {
    const len = seg.t1 - seg.t0;
    if (len < 0.01 && seg.kind === 'skill') { acc += sA - nA; if (acc >= hp) return seg.t0; continue; }
    const dps = seg.kind === 'skill' ? r.skill.dps : r.normal.dps;
    if (acc + dps * len >= hp) return seg.t0 + (hp - acc) / dps;
    acc += dps * len;
  }
  return r.cycle.avgDps > 0 ? T + (hp - acc) / r.cycle.avgDps : Infinity;
}

function KillKpi({ r, hp, T, name }: { r: ReturnType<typeof calculate>; hp: number; T: number; name?: string }) {
  const t = killTime(r, hp, T);
  const total = r.cycle ? r.cycle.fightTotal : r.normal.dps * T;
  return (
    <div className="calc-kpi kill" title={`${name ?? '敌人'} 生命 ${hp.toLocaleString('zh-CN')}；${T} 秒内打掉 ${fmt((total / hp) * 100, 1)}%`}>
      <span>单人击杀{name ? ` ${name}` : ''}</span>
      <b>{Number.isFinite(t) ? `${fmt(t, 1)} 秒` : '打不动'}</b>
      <small>{T} 秒内 {fmt(Math.min(100, (total / hp) * 100), 1)}% 生命{t > T ? '（超出部分按循环平均外推）' : ''}</small>
    </div>
  );
}
