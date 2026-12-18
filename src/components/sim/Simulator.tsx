'use client';

/*
 * 理想模拟：选人 → 站位朝向 → 每回合层数 → 最终层数（和主 C 伤害）
 */
import Link from 'next/link';
import { useEffect, useMemo, useState } from 'react';
import { Avatar, CovIcon } from '@/components/bits';
import { MapGrid, ARROW, DIR_LABEL, coord } from '@/components/MapGrid';
import { COVENANTS } from '@/data/covenants';
import { fmt } from '@/lib/calc';
import type { CalcData } from '@/lib/calcEffects';
import { CORE, LEVEL5_COVS, THRESHOLDS, WHEN_LABEL, activation, parsedOf, type Placed, type SimOp } from '@/lib/sim';
import type { Dir, StrategyMap } from '@/lib/types';
import { TIER_ROMAN } from '@/lib/types';
import { DEFAULT_CONFIG, evaluatePlan, makeOp, optimize, type Goal, type SimConfig } from './optimize';
import { DEFAULT_ECON, ECON_BANDS, MAX_LEVEL, incomeRule, type EconAction, type EconConfig, type Policy, type Schedule } from '@/lib/economy';
import { BANDS } from '@/data/bands';
import { GUIDE_PLANS, type GuidePlan } from '@/data/guidePlans';
import { ECON_SOURCE, OP_PRICE, SHOP_SLOTS, UPGRADE_COST_FAST, UPGRADE_COST_STANDARD } from '@/data/econ';

const STORE = 'weishu-sim';
const CALC_STORE = 'weishu-calc';
const SERIES = ['#257de0', '#f47230', '#00b894', '#f2a600', '#ee7fac', '#008a17', '#6a4ce2', '#ec4647'];
const DIRS: Dir[] = ['right', 'down', 'left', 'up'];
const COV_ORDER = COVENANTS.map((c) => c.name);

interface PlanState { team: SimOp[]; place: Placed[]; log: string[]; policy?: Policy }

export function Simulator() {
  const [data, setData] = useState<CalcData | null>(null);
  const [err, setErr] = useState('');
  const [cfg, setCfg] = useState<SimConfig>(DEFAULT_CONFIG);
  const [plan, setPlan] = useState<PlanState | null>(null);
  const [busy, setBusy] = useState<{ p: number; msg: string } | null>(null);
  const [sel, setSel] = useState<string | null>(null);
  const [pending, setPending] = useState<GuidePlan | null>(null);

  useEffect(() => {
    fetch('/data/calc-ops.json')
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error(`HTTP ${r.status}`))))
      .then((d: CalcData) => {
        setData(d);
        try {
          const saved = JSON.parse(localStorage.getItem(STORE) ?? 'null');
          if (saved?.cfg) setCfg({ ...DEFAULT_CONFIG, ...saved.cfg, econ: saved.cfg.econ?.ver === DEFAULT_ECON.ver ? { ...DEFAULT_ECON, ...saved.cfg.econ } : { ...DEFAULT_ECON, enabled: saved.cfg.econ?.enabled ?? true } });
          else setCfg((c) => ({ ...c, carry: '艾雅法拉' }));
          if (saved?.plan) setPlan(saved.plan);
        } catch { /* 忽略 */ }
        const g = GUIDE_PLANS.find((x) => x.id === new URLSearchParams(location.search).get('guide'));
        if (g) setPending(g);
      })
      .catch((e) => setErr(String(e)));
  }, []);
  useEffect(() => { if (data) localStorage.setItem(STORE, JSON.stringify({ cfg, plan })); }, [cfg, plan, data]);

  // 从攻略页跳过来（/sim?guide=…）：数据和保存的设置载入后再求解
  useEffect(() => {
    if (!pending || !data) return;
    setPending(null);
    history.replaceState(null, '', location.pathname);
    loadGuide(pending);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pending, data]);

  const names = useMemo(() => (data ? Object.values(data.ops).sort((a, b) => (a.pick ? 9 : a.tier) - (b.pick ? 9 : b.tier)).map((o) => o.name) : []), [data]);
  const result = useMemo(() => (data && plan && plan.team.length ? evaluatePlan(data, cfg, plan.team, plan.place, plan.policy) : null), [data, cfg, plan]);

  if (err) return <p className="empty">数据加载失败：{err}</p>;
  if (!data) return <p className="empty">加载干员数据…</p>;

  const set = (p: Partial<SimConfig>) => setCfg((c) => ({ ...c, ...p }));
  const run = async (c: SimConfig = cfg) => {
    setBusy({ p: 0, msg: '开始…' });
    setSel(null);
    try {
      const r = await optimize(data, c, (p, msg) => setBusy({ p, msg }));
      setPlan({ team: r.team, place: r.place, log: r.log, policy: r.schedule?.policy });
    } finally { setBusy(null); }
  };

  /* 手动调整：点干员选中，点空格移动；可旋转、移除、添加 */
  const onCell = (r: number, c: number) => {
    if (!plan) return;
    const hit = plan.place.find((p) => p.r === r && p.c === c);
    if (hit) { setSel(hit.name === sel ? null : hit.name); return; }
    if (sel) setPlan({ ...plan, place: plan.place.map((p) => (p.name === sel ? { ...p, r, c } : p)) });
  };
  const rotate = (name: string) => plan && setPlan({ ...plan, place: plan.place.map((p) => (p.name === name ? { ...p, dir: DIRS[(DIRS.indexOf(p.dir) + 1) % 4] } : p)) });
  const remove = (name: string) => plan && setPlan({ ...plan, team: plan.team.filter((t) => t.name !== name), place: plan.place.filter((p) => p.name !== name) });
  const addOp = (name: string) => {
    if (!plan || !data.ops[name] || plan.team.some((t) => t.name === name) || plan.team.length >= 8) return;
    const o = makeOp(data, name, cfg); if (!o) return;
    const used = new Set(plan.place.map((p) => `${p.r},${p.c}`));
    let spot: Placed | null = null;
    for (let r = 0; r < cfg.rows && !spot; r++) for (let c = 0; c < cfg.cols && !spot; c++) if (!used.has(`${r},${c}`)) spot = { name, r, c, dir: 'right' };
    if (spot) setPlan({ ...plan, team: [...plan.team, o], place: [...plan.place, spot] });
  };

  const sim = result?.sim;
  const fin = sim?.final;
  const shown = fin ? COV_ORDER.filter((c) => (fin.battle[c] ?? 0) > 0 || (fin.active[c] ?? 0) > 0) : [];
  const colorOf = (c: string) => SERIES[shown.indexOf(c) % SERIES.length];
  const map: StrategyMap | null = plan ? {
    tiles: Array.from({ length: Math.max(cfg.rows, ...plan.place.map((p) => p.r + 1)) }, () => '.'.repeat(Math.max(cfg.cols, ...plan.place.map((p) => p.c + 1)))),
    units: plan.place.map((p) => ({ name: p.name, r: p.r, c: p.c, dir: p.dir })),
  } : null;
  const carryOp = cfg.goal === 'dps' ? data.ops[cfg.carry] : undefined;
  const final = result?.perRound.at(-1);

  /** 载入参考方案：阵容 / 整备区 / 策略 / 升本节奏按攻略，然后求解站位 */
  const loadGuide = (g: GuidePlan) => {
    const c: SimConfig = {
      ...cfg, goal: 'dps', carry: g.carry, pins: g.team, bench: g.bench, focus: g.focus, excludes: [], band: g.band,
      policy: g.policy, pickTier: g.pickTier, convert: g.convert, guide: g.id, elite: true, level5: true, rounds: 14,
      econ: { ...cfg.econ, enabled: true },
    };
    setCfg(c);
    void run(c);
  };
  const clearGuide = () => set({ guide: undefined, policy: null, pickTier: undefined, convert: undefined });
  const guide = GUIDE_PLANS.find((g) => g.id === cfg.guide);
  const band = BANDS.find((b) => b.id === cfg.band);

  const toCalc = () => {
    if (!result?.carryState) return;
    localStorage.setItem(CALC_STORE, JSON.stringify(result.carryState));
    location.href = `/calc?op=${encodeURIComponent(cfg.carry)}`;
  };

  return (
    <div className="calc sim">
      <header className="calc-head">
        <h1 className="page-title">理想模拟</h1>
        <p className="page-sub">在“所有层数都取最大值”的理想情况下，给出该选哪些干员、站在哪里朝哪边、每回合能叠多少层、最后有多少层，以及主 C 的伤害。</p>
      </header>

      <div className="sim-assume">
        <b>假设（理想情况）</b>
        <ul>
          <li><b>所有可叠层的效果都取最大值</b>：写了“每回合 / 每场战斗至多叠加 N 层”的每回合都叠满 N 层（可用下面的“达成率”打折）；没写上限的“部署时 / 开启技能时”每回合触发一次。</li>
          <li>每回合场上的人全部存活、都携带装备；需要“获得干员 / 刷新 / 花资金”的效果按上限算。</li>
          {cfg.econ.enabled
            ? <li><b>资金与调度中心等级</b>：每回合按下面的资金表花钱，钱不能存到下回合；干员等阶不能超过调度中心等级，升级花费每回合 -1、升级后重置；精锐要买 3 份，晋级时免费拿 1 名比当前等级高 1 阶的干员；价格取官方数据（含 {Object.keys(OP_PRICE).join('、')} 这类特殊价格）。想要的干员都刚好出现在商店里（不用刷新），所以干员是一个个陆续到场的。不计：卖人（售出时特质）、赏金、装备 / 策略给的资金、投资人。</li>
            : <li>想要的干员都能买到（默认第 1 回合就齐，可按阶延后），不考虑资金。</li>}
          <li>层数没有上限（PRTS 未写上限）；临时层数在战斗中计入，进入下个休整期时清空（有转化特质的先转为固定层数）。</li>
          <li>站位是抽象格子（全部可部署、不分高台地面），只保证特质要求的相对位置：身前 / 身后一格、同一行、周围四 / 八格。放到实际地图时保持相对位置和朝向即可。</li>
          <li>不计：依赖售价的层数（旅骨、棘刺）、击倒获得的乌萨斯临时层数（塔露拉）、随机掉落的装备和干员、装备本身的层数效果、核心盟约分组。</li>
        </ul>
      </div>

      <div className="calc-grid">
        <aside className="calc-side">
          <GuideBox current={cfg.guide} busy={!!busy} onLoad={loadGuide} onClear={clearGuide} />
          <section className="calc-box">
            <h3>目标</h3>
            <div className="seg">
              {([['dps', '主 C 伤害'], ['cov', '某盟约层数'], ['total', '总层数']] as [Goal, string][]).map(([g, l]) => (
                <button key={g} className={`btn ${cfg.goal === g ? 'on' : ''}`} onClick={() => set({ goal: g })}>{l}</button>
              ))}
            </div>
            {cfg.goal === 'dps' && (
              <label className="calc-field">主 C（围绕他选人，按最终回合的层数算循环平均 DPS）
                <input className="input" list="sim-ops" value={cfg.carry} onChange={(e) => set({ carry: e.target.value.trim() })} />
                {cfg.carry && !data.ops[cfg.carry] && <span className="calc-hint">找不到这个干员</span>}
              </label>
            )}
            {cfg.goal === 'cov' && (
              <label className="calc-field">目标盟约
                <select value={cfg.goalCov} onChange={(e) => set({ goalCov: e.target.value })}>
                  <option value="">选择盟约</option>
                  {COV_ORDER.map((c) => <option key={c} value={c}>{c}</option>)}
                </select>
              </label>
            )}
            <label className="calc-field">重点盟约（选人时优先凑激活人数；不选则取主 C 的盟约）
              <TagInput values={cfg.focus} options={COV_ORDER} listId="sim-covs" onChange={(v) => set({ focus: v })} />
            </label>
            <label className="calc-field">必选干员
              <TagInput values={cfg.pins} options={names} listId="sim-ops" onChange={(v) => set({ pins: v.filter((n) => data.ops[n]) })} />
            </label>
            <label className="calc-field">排除干员
              <TagInput values={cfg.excludes} options={names} listId="sim-ops" onChange={(v) => set({ excludes: v.filter((n) => data.ops[n]) })} />
            </label>
          </section>

          <section className="calc-box">
            <h3>模式与条件</h3>
            <div className="calc-row3">
              <label className="calc-field">回合数
                <select value={cfg.rounds} onChange={(e) => set({ rounds: Number(e.target.value) })}>
                  <option value={14}>14（标准 / 规程）</option>
                  <option value={9}>9（极速）</option>
                </select>
              </label>
              <label className="calc-field">干员形态
                <select value={cfg.elite ? 1 : 0} onChange={(e) => set({ elite: e.target.value === '1' })}>
                  <option value={1}>全部精锐</option>
                  <option value={0}>全部普通</option>
                </select>
              </label>
              <label className="calc-field" title="1 = 理想情况，每回合叠满">达成率 %
                <input className="input" type="number" min={0} max={100} value={Math.round(cfg.rate * 100)} onChange={(e) => set({ rate: Math.min(1, Math.max(0, Number(e.target.value) / 100)) })} />
              </label>
            </div>
            <div className="calc-row3">
              <label className="calc-field">自选干员上限
                <input className="input" type="number" min={0} max={4} value={cfg.maxPicks} onChange={(e) => set({ maxPicks: Math.min(4, Math.max(0, Number(e.target.value))) })} />
              </label>
              {!cfg.econ.enabled && (
                <label className="calc-field">调度中心等级
                  <input className="input" type="number" min={1} value={cfg.centerLevel} onChange={(e) => set({ centerLevel: Math.max(1, Number(e.target.value)) })} />
                </label>
              )}
              <label className="calc-field">携带装备人数
                <input className="input" type="number" min={0} max={8} value={cfg.equipped} onChange={(e) => set({ equipped: Number(e.target.value) })} />
              </label>
            </div>
            <label className="calc-check">
              <input type="checkbox" checked={cfg.level5} onChange={(e) => set({ level5: e.target.checked })} />
              规程等级 ≥ 5（有 {LEVEL5_COVS.join('、')}）
            </label>
            <label className="calc-field">策略
              <select value={cfg.band} onChange={(e) => set({ band: e.target.value })}>
                <option value="">不选（不计策略效果）</option>
                {BANDS.map((b) => <option key={b.id} value={b.id}>{b.leader}【{b.title}】{ECON_BANDS[b.id] || b.id === 'band_gain' ? ' · 已计入' : ''}</option>)}
              </select>
              {band && <span className="calc-hint sim-band">{band.desc}{(ECON_BANDS[band.id] || band.id === 'band_gain')
                ? <><br /><b>模拟：</b>{band.id === 'band_gain' ? '每回合休整期对“获得时”给层数最多的在场干员用一次（理想：每回合都用）' : ECON_BANDS[band.id]}{band.id !== 'band_gain' && !cfg.econ.enabled && '（要开启下面的资金计算）'}</>
                : <><br /><em>这个策略的效果暂时没有模拟。</em></>}</span>}
            </label>
            {cfg.convert && Object.keys(cfg.convert).length > 0 && (
              <p className="calc-hint">转职（参考方案）：{Object.entries(cfg.convert).map(([n, c]) => `${n} +${c.join('、')}`).join('；')}</p>
            )}
            {cfg.pickTier && Object.keys(cfg.pickTier).length > 0 && (
              <p className="calc-hint">自选栏位：{Object.entries(cfg.pickTier).map(([n, t]) => `${n} ${TIER_ROMAN[t]} 阶`).join('；')}</p>
            )}
            <label className="calc-field">整备区干员（只算“整备区也生效”的特质，以及奇迹 / 远见 / 投资人的激活人数）
              <TagInput values={cfg.bench} options={names} listId="sim-ops" onChange={(v) => set({ bench: v.filter((n) => data.ops[n]) })} />
            </label>
            {!cfg.econ.enabled && <div className="calc-field">各阶最早获得回合（理想 = 全部 1）
              <div className="sim-tierjoin">
                {cfg.tierJoin.map((v, i) => (
                  <label key={i}>{TIER_ROMAN[i + 1]}<input className="input" type="number" min={1} max={cfg.rounds} value={v}
                    onChange={(e) => set({ tierJoin: cfg.tierJoin.map((x, j) => (j === i ? Math.max(1, Number(e.target.value)) : x)) })} /></label>
                ))}
              </div>
              <span className="calc-hint">自选干员按 Ⅵ 阶算。</span>
            </div>}
            {cfg.goal === 'dps' && (
              <div className="calc-row3">
                <label className="calc-field">敌人防御<input className="input" type="number" value={cfg.enemy.def} onChange={(e) => set({ enemy: { ...cfg.enemy, def: Number(e.target.value) } })} /></label>
                <label className="calc-field">法抗<input className="input" type="number" value={cfg.enemy.res} onChange={(e) => set({ enemy: { ...cfg.enemy, res: Number(e.target.value) } })} /></label>
                <label className="calc-field">数量<input className="input" type="number" min={1} value={cfg.enemy.count} onChange={(e) => set({ enemy: { ...cfg.enemy, count: Math.max(1, Number(e.target.value)) } })} /></label>
              </div>
            )}
          </section>

          <EconBox econ={cfg.econ} rounds={cfg.rounds} onChange={(econ) => set({ econ })} />

          {cfg.policy && (
            <p className="calc-hint sim-warn">升本节奏按{guide ? `「${guide.title}」攻略` : '参考方案'}锁定（最早 2–6 级：{cfg.policy.minUp.slice(2).map((r) => (r >= 99 ? '不升' : `第 ${r} 回合`)).join(' / ')}）。<button className="link-btn" onClick={() => set({ policy: null })}>改为自动搜索</button></p>
          )}
          <button className="btn primary sim-run" disabled={!!busy || (cfg.goal === 'dps' && !data.ops[cfg.carry]) || (cfg.goal === 'cov' && !cfg.goalCov)} onClick={() => run()}>
            {busy ? `计算中 ${Math.round(busy.p * 100)}%` : '求解理想阵容'}
          </button>
          {busy && <p className="calc-hint">{busy.msg}（每个候选都要模拟 {cfg.rounds} 回合，约 10–30 秒）</p>}
          <datalist id="sim-ops">{names.map((n) => <option key={n} value={n} />)}</datalist>
          <datalist id="sim-covs">{COV_ORDER.map((c) => <option key={c} value={c} />)}</datalist>
        </aside>

        <div className="calc-main">
          {!plan || !sim || !fin ? (
            <section className="calc-box"><p className="calc-hint">设置好目标后点“求解理想阵容”。结果出来后可以在站位图上点干员再点空格移动、旋转朝向、增删干员，所有数字会立刻重算。</p></section>
          ) : (
            <>
              {guide && <GuideSummary g={guide} log={plan.log} />}
              <div className="calc-kpis">
                {carryOp && final !== undefined && (
                  <div className="calc-kpi"><span>{cfg.carry} 第 {cfg.rounds} 回合循环平均 DPS</span><b>{fmt(final, 0)}</b></div>
                )}
                {shown.slice(0, 3).map((c) => (
                  <div key={c} className="calc-kpi"><span>{c} 最终层数{fin.active[c] ? `（${fin.active[c]} 档）` : '（未激活）'}</span><b>{fmt(fin.battle[c] ?? 0, 0)}</b></div>
                ))}
              </div>

              <section className="calc-box">
                <h3>阵容（{plan.team.length} / 8{plan.team.length < 8 ? `，${8 - plan.team.length} 个自由位` : ''}）</h3>
                <div className="sim-team">
                  {plan.team.map((t0) => {
                    const t = result.team.find((x) => x.name === t0.name) ?? t0;
                    const p = plan.place.find((x) => x.name === t.name);
                    const gave = sim.contrib[t.name] ?? {};
                    const extra = Object.entries(sim.contrib).filter(([k]) => k.startsWith(`${t.name}→`));
                    const pr = parsedOf(t.trait);
                    return (
                      <div key={t.name} className={`sim-op ${sel === t.name ? 'on' : ''}`} onClick={() => setSel(t.name === sel ? null : t.name)}>
                        <Avatar name={t.name} tier={t.tier} />
                        <div>
                          <b>{t.name}</b>{t.name === cfg.carry && cfg.goal === 'dps' && <span className="calc-tag">主 C</span>}{data.ops[t.name]?.pick && <span className="calc-tag">自选</span>}
                          <div className="sim-covs">{t.covs.map((c) => <span key={c}><CovIcon name={c} />{c}</span>)}</div>
                          {p && <div className="calc-hint">{coord(p.r, p.c)} · {DIR_LABEL[p.dir]} {ARROW[p.dir]}{joinText(t, cfg)}</div>}
                          <div className="sim-gain">
                            {Object.entries(gave).map(([c, v]) => <span key={c}>{c} +{fmt(v / cfg.rounds, 1)}/回合</span>)}
                            {extra.map(([k, v]) => Object.entries(v).map(([c, n]) => <span key={k + c}>经{k.split('→')[1]} {c} +{fmt(n / cfg.rounds, 1)}/回合</span>))}
                            {!Object.keys(gave).length && !extra.length && <em>{pr.rules.length || pr.specials.length ? (pr.specials.length ? '提供站位 / 上限加成' : '本阵容中未触发') : '凑盟约人数'}</em>}
                          </div>
                        </div>
                        <div className="sim-op-actions">
                          <button className="link-btn" onClick={(e) => { e.stopPropagation(); rotate(t.name); }}>转向</button>
                          <button className="link-btn" onClick={(e) => { e.stopPropagation(); remove(t.name); }}>移除</button>
                        </div>
                      </div>
                    );
                  })}
                </div>
                {plan.team.length < 8 && (
                  <input className="input sim-add" list="sim-ops" placeholder="＋ 添加干员（回车）" onKeyDown={(e) => { if (e.key === 'Enter') { addOp((e.target as HTMLInputElement).value.trim()); (e.target as HTMLInputElement).value = ''; } }} />
                )}
              </section>

              {result.schedule && <EconTable sch={result.schedule} team={result.team} cfg={cfg} />}

              <section className="calc-box">
                <h3>站位与朝向 <small>抽象格子；敌人默认从右侧来，朝向不影响特质的干员一律朝右</small></h3>
                {map && <MapGrid map={map} onCell={onCell} selected={sel ? plan.place.find((p) => p.name === sel) ?? null : null} />}
                <PositionNotes team={plan.team} place={plan.place} />
                <p className="calc-hint">点干员选中，再点空格移动；在上面的阵容卡片里“转向”。</p>
              </section>

              <section className="calc-box">
                <h3>盟约激活与最终层数</h3>
                <table className="calc-table">
                  <thead><tr><th>盟约</th><th className="num">场上人数</th><th>激活档</th><th className="num">每回合约 +</th><th className="num">最终层数（第 {cfg.rounds} 回合战斗中）</th></tr></thead>
                  <tbody>
                    {shown.map((c) => {
                      const cnt = activation(result.team.filter((t) => t.join <= cfg.rounds), []).counts[c] ?? 0;
                      const ts = THRESHOLDS[c] ?? [];
                      return (
                        <tr key={c}>
                          <td><i className="sens-dot" style={{ background: colorOf(c) }} /> <CovIcon name={c} /> {c}{CORE.includes(c) ? '' : <span className="calc-hint"> 附加</span>}</td>
                          <td className="num">{cnt}</td>
                          <td>{fin.active[c] ? `${fin.active[c]} 档` : <span className="calc-hint">未激活（需 {ts[0]} 人）</span>}</td>
                          <td className="num">{fmt((fin.battle[c] ?? 0) / cfg.rounds, 1)}</td>
                          <td className="num"><b>{fmt(fin.battle[c] ?? 0, 0)}</b>{(fin.temp[c] ?? 0) > 0 && <span className="calc-hint">（含临时 {fin.temp[c]}）</span>}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </section>

              <section className="calc-box">
                <h3>每回合层数</h3>
                <LayerChart rows={sim.rows.map((r) => r.battle)} covs={shown} colorOf={colorOf} />
                <div className="sim-scroll">
                  <table className="calc-table">
                    <thead>
                      <tr><th>回合</th>{shown.map((c) => <th key={c} className="num">{c}</th>)}{carryOp && <th className="num">{cfg.carry} DPS</th>}</tr>
                    </thead>
                    <tbody>
                      {sim.rows.map((r, i) => (
                        <tr key={r.round}>
                          <td>{r.round}{r.round === cfg.rounds ? ' 领袖' : ''}</td>
                          {shown.map((c) => {
                            const prev = i ? sim.rows[i - 1].fixed[c] ?? 0 : 0;
                            return <td key={c} className="num">{fmt(r.battle[c] ?? 0, 0)}<span className="calc-hint"> +{fmt((r.battle[c] ?? 0) - prev, 0)}</span></td>;
                          })}
                          {carryOp && <td className="num">{fmt(result.perRound[i] ?? 0, 0)}</td>}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                <p className="calc-hint">表中是每回合战斗中（叠满后，含临时层数）的层数；“+”是比上回合结束时多出的层数。</p>
                {carryOp && (
                  <button className="btn" onClick={toCalc}>把第 {cfg.rounds} 回合的盟约档位和层数带入伤害计算器 →</button>
                )}
              </section>

              {sim.skipped.length > 0 && (
                <section className="calc-box">
                  <h3>未模拟的特质</h3>
                  <ul className="sim-skip">{sim.skipped.map((s, i) => <li key={i}><b>{s.name}</b>：{s.text}</li>)}</ul>
                </section>
              )}
              <details className="calc-box">
                <summary>搜索过程</summary>
                <ul className="sim-skip">{plan.log.map((l, i) => <li key={i}>{l}</li>)}</ul>
              </details>
            </>
          )}
        </div>
      </div>
      <p className="calc-hint">层数规则从各干员的规程特质逐字解析（触发时机：{Object.values(WHEN_LABEL).join(' / ')}）；伤害用 <Link href="/calc">伤害计算器</Link> 的同一套公式。</p>
    </div>
  );
}

/* ---------- 参考方案（B 站攻略） ---------- */
function GuideBox({ current, busy, onLoad, onClear }: { current?: string; busy: boolean; onLoad: (g: GuidePlan) => void; onClear: () => void }) {
  return (
    <section className="calc-box">
      <h3>参考方案 <small>12.2 更新后的 B 站攻略</small></h3>
      <div className="sim-guides">
        {GUIDE_PLANS.map((g) => {
          const b = BANDS.find((x) => x.id === g.band);
          return (
            <div key={g.id} className={`sim-guide ${current === g.id ? 'on' : ''}`}>
              <div><b>{g.title}</b> <span className="calc-hint">策略 {b?.leader}【{b?.title}】 · 主 C {g.carry}</span></div>
              <div className="calc-hint"><a href={g.source.url} target="_blank" rel="noreferrer">{g.source.author} · {g.source.date}</a> · <Link href={`/s/${g.strategy}`}>攻略页</Link></div>
              <button className="btn" disabled={busy} onClick={() => onLoad(g)}>{current === g.id ? '重新求解' : '载入并求解'}</button>
            </div>
          );
        })}
      </div>
      {current && <button className="link-btn" onClick={onClear}>清除参考方案（转职 / 自选栏位 / 锁定的节奏）</button>}
      <p className="calc-hint">载入后阵容、整备区、策略、升本节奏都按攻略，只自动求站位；日志里会对比“按攻略的节奏”和“自动搜索的节奏”。</p>
    </section>
  );
}

function GuideSummary({ g, log }: { g: GuidePlan; log: string[] }) {
  const cmp = log.filter((l) => l.startsWith('按攻略的升本节奏') || l.startsWith('自动搜索的节奏'));
  return (
    <section className="calc-box sim-guide-sum">
      <h3>参考方案：{g.title} <small><a href={g.source.url} target="_blank" rel="noreferrer">{g.source.author}「{g.source.title}」{g.source.date}</a></small></h3>
      <p><b>攻略的升本节奏：</b>{g.rhythm}</p>
      <ul className="sim-skip">{g.notes.map((n, i) => <li key={i}>{n}</li>)}</ul>
      {cmp.length > 0 && <ul className="sim-skip">{cmp.map((l, i) => <li key={i}><b>{l}</b></li>)}</ul>}
      <p className="calc-hint">模拟只买最终阵容里的人：攻略在低本停留时会买过渡卡、刷新找对子三合一，这些模拟里没有，所以停本的回合钱会剩下（看下面“没花掉的资金”）。节奏对比只说明在“想要的人都能刷到”时哪种更快成型，不代表攻略的节奏不对。</p>
    </section>
  );
}

/* ---------- 站位说明：哪些特质依赖位置 ---------- */
function PositionNotes({ team, place }: { team: SimOp[]; place: Placed[] }) {
  const at = new Map(place.map((p) => [`${p.r},${p.c}`, p.name]));
  const notes: string[] = [];
  for (const t of team) {
    const p = place.find((x) => x.name === t.name); if (!p) continue;
    const pr = parsedOf(t.trait);
    const dv: Record<Dir, [number, number]> = { up: [-1, 0], down: [1, 0], left: [0, -1], right: [0, 1] };
    const front = at.get(`${p.r + dv[p.dir][0]},${p.c + dv[p.dir][1]}`);
    const back = at.get(`${p.r - dv[p.dir][0]},${p.c - dv[p.dir][1]}`);
    const hasFront = pr.rules.some((r) => r.target.k === 'selfFront') || pr.specials.some((s) => s.k === 'amp' || s.k === 'grantFront' || s.k === 'retrigger' || (s.k === 'capPct' && s.area === 'selfFront'));
    const hasBack = pr.rules.some((r) => r.target.k === 'selfBack');
    if (hasFront) notes.push(`${t.name} ${ARROW[p.dir]} 身前一格：${front ?? '（空）'}`);
    if (hasBack) notes.push(`${t.name} 身后一格：${back ?? '（空）'}`);
    if (pr.rules.some((r) => r.mult.k === 'row')) notes.push(`${t.name} 同一行 ${place.filter((x) => x.r === p.r).length} 人`);
    if (pr.specials.some((s) => s.k === 'capPct' && s.area === 'around8')) notes.push(`${t.name} 周围八格：${place.filter((x) => x !== p && Math.abs(x.r - p.r) <= 1 && Math.abs(x.c - p.c) <= 1).map((x) => x.name).join('、') || '（空）'}`);
    if (t.covs.includes('灵巧')) notes.push(`${t.name}（灵巧）周围四格：${place.filter((x) => Math.abs(x.r - p.r) + Math.abs(x.c - p.c) === 1).map((x) => x.name).join('、') || '（空）'}`);
  }
  if (!notes.length) return <p className="calc-hint">这套阵容没有依赖站位的特质，位置可以随意。</p>;
  return <ul className="sim-posnotes">{notes.map((n, i) => <li key={i}>{n}</li>)}</ul>;
}

/* ---------- 标签输入 ---------- */
function TagInput({ values, options, listId, onChange }: { values: string[]; options: string[]; listId: string; onChange: (v: string[]) => void }) {
  const [text, setText] = useState('');
  const add = (v: string) => { const t = v.trim(); if (t && options.includes(t) && !values.includes(t)) onChange([...values, t]); setText(''); };
  return (
    <div className="sim-tags">
      {values.map((v) => <span key={v} className="chip">{v}<button className="link-btn" onClick={() => onChange(values.filter((x) => x !== v))}>×</button></span>)}
      <input className="input" list={listId} value={text} placeholder="输入后回车"
        onChange={(e) => { setText(e.target.value); if (options.includes(e.target.value.trim())) add(e.target.value); }}
        onKeyDown={(e) => { if (e.key === 'Enter') add(text); }} />
    </div>
  );
}

/* ---------- 每回合层数折线图 ---------- */
function LayerChart({ rows, covs, colorOf }: { rows: Record<string, number>[]; covs: string[]; colorOf: (c: string) => string }) {
  const [hover, setHover] = useState<number | null>(null);
  if (!rows.length || !covs.length) return null;
  const W = 720, H = 220, PL = 56, PR = 90, PT = 12, PB = 28;
  const n = rows.length;
  const max = Math.max(1, ...rows.flatMap((r) => covs.map((c) => r[c] ?? 0)));
  const step = (() => { const raw = max / 4; const p = 10 ** Math.floor(Math.log10(raw)); const m = raw / p; return (m <= 1 ? 1 : m <= 2 ? 2 : m <= 5 ? 5 : 10) * p; })();
  const top = Math.ceil(max / step) * step;
  const x = (i: number) => PL + (n === 1 ? 0 : (i / (n - 1)) * (W - PL - PR));
  const y = (v: number) => PT + (1 - v / top) * (H - PT - PB);
  const ends = covs.map((c) => ({ c, yy: y(rows[n - 1][c] ?? 0) })).sort((a, b) => a.yy - b.yy);
  for (let i = 1; i < ends.length; i++) if (ends[i].yy - ends[i - 1].yy < 14) ends[i].yy = ends[i - 1].yy + 14;
  return (
    <div className="sens-chart">
      <div className="sens-legend">{covs.map((c) => <span key={c}><i style={{ background: colorOf(c) }} />{c}</span>)}<em>纵轴：战斗中层数；横轴：回合</em></div>
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label="每回合盟约层数"
        onMouseMove={(e) => { const r = e.currentTarget.getBoundingClientRect(); const i = Math.round((((e.clientX - r.left) / r.width) * W - PL) / ((W - PL - PR) / Math.max(1, n - 1))); setHover(i >= 0 && i < n ? i : null); }}
        onMouseLeave={() => setHover(null)}>
        {Array.from({ length: Math.round(top / step) + 1 }, (_, i) => i * step).map((t) => (
          <g key={t}><line x1={PL} x2={W - PR} y1={y(t)} y2={y(t)} className="grid" /><text x={PL - 6} y={y(t) + 4} className="tick" textAnchor="end">{fmt(t, 0)}</text></g>
        ))}
        {rows.map((_, i) => <text key={i} x={x(i)} y={H - 8} className="tick" textAnchor="middle">{i + 1}</text>)}
        {covs.map((c) => <polyline key={c} fill="none" stroke={colorOf(c)} strokeWidth={2} strokeLinejoin="round" points={rows.map((r, i) => `${x(i)},${y(r[c] ?? 0)}`).join(' ')} />)}
        {ends.map((e) => <text key={e.c} x={W - PR + 6} y={e.yy + 4} className="end-label">{e.c}</text>)}
        {hover !== null && (
          <g>
            <line x1={x(hover)} x2={x(hover)} y1={PT} y2={H - PB} className="cross" />
            {covs.map((c) => <circle key={c} cx={x(hover)} cy={y(rows[hover][c] ?? 0)} r={4} fill={colorOf(c)} stroke="#fff" strokeWidth={2} />)}
          </g>
        )}
      </svg>
      {hover !== null && (
        <div className="sens-tooltip" style={{ left: `${(x(hover) / W) * 100}%` }}>
          <b>第 {hover + 1} 回合</b>
          {covs.map((c) => <span key={c}><i style={{ background: colorOf(c) }} />{c}：{fmt(rows[hover][c] ?? 0, 0)} 层</span>)}
        </div>
      )}
    </div>
  );
}

/* ---------- 资金 ---------- */
function joinText(t: SimOp, cfg: SimConfig) {
  if (!Number.isFinite(t.join)) return ' · 买不到';
  const parts: string[] = [];
  if (t.join > 1) parts.push(`第 ${t.join} 回合获得`);
  if (cfg.econ.enabled && cfg.elite) parts.push(Number.isFinite(t.eliteAt ?? Infinity) ? `第 ${t.eliteAt} 回合精锐` : '没能精锐');
  return parts.length ? ` · ${parts.join('，')}` : '';
}

function NumRow({ label, values, from, onChange, roman }: { label: string; values: number[]; from: number; onChange: (v: number[]) => void; roman?: boolean }) {
  return (
    <div className="calc-field">{label}
      <div className="sim-tierjoin">
        {values.slice(from).map((v, i) => (
          <label key={i}>{roman ? TIER_ROMAN[i + from] : i + from}
            <input className="input" type="number" min={0} value={v}
              onChange={(e) => onChange(values.map((x, j) => (j === i + from ? Math.max(0, Number(e.target.value)) : x)))} />
          </label>
        ))}
      </div>
    </div>
  );
}

function EconBox({ econ, rounds, onChange }: { econ: EconConfig; rounds: number; onChange: (e: EconConfig) => void }) {
  const set = (p: Partial<EconConfig>) => onChange({ ...econ, ...p });
  const income = Array.from({ length: rounds }, (_, i) => econ.income[i] ?? econ.income.at(-1) ?? 0);
  return (
    <section className="calc-box">
      <h3>资金与调度中心</h3>
      <label className="calc-check">
        <input type="checkbox" checked={econ.enabled} onChange={(e) => set({ enabled: e.target.checked })} />
        考虑每回合资金和调度中心等级（关掉 = 第 1 回合全员到齐）
      </label>
      {econ.enabled && (
        <>
          <p className="calc-hint">升级费用、干员 / 装备价格取官方数据（{ECON_SOURCE}）；特殊价格：{Object.entries(OP_PRICE).map(([n, p]) => `${n} ${p}`).join('、')}。每回合基础资金官方数据里没有（服务器下发），默认第 1 回合 4、每回合 +1、最多 12。商店栏位 {SHOP_SLOTS.slice(1).join(' / ')}（1–6 级）。</p>
          <NumRow label="每回合资金（第 N 回合）" values={[0, ...income]} from={1} onChange={(v) => set({ income: v.slice(1) })} />
          <NumRow label="升到 N 级的初始花费（之后每回合 -1）" values={econ.upCost} from={2} onChange={(v) => set({ upCost: v })} />
          <div className="seg">
            <button className="btn" onClick={() => set({ upCost: [...UPGRADE_COST_STANDARD] })}>规程 / 标准</button>
            <button className="btn" onClick={() => set({ upCost: [...UPGRADE_COST_FAST] })}>极速</button>
            <button className="btn" onClick={() => set({ income: incomeRule(Math.max(rounds, 14)) })}>资金 4 起 +1 至 12</button>
          </div>
          <NumRow label="各阶干员价格（精锐 = 3 份）" values={econ.price} from={1} roman onChange={(v) => set({ price: v })} />
          <div className="calc-row3">
            <label className="calc-field">初始等级
              <input className="input" type="number" min={1} max={MAX_LEVEL} value={econ.startLevel} onChange={(e) => set({ startLevel: Math.min(MAX_LEVEL, Math.max(1, Number(e.target.value))) })} />
            </label>
            <label className="calc-field" title="理想情况想要的干员直接出现在商店，不用刷新">每回合留给刷新
              <input className="input" type="number" min={0} value={econ.reserve} onChange={(e) => set({ reserve: Math.max(0, Number(e.target.value)) })} />
            </label>
            <label className="calc-field" title="携带装备人数 > 0 时，每回合最多买 1 件（商店只有 1 个装备栏位）">装备单价
              <input className="input" type="number" min={0} value={econ.equipPrice} onChange={(e) => set({ equipPrice: Math.max(0, Number(e.target.value)) })} />
            </label>
          </div>
          <label className="calc-check">
            <input type="checkbox" checked={econ.extras} onChange={(e) => set({ extras: e.target.checked })} />
            计入盟约 / 特质的额外资金和降价：远见每 10 层 +2 资金、80 / 150 层远见干员降价 1 / 2，老鲤每回合 +1 / +2；溯光星源按实际花费算层数
          </label>
          <button className="link-btn" onClick={() => onChange({ ...DEFAULT_ECON, enabled: true })}>恢复默认值</button>
        </>
      )}
    </section>
  );
}

const actText = (a: EconAction) =>
  a.k === 'buy' ? `买 ${a.name}（${TIER_ROMAN[a.tier ?? 1]}，${a.cost}${a.cut ? `，远见 -${a.cut}` : ''}${a.note ? `，${a.note}` : ''}）`
    : a.k === 'band' ? `${a.note}${a.cost ? `（${a.cost}）` : ''}`
    : a.k === 'up' ? `升到 ${a.level} 级（${a.cost}）`
    : a.k === 'free' ? `晋级奖励：免费得 ${a.name}`
    : a.k === 'elite' ? `${a.name} 晋级精锐`
    : a.k === 'equip' ? `买装备（${a.cost}）`
    : `留 ${a.cost} 刷新`;

function EconTable({ sch, team, cfg }: { sch: Schedule; team: SimOp[]; cfg: SimConfig }) {
  const joined = team.filter((t) => Number.isFinite(t.join));
  const allIn = joined.length === team.length ? Math.max(...team.map((t) => t.join)) : null;
  const carry = cfg.goal === 'dps' ? team.find((t) => t.name === cfg.carry) : undefined;
  const wasted = sch.rows.reduce((s, r) => s + r.left, 0);
  return (
    <section className="calc-box">
      <h3>资金与调度中心等级 <small>每回合买谁、什么时候升级</small></h3>
      <div className="calc-kpis">
        <div className="calc-kpi"><span>全员到齐</span><b>{allIn ? `第 ${allIn} 回合` : '到不齐'}</b></div>
        <div className="calc-kpi"><span>调度中心 {MAX_LEVEL} 级</span><b>{(() => { const i = sch.level.indexOf(MAX_LEVEL); return i >= 0 ? `第 ${i + 1} 回合` : `最终 ${sch.level.at(-1)} 级`; })()}</b></div>
        {carry && cfg.elite && <div className="calc-kpi"><span>{carry.name} 精锐</span><b>{Number.isFinite(carry.eliteAt ?? Infinity) ? `第 ${carry.eliteAt} 回合` : '没能精锐'}</b></div>}
        <div className="calc-kpi"><span>没花掉（被清零）的资金</span><b>{wasted}</b></div>
        {sch.rows.some((r) => r.bonus) && <div className="calc-kpi"><span>额外资金合计</span><b>+{sch.rows.reduce((s, r) => s + r.bonus, 0)}</b></div>}
      </div>
      {sch.missing.length > 0 && (
        <p className="calc-hint sim-warn">没买齐：{sch.missing.map((m) => `${m.name}（${m.got}/${m.need} 份，${m.why}）`).join('；')}</p>
      )}
      <div className="sim-scroll">
        <table className="calc-table">
          <thead><tr><th>回合</th><th className="num">资金</th><th className="num">额外</th><th className="num">升下一级</th><th>调度中心</th><th>操作</th><th className="num">剩余</th><th className="num">场上</th></tr></thead>
          <tbody>
            {sch.rows.map((r) => (
              <tr key={r.round}>
                <td>{r.round}</td>
                <td className="num">{r.income}</td>
                <td className="num" title={r.bonusNotes.join('，')}>{r.bonus ? `+${r.bonus}` : ''}{r.bonusNotes.length > 0 && <span className="calc-hint"> {r.bonusNotes.join('，')}</span>}</td>
                <td className="num">{r.upCostStart ?? '—'}</td>
                <td className="sim-nowrap">{r.levelStart === r.levelEnd ? `${r.levelEnd} 级` : `${r.levelStart} → ${r.levelEnd} 级`}</td>
                <td className="sim-acts">{r.actions.length ? r.actions.map((a, i) => <span key={i} className={`sim-act ${a.k}`}>{actText(a)}</span>) : <span className="calc-hint">—</span>}</td>
                <td className="num">{r.left || ''}</td>
                <td className="num">{team.filter((t) => t.join <= r.round).length}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="calc-hint">“升下一级”是该回合开始时的花费（初始值每回合 -1）。{cfg.policy ? '升级时机按参考方案的升本节奏（最早回合），' : '顺序和升级时机由搜索决定：'}{sch.policy.order === 'carryFirst' ? '主 C 优先买满' : sch.policy.order === 'depth' ? '逐个买满' : '先每人一份再补精锐'}，{sch.policy.eager ? '有人等更高阶时先升级' : '能买人先买人'}。</p>
    </section>
  );
}
