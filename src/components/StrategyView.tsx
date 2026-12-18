import type { ReactNode } from 'react';
import { findCovenant } from '@/data/covenants';
import { OPERATORS } from '@/data/operators';
import { groupByTier } from '@/lib/strategy';
import { PHASE_LABEL, TIER_ROMAN, type CovenantPick, type OpPick, type Strategy } from '@/lib/types';
import { Avatar, BuyCell, CovChip, CovIcon, ItemTag, OpCell, Rich } from './bits';
import { MapView } from './MapGrid';
import { bandByLeader } from '@/data/bands';
import { GUIDE_PLANS } from '@/data/guidePlans';

export const SECTIONS = [
  ['overview', '概览'],
  ['covenants', '主要盟约'],
  ['core-ops', '核心干员'],
  ['key-ops', '关键干员'],
  ['optional-ops', '其他可选牌'],
  ['items', '装备选择'],
  ['ideas', '打法思路'],
  ['rounds', '全局流程'],
  ['map', '地图站位'],
  ['tips', '注意事项'],
] as const;

function Section({ id, title, en, hint, children }: { id: string; title: string; en: string; hint?: string; children: ReactNode }) {
  return (
    <section id={id}>
      <h2 className="sec-title">
        {title}<span className="en">{en}</span>{hint && <span className="hint">{hint}</span>}
      </h2>
      {children}
    </section>
  );
}

const Todo = ({ what }: { what: string }) => <div className="placeholder">{what}待补充</div>;

function CovCard({ c, kind }: { c: CovenantPick; kind: string }) {
  const def = findCovenant(c.name);
  return (
    <div className={`cov ${kind}`}>
      <div className="cov-head">
        <b className="cov-name"><CovIcon name={c.name} />{c.name}</b>
        {c.target ? <span className="cov-target">目标 <strong>{c.target}</strong> 人</span> : null}
      </div>
      {c.note && <p><Rich text={c.note} /></p>}
      {def && (
        <div className="levels">
          {def.levels.map((l) => <div key={l.n}><span>{l.n}</span>{l.text}</div>)}
          {!def.verified && <span className="unverified">效果待核实</span>}
        </div>
      )}
    </div>
  );
}

function TierTable({ picks }: { picks: OpPick[] }) {
  if (!picks.length) return <Todo what="" />;
  return (
    <div className="tiers">
      {groupByTier(picks).map(([tier, ops]) => (
        <div key={tier} className={`tier-row t${tier}`}>
          <div className="tier-label">{tier ? `${TIER_ROMAN[tier]} 阶` : '其他'}</div>
          <div className="tier-ops">
            {ops.map((o, i) => <OpCell key={`${o.name}-${i}`} name={o.name} tier={o.tier} note={o.note} generic={o.generic} />)}
          </div>
        </div>
      ))}
    </div>
  );
}

export function StrategyView({ s }: { s: Strategy }) {
  const cv = s.covenants;
  const band = s.band ? bandByLeader(s.band) : undefined;
  const plan = GUIDE_PLANS.find((g) => g.strategy === s.id);
  return (
    <>
      <section id="overview" className="hero">
        <h1>{s.title || '（未命名）'}{s.draft && <span className="chip chip-tag" style={{ marginLeft: 12 }}>草稿</span>}</h1>
        {s.subtitle && <div className="subtitle">{s.subtitle}</div>}
        <div className="kv">
          {(s.carry?.alias || s.carry?.name) && (
            <span><b>C位</b>{s.carry.alias}{s.carry.name && `（${s.carry.name}）`}{s.carry.note && <span className="unverified">{s.carry.note}</span>}</span>
          )}
          {s.band && <span><b>策略</b>{band ? `${band.leader}【${band.title}】` : s.band}</span>}
          <span><b>难度</b>{s.difficulty.join(' / ') || '—'}</span>
          <span><b>作者</b>{s.author || '—'}</span>
          <span><b>来源</b>{s.source?.url
            ? <a href={s.source.url} target="_blank" rel="noopener noreferrer">{s.source.name || s.source.url}</a>
            : s.source?.name || '—'}</span>
          <span><b>更新</b>{s.updated || '—'}</span>
        </div>
        {s.tags.length > 0 && <div style={{ marginTop: 8 }}>{s.tags.map((t) => <span key={t} className="chip chip-tag">#{t}</span>)}</div>}
        {s.summary && <p className="summary"><Rich text={s.summary} /></p>}
        {band && <p className="band-desc"><b>{band.leader}【{band.title}】</b>（初始生命值 {band.hp}）：{band.desc}</p>}
        {plan && <p className="band-desc"><a href={`/sim?guide=${plan.id}`}>在理想模拟里打开这套阵容 →</a>（按攻略的升本节奏算每回合资金、层数和主 C 伤害）</p>}
      </section>

      <Section id="covenants" title="主要盟约" en="Covenants">
        {cv.core.length || cv.extra.length ? (
          <>
            {cv.core.length > 0 && <><div className="sub-label">核心盟约</div>
              <div className="cov-grid">{cv.core.map((c, i) => <CovCard key={i} c={c} kind="core" />)}</div></>}
            {cv.extra.length > 0 && <><div className="sub-label">附加 / 特殊盟约</div>
              <div className="cov-grid">{cv.extra.map((c, i) => <CovCard key={i} c={c} kind="extra" />)}</div></>}
          </>
        ) : <Todo what="盟约" />}
      </Section>

      <Section id="core-ops" title="核心干员" en="Core Operator">
        {s.coreOps.length ? (
          <div className="core-ops">
            {s.coreOps.map((o, i) => {
              const op = OPERATORS[o.name];
              const effect = o.effect || [op?.trait, op?.traitElite && `精锐：${op.traitElite}`].filter(Boolean).join('\n');
              return (
                <div key={i} className="core-op">
                  <Avatar name={o.name} tier={op?.tier} size="lg" />
                  <div>
                    <h4>{o.name}</h4>
                    <div>{op?.covenants.map((c) => <CovChip key={c} name={c} />)}</div>
                    {effect && <div className="effect"><Rich text={effect} /></div>}
                    {o.why && <div className="why"><Rich text={o.why} /></div>}
                  </div>
                </div>
              );
            })}
          </div>
        ) : <Todo what="核心干员" />}
      </Section>

      <Section id="key-ops" title="关键干员" en="Key" hint="*优先级最高，优先寻找购买"><TierTable picks={s.keyOps} /></Section>
      <Section id="optional-ops" title="其他可选牌" en="Optional" hint="*优先级不高，有余钱可酌情抓取"><TierTable picks={s.optionalOps} /></Section>

      <Section id="items" title="装备选择" en="Loadout">
        {s.items.combat.length || s.items.growth.length ? (
          <div className="items">
            <div className="lbl">战斗装备</div>
            <div className="list combat">{s.items.combat.map((x) => <ItemTag key={x} name={x} />)}</div>
            <div className="lbl">发育装备</div>
            <div className="list growth">{s.items.growth.map((x) => <ItemTag key={x} name={x} />)}</div>
          </div>
        ) : <Todo what="装备" />}
      </Section>

      <Section id="ideas" title="打法思路" en="Idea">
        {s.ideas.length ? <div className="ideas">{s.ideas.map((p, i) => <p key={i}><Rich text={p} /></p>)}</div> : <Todo what="打法思路" />}
      </Section>

      <Section id="rounds" title="全局流程" en="Global Process">
        {s.rounds.length ? (
          <div className="rounds">
            {s.rounds.map((r, i) => (
              <div key={i} className={`round ${r.phase}`}>
                <div className="round-label">第{r.range}回合<small>{PHASE_LABEL[r.phase]}</small></div>
                <div className="round-body">
                  <ul>{r.points.filter((p) => p.trim()).map((p, j) => <li key={j}><Rich text={p} /></li>)}</ul>
                  {r.buys && r.buys.length > 0 && (
                    <div className="buys">
                      {r.buysNote && <div className="buys-note"><Rich text={r.buysNote} /></div>}
                      <div className="ops">{r.buys.map((b, j) => <BuyCell key={j} name={b} />)}</div>
                    </div>
                  )}
                </div>
              </div>
            ))}
          </div>
        ) : <Todo what="回合流程" />}
      </Section>

      <Section id="map" title="地图站位" en="Deployment">
        {s.maps.length ? (
          <div className="maps">{s.maps.map((m, i) => <MapView key={i} map={m} />)}</div>
        ) : <Todo what="站位图" />}
      </Section>

      <Section id="tips" title="注意事项" en="Tips">
        {s.tips.length ? <ul className="tips">{s.tips.map((t, i) => <li key={i}><Rich text={t} /></li>)}</ul> : <Todo what="注意事项" />}
      </Section>
    </>
  );
}
