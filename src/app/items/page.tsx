import type { Metadata } from 'next';
import { ITEMS } from '@/data/items';
import { TIER_ROMAN } from '@/lib/types';
import { Img, ItemIcon } from '@/components/bits';
import { asset } from '@/lib/assets';

export const metadata: Metadata = { title: '装备速查' };

export default function ItemsPage() {
  const tiers = [...new Set(ITEMS.map((i) => i.tier))].sort();
  return (
    <main className="wrap">
      <h1 className="page-title">装备速查</h1>
      <p className="page-sub">
        卫戍协议·规程版本。数据与图标整理自{' '}
        <a href="https://prts.wiki/w/%E5%8D%AB%E6%88%8D%E5%8D%8F%E8%AE%AE%C2%B7%E8%A7%84%E7%A8%8B/PRTS%E7%9B%9F%E7%BA%A6%E8%AE%B0%E5%BD%95/%E8%A3%85%E5%A4%87%E6%95%B0%E6%8D%AE%E5%BA%93" target="_blank" rel="noopener noreferrer">PRTS 装备数据库</a>
        ；括号内为进阶装备数值，Ⅴ–Ⅵ 阶效果待补充。
      </p>
      {tiers.map((t) => (
        <section key={t}>
          <h2 className="sec-title">{TIER_ROMAN[t]} 阶<span className="en">Tier {t}</span></h2>
          <div className="item-grid">
            {ITEMS.filter((i) => i.tier === t).map((i) => (
              <div key={i.name} className="item-card">
                <ItemIcon name={i.name} tier={i.tier} />
                <div>
                  <div className="item-card-head">
                    <b>{i.name}</b>
                    {i.price !== undefined && (
                      <span className="price" title="售价"><Img src={asset('icons', '资金')} className="fund-icon" />{i.price}</span>
                    )}
                  </div>
                  <p>{i.effect || <span className="unverified">效果待补充</span>}</p>
                </div>
              </div>
            ))}
          </div>
        </section>
      ))}
    </main>
  );
}
