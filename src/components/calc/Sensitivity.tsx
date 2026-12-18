'use client';

/*
 * 盟约层数边际收益（数值偏导）：
 *   f(L) = 只改变某个盟约的层数、其他设置不变时的输出指标
 *   ∂f/∂L ≈ f(L+1) − f(L)；曲线用 5 层平均 (f(L+5) − f(L)) / 5 去掉“每 N 层 +1%”的锯齿
 * 加点建议：把额外层数按 5 层一份贪心分配，每次给当前（考虑已分配部分后）收益最高的盟约。
 */
import { useDeferredValue, useMemo, useState } from 'react';
import { fmt } from '@/lib/calc';
import type { CalcOp, CalcState } from '@/lib/calcEffects';
import { CovIcon } from '@/components/bits';
import { compute } from './compute';

type Metric = 'avg' | 'skill' | 'normal' | 'total';
const METRIC_LABEL: Record<Metric, string> = { avg: '循环平均 DPS', skill: '技能期间 DPS', normal: '普攻 DPS', total: '战斗总伤' };

/* 分类色（固定顺序，跟随盟约本身） */
const SERIES = ['#257de0', '#f47230', '#00b894', '#f2a600', '#ee7fac', '#008a17', '#6a4ce2', '#ec4647'];
const CHUNK = 5;

function metricOf(op: CalcOp, st: CalcState, m: Metric) {
  const { r } = compute(op, st);
  switch (m) {
    case 'skill': return r.skill?.dps ?? r.normal.dps;
    case 'normal': return r.normal.dps;
    case 'total': return r.cycle?.fightTotal ?? r.normal.dps * st.fightTime;
    default: return r.cycle?.avgDps ?? r.normal.dps;
  }
}

const withLayers = (st: CalcState, add: Record<string, number>): CalcState => ({
  ...st,
  covs: Object.fromEntries(Object.entries(st.covs).map(([k, v]) => [k, add[k] !== undefined ? { ...v, layers: add[k] } : v])),
});

interface Series {
  cov: string; color: string; cur: number;
  f: number[]; // f[L], L = 0..max
  d1: number; d10: number; base: number;
  jump?: { at: number; gain: number };
  flatFrom?: number;
}

export function Sensitivity({ op, st: live }: { op: CalcOp; st: CalcState }) {
  const st = useDeferredValue(live);
  const [metric, setMetric] = useState<Metric>('avg');
  const [budget, setBudget] = useState(30);
  const [view, setView] = useState<'marginal' | 'value'>('marginal');
  const [hover, setHover] = useState<number | null>(null);

  const active = Object.entries(st.covs).filter(([, v]) => v.level > 0).map(([k]) => k);
  const colorOf = (c: string) => SERIES[Object.keys(st.covs).indexOf(c) % SERIES.length];

  const series = useMemo<Series[]>(() => {
    const maxCur = Math.max(0, ...active.map((c) => st.covs[c].layers));
    const max = Math.min(200, Math.max(60, maxCur + 50));
    return active.map((cov) => {
      const cur = st.covs[cov].layers;
      const f = Array.from({ length: max + CHUNK + 1 }, (_, L) => metricOf(op, withLayers(st, { [cov]: L }), metric));
      const base = f[cur];
      const d1 = f[cur + 1] - base;
      const d10 = ((f[cur + 10] ?? f.at(-1)!) - base) / 10;
      // 跳变：单层收益远大于附近平均
      let jump: Series['jump'];
      for (let L = cur; L < max; L++) {
        const g = f[L + 1] - f[L];
        const avg = (f[Math.min(L + 6, f.length - 1)] - f[Math.max(0, L - 5)]) / 11;
        if (g > Math.max(avg * 3, base * 0.005)) { jump = { at: L + 1, gain: g }; break; }
      }
      // 封顶：之后再加层数不再增长
      let flatFrom: number | undefined;
      for (let L = cur; L < max; L++) {
        if (f[max] - f[L] < Math.max(1e-6, base * 1e-5)) { flatFrom = L; break; }
      }
      return { cov, color: colorOf(cov), cur, f, d1, d10, base, jump, flatFrom };
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [op, st, metric, active.join()]);

  /* 贪心分配 */
  const plan = useMemo(() => {
    if (!active.length || budget <= 0) return null;
    const add: Record<string, number> = {};
    const steps: { cov: string; gain: number }[] = [];
    const layers = () => Object.fromEntries(active.map((c) => [c, st.covs[c].layers + (add[c] ?? 0)]));
    let cur = metricOf(op, st, metric);
    const start = cur;
    for (let i = 0; i < Math.floor(budget / CHUNK); i++) {
      let best: { cov: string; val: number } | null = null;
      for (const c of active) {
        const L = layers();
        L[c] += CHUNK;
        const v = metricOf(op, withLayers(st, L), metric);
        if (!best || v > best.val) best = { cov: c, val: v };
      }
      if (!best || best.val - cur <= 1e-9) break;
      steps.push({ cov: best.cov, gain: best.val - cur });
      add[best.cov] = (add[best.cov] ?? 0) + CHUNK;
      cur = best.val;
    }
    return { add, steps, start, end: cur };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [op, st, metric, budget, active.join()]);

  if (!active.length) {
    return (
      <section className="calc-box">
        <h3>盟约层数边际收益</h3>
        <p className="calc-hint">先在左侧激活至少一个盟约（选档位并填层数），这里会算出每多 1 层能多打多少伤害，以及额外层数该怎么分配。</p>
      </section>
    );
  }

  const ranked = [...series].sort((a, b) => b.d10 - a.d10);
  const top = ranked[0], second = ranked[1];
  // 何时转投：top 的 5 层平均收益降到 second 当前收益以下的位置
  let switchAt: number | undefined;
  if (top && second && second.d10 > 0) {
    for (let L = top.cur; L + CHUNK < top.f.length; L++) {
      if ((top.f[L + CHUNK] - top.f[L]) / CHUNK < second.d10) { switchAt = L; break; }
    }
  }

  return (
    <section className="calc-box">
      <h3>盟约层数边际收益 <small>∂（{METRIC_LABEL[metric]}）/ ∂层数：其他设置不变，只给某个盟约加层数</small></h3>
      <div className="sens-controls">
        <label className="calc-field">指标
          <select value={metric} onChange={(e) => setMetric(e.target.value as Metric)}>
            {(Object.keys(METRIC_LABEL) as Metric[]).map((m) => <option key={m} value={m}>{m === 'total' ? `${live.fightTime} 秒总伤` : METRIC_LABEL[m]}</option>)}
          </select>
        </label>
        <label className="calc-field">图表
          <select value={view} onChange={(e) => setView(e.target.value as 'marginal' | 'value')}>
            <option value="marginal">每层收益（边际）</option>
            <option value="value">指标随层数变化</option>
          </select>
        </label>
        <label className="calc-field">额外可分配层数
          <input className="input" type="number" min={0} step={CHUNK} value={budget} onChange={(e) => setBudget(Math.max(0, Number(e.target.value)))} />
        </label>
      </div>

      <table className="calc-table sens-table">
        <thead>
          <tr><th>盟约</th><th className="num">当前层数</th><th className="num">+1 层</th><th className="num">+10 层（每层平均）</th><th className="num">每层相对提升</th><th>提示</th></tr>
        </thead>
        <tbody>
          {ranked.map((s, i) => (
            <tr key={s.cov}>
              <td><i className="sens-dot" style={{ background: s.color }} /> <CovIcon name={s.cov} /> {s.cov}{i === 0 && s.d10 > 0 && <span className="calc-tag">最优</span>}</td>
              <td className="num">{s.cur}</td>
              <td className="num">{s.d1 >= 0 ? '+' : ''}{fmt(s.d1, 2)}</td>
              <td className="num">{s.d10 >= 0 ? '+' : ''}{fmt(s.d10, 2)}</td>
              <td className="num">{s.base ? `${fmt((s.d10 / s.base) * 100, 2)}%` : '—'}</td>
              <td className="sens-tip">
                {s.d10 <= 1e-9 && s.d1 <= 1e-9 ? '加层数对此干员没有收益' : ''}
                {s.jump && s.jump.at > s.cur + 1 ? `第 ${s.jump.at} 层有跳变（+${fmt(s.jump.gain, 1)}）` : ''}
                {s.flatFrom !== undefined && s.d10 > 0 ? ` ${s.flatFrom} 层后封顶` : ''}
              </td>
            </tr>
          ))}
        </tbody>
      </table>

      <SensChart series={series} view={view} hover={hover} setHover={setHover} label={METRIC_LABEL[metric]} />

      <div className="sens-advice">
        {top && top.d10 > 0 ? (
          <p>
            现在每多 1 层，<b>{top.cov}</b> 收益最高（约 +{fmt(top.d10, 1)}，{fmt((top.d10 / top.base) * 100, 2)}%）。
            {second && second.d10 > 0 && (switchAt !== undefined
              ? <> 当 {top.cov} 加到约 <b>{switchAt} 层</b> 后，它的每层收益会低于 {second.cov}（停在 {second.cur} 层时）的 +{fmt(second.d10, 1)}，此时应转投 {second.cov}。</>
              : <> 在图表范围内（到 {top.f.length - 1 - CHUNK} 层），{top.cov} 的每层收益一直高于 {second.cov} 在 {second.cur} 层时的 +{fmt(second.d10, 1)}，可以继续堆 {top.cov}。</>)}
          </p>
        ) : <p>当前激活的盟约再加层数都不会提升这个指标。</p>}
        {plan && plan.steps.length > 0 && (
          <>
            <p>额外 {budget} 层的贪心分配（每 {CHUNK} 层一份，每次投给当前收益最高的盟约，已考虑加成之间的相互稀释）：</p>
            <div className="sens-plan">
              {plan.steps.map((x, i) => (
                <span key={i} style={{ borderLeftColor: colorOf(x.cov) }} title={`第 ${i + 1} 份 → ${x.cov}，+${fmt(x.gain, 1)}`}>{x.cov}</span>
              ))}
            </div>
            <p className="calc-hint">
              结果：{Object.entries(plan.add).map(([c, n]) => `${c} +${n}`).join('，')}；
              {METRIC_LABEL[metric]} {fmt(plan.start, 1)} → <b>{fmt(plan.end, 1)}</b>（+{fmt(((plan.end - plan.start) / plan.start) * 100, 1)}%）。
              实际层数来自干员特质和装备，不一定能随意分配，这里只作为“优先堆哪个”的参考。
            </p>
          </>
        )}
      </div>
    </section>
  );
}

/** 1 / 2 / 5 × 10^n 的整齐刻度 */
function niceStep(raw: number) {
  if (!(raw > 0)) return 1;
  const p = 10 ** Math.floor(Math.log10(raw));
  const m = raw / p;
  return (m <= 1 ? 1 : m <= 2 ? 2 : m <= 5 ? 5 : 10) * p;
}

/* ---------- 折线图：边际收益 / 指标值 ---------- */
function SensChart({ series, view, hover, setHover, label }: {
  series: Series[]; view: 'marginal' | 'value'; hover: number | null; setHover: (x: number | null) => void; label: string;
}) {
  const W = 720, H = 240, PL = 56, PR = 96, PT = 12, PB = 30;
  const maxL = Math.min(...series.map((s) => s.f.length - 1 - CHUNK));
  const ys = (s: Series) => Array.from({ length: maxL + 1 }, (_, L) =>
    view === 'marginal' ? (s.f[L + CHUNK] - s.f[L]) / CHUNK : s.f[L]);
  const data = series.map((s) => ({ s, y: ys(s) }));
  const all = data.flatMap((d) => d.y);
  let yMin = view === 'marginal' ? Math.min(0, ...all) : Math.min(...all);
  let yMax = Math.max(...all);
  if (yMax - yMin < 1e-9) { yMax += 1; yMin -= view === 'marginal' ? 0 : 1; }
  const x = (L: number) => PL + (L / maxL) * (W - PL - PR);
  const y = (v: number) => PT + (1 - (v - yMin) / (yMax - yMin)) * (H - PT - PB);
  const ys0 = niceStep((yMax - yMin) / 4);
  yMin = Math.floor(yMin / ys0 + 1e-9) * ys0; yMax = Math.ceil(yMax / ys0 - 1e-9) * ys0;
  const ticks = Array.from({ length: Math.round((yMax - yMin) / ys0) + 1 }, (_, i) => yMin + ys0 * i);
  const xs0 = niceStep(maxL / 6);
  const xt = Array.from({ length: Math.floor(maxL / xs0) + 1 }, (_, i) => i * xs0);

  // 末端标签避让
  const ends = data.map((d) => ({ cov: d.s.cov, color: d.s.color, yy: y(d.y[maxL]) })).sort((a, b) => a.yy - b.yy);
  for (let i = 1; i < ends.length; i++) if (ends[i].yy - ends[i - 1].yy < 14) ends[i].yy = ends[i - 1].yy + 14;

  const onMove = (e: React.MouseEvent<SVGSVGElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    const px = ((e.clientX - r.left) / r.width) * W;
    const L = Math.round(((px - PL) / (W - PL - PR)) * maxL);
    setHover(L >= 0 && L <= maxL ? L : null);
  };

  return (
    <div className="sens-chart">
      <div className="sens-legend">
        {series.map((s) => <span key={s.cov}><i style={{ background: s.color }} />{s.cov}（当前 {s.cur} 层）</span>)}
        <em>{view === 'marginal' ? `纵轴：每多 1 层增加的${label}（${CHUNK} 层平均）` : `纵轴：${label}`}；横轴：该盟约层数；圆点 = 当前层数</em>
      </div>
      <svg viewBox={`0 0 ${W} ${H}`} onMouseMove={onMove} onMouseLeave={() => setHover(null)} role="img" aria-label="盟约层数边际收益曲线">
        {ticks.map((t) => (
          <g key={t}>
            <line x1={PL} x2={W - PR} y1={y(t)} y2={y(t)} className="grid" />
            <text x={PL - 6} y={y(t) + 4} className="tick" textAnchor="end">{fmt(t, ys0 < 1 ? 2 : 0)}</text>
          </g>
        ))}
        {xt.map((t) => <text key={t} x={x(t)} y={H - 10} className="tick" textAnchor="middle">{t}</text>)}
        {data.map(({ s, y: v }) => (
          <g key={s.cov}>
            <polyline fill="none" stroke={s.color} strokeWidth={2} strokeLinejoin="round"
              points={v.map((val, L) => `${x(L)},${y(val)}`).join(' ')} />
            {s.cur <= maxL && <circle cx={x(s.cur)} cy={y(v[s.cur])} r={4.5} fill={s.color} stroke="#fff" strokeWidth={2} />}
          </g>
        ))}
        {ends.map((e) => <text key={e.cov} x={W - PR + 6} y={e.yy + 4} className="end-label">{e.cov}</text>)}
        {hover !== null && (
          <g>
            <line x1={x(hover)} x2={x(hover)} y1={PT} y2={H - PB} className="cross" />
            {data.map(({ s, y: v }) => <circle key={s.cov} cx={x(hover)} cy={y(v[hover])} r={4} fill={s.color} stroke="#fff" strokeWidth={2} />)}
          </g>
        )}
      </svg>
      {hover !== null && (
        <div className="sens-tooltip" style={{ left: `${(x(hover) / W) * 100}%` }}>
          <b>{hover} 层</b>
          {data.map(({ s, y: v }) => (
            <span key={s.cov}><i style={{ background: s.color }} />{s.cov}：{view === 'marginal' ? `+${fmt(v[hover], 2)}/层` : fmt(v[hover], 1)}</span>
          ))}
        </div>
      )}
    </div>
  );
}
