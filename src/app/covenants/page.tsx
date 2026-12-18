import type { Metadata } from 'next';
import Link from 'next/link';
import { COVENANTS, COVENANT_KIND_LABEL } from '@/data/covenants';
import { membersOf } from '@/data/operators';
import { TIER_ROMAN, type CovenantKind } from '@/lib/types';
import { Avatar, CovIcon } from '@/components/bits';

export const metadata: Metadata = { title: '盟约速查' };

export default function CovenantsPage() {
  const kinds: CovenantKind[] = ['core', 'extra', 'special'];
  return (
    <main className="wrap">
      <h1 className="page-title">盟约速查</h1>
      <p className="page-sub">
        卫戍协议·规程版本。数据整理自{' '}
        <a href="https://prts.wiki/w/%E5%8D%AB%E6%88%8D%E5%8D%8F%E8%AE%AE%C2%B7%E8%A7%84%E7%A8%8B" target="_blank" rel="noopener noreferrer">PRTS</a>
        ，效果为转述；标「待核实」的条目以游戏内为准。
      </p>
      {kinds.map((k) => (
        <section key={k}>
          <h2 className="sec-title">{COVENANT_KIND_LABEL[k]}<span className="en">{k}</span></h2>
          <div className="cov-grid">
            {COVENANTS.filter((c) => c.kind === k).map((c) => {
              const all = membersOf(c.name);
              const ms = all.filter((o) => !o.pick).sort((a, b) => (a.tier ?? 0) - (b.tier ?? 0));
              const picks = all.filter((o) => o.pick);
              return (
                <div key={c.name} className={`cov ${k}`}>
                  <div className="cov-head">
                    <b className="cov-name"><CovIcon name={c.name} />{c.name}{!c.verified && <span className="unverified">待核实</span>}</b>
                    <span className="cov-target">{c.levels.map((l) => l.n).join(' / ')} 人</span>
                  </div>
                  <div className="levels">{c.levels.map((l) => <div key={l.n}><span>{l.n}</span>{l.text}</div>)}</div>
                  {ms.length > 0 && (
                    <div className="members">
                      {ms.map((o) => (
                        <Link key={o.name} href={`/calc?op=${encodeURIComponent(o.name)}`} className="member" title={`${o.name}${o.tier ? ` ${TIER_ROMAN[o.tier]}阶` : ''} · 点击计算伤害`}>
                          <Avatar name={o.name} tier={o.tier} size="sm" />
                          <span>{o.name}</span>
                        </Link>
                      ))}
                    </div>
                  )}
                  {picks.length > 0 && (
                    <details className="members-pick">
                      <summary>自选编队可加入（{picks.length} 名自持 6★，无特质）</summary>
                      <div className="members">
                        {picks.map((o) => (
                          <Link key={o.name} href={`/calc?op=${encodeURIComponent(o.name)}`} className="member" title={`${o.name} · 自选编队 · 点击计算伤害`}>
                            <Avatar name={o.name} size="sm" />
                            <span>{o.name}</span>
                          </Link>
                        ))}
                      </div>
                    </details>
                  )}
                </div>
              );
            })}
          </div>
        </section>
      ))}
    </main>
  );
}
