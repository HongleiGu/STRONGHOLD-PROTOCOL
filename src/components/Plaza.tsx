'use client';

import Link from 'next/link';
import { useMemo, useState } from 'react';
import { OPERATORS } from '@/data/operators';
import type { Strategy } from '@/lib/types';
import { Avatar, CovChip } from './bits';

export function Plaza({ strategies }: { strategies: Strategy[] }) {
  const [q, setQ] = useState('');
  const [cov, setCov] = useState<string | null>(null);
  const [diff, setDiff] = useState<string | null>(null);

  const covs = useMemo(() => [...new Set(strategies.flatMap((s) => s.covenants.core.map((c) => c.name)))], [strategies]);
  const diffs = useMemo(() => [...new Set(strategies.flatMap((s) => s.difficulty))], [strategies]);

  const list = strategies.filter((s) => {
    if (cov && !s.covenants.core.some((c) => c.name === cov)) return false;
    if (diff && !s.difficulty.includes(diff)) return false;
    if (q) {
      const hay = [s.title, s.subtitle, s.summary, s.author, s.carry?.alias, s.carry?.name, ...s.tags,
        ...s.coreOps.map((o) => o.name), ...s.keyOps.map((o) => o.name)].join(' ');
      if (!hay.includes(q.trim())) return false;
    }
    return true;
  });

  const Buttons = ({ values, value, set }: { values: string[]; value: string | null; set: (v: string | null) => void }) => (
    <>
      <button className={`filter-btn ${value === null ? 'on' : ''}`} onClick={() => set(null)}>全部</button>
      {values.map((v) => (
        <button key={v} className={`filter-btn ${value === v ? 'on' : ''}`} onClick={() => set(v)}>{v}</button>
      ))}
    </>
  );

  return (
    <>
      <section className="filters">
        <div className="filter-row"><label>搜索</label>
          <input className="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="攻略名 / 干员 / 标签" />
          <Link className="btn primary" href="/editor">＋ 写攻略</Link>
        </div>
        <div className="filter-row"><label>核心盟约</label><Buttons values={covs} value={cov} set={setCov} /></div>
        <div className="filter-row"><label>难度</label><Buttons values={diffs} value={diff} set={setDiff} /></div>
      </section>

      <div className="grid">
        {list.length === 0 && <div className="empty">没有符合条件的攻略</div>}
        {list.map((s) => (
          <Link key={s.id} className="card" href={`/s/${s.id}`}>
            <h3>{s.title}{s.draft && <span className="chip chip-tag" style={{ marginLeft: 8 }}>草稿</span>}</h3>
            {s.subtitle && <p className="sub">{s.subtitle}</p>}
            <div>
              {s.difficulty.map((d) => <span key={d} className="chip chip-diff">{d}</span>)}
              {s.covenants.core.map((c) => <CovChip key={c.name} name={c.name} extra={c.target} />)}
              {s.covenants.extra.map((c) => <CovChip key={c.name} name={c.name} />)}
            </div>
            <div className="ops">{s.coreOps.map((o) => <Avatar key={o.name} name={o.name} tier={OPERATORS[o.name]?.tier} />)}</div>
            {s.tags.length > 0 && <div>{s.tags.map((t) => <span key={t} className="chip chip-tag">#{t}</span>)}</div>}
            <div className="meta">
              <span>{s.carry?.alias || s.carry?.name ? `C位：${s.carry.alias ?? ''}${s.carry.name ? `（${s.carry.name}）` : ''}` : ''}</span>
              <span>{s.author} {s.updated}</span>
            </div>
          </Link>
        ))}
      </div>
    </>
  );
}
