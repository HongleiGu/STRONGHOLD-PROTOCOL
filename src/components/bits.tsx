'use client';

import { Fragment, useEffect, useRef, useState, type ReactNode } from 'react';
import { findCovenant } from '@/data/covenants';
import { OPERATORS } from '@/data/operators';
import { findItem } from '@/data/items';
import { TIER_ROMAN } from '@/lib/types';
import { asset } from '@/lib/assets';

/** ==高亮== 与 **加粗** */
export function Rich({ text }: { text?: string }) {
  if (!text) return null;
  const parts: ReactNode[] = [];
  const re = /==(.+?)==|\*\*(.+?)\*\*/g;
  let last = 0;
  let m: RegExpExecArray | null;
  while ((m = re.exec(text))) {
    if (m.index > last) parts.push(text.slice(last, m.index));
    parts.push(m[1] !== undefined ? <mark key={m.index}>{m[1]}</mark> : <b key={m.index}>{m[2]}</b>);
    last = re.lastIndex;
  }
  if (last < text.length) parts.push(text.slice(last));
  return <>{parts.map((p, i) => <Fragment key={i}>{p}</Fragment>)}</>;
}

/** 只在图片加载成功时显示；服务端渲染时图片可能在水合前就已加载或失败，所以挂载后再检查一次 */
export function Img({ src, className, alt = '' }: { src: string; className?: string; alt?: string }) {
  const ref = useRef<HTMLImageElement>(null);
  const [ok, setOk] = useState(false);
  useEffect(() => {
    const img = ref.current;
    if (img?.complete) setOk(img.naturalWidth > 0);
  }, [src]);
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img ref={ref} src={src} alt={alt} className={className} loading="lazy"
      style={{ visibility: ok ? 'visible' : 'hidden' }}
      onLoad={() => setOk(true)} onError={() => setOk(false)} />
  );
}


export function CovIcon({ name, className = 'cov-icon' }: { name: string; className?: string }) {
  return <Img src={asset('covenants', name)} className={className} />;
}

export function CovChip({ name, extra }: { name: string; extra?: string | number }) {
  const c = findCovenant(name);
  const kind = c?.kind ?? 'unknown';
  const title = c ? `${c.name}（${c.levels.map((l) => l.n).join('/')}）` : name;
  return (
    <span className={`chip chip-${kind}`} title={title}>
      {c && <CovIcon name={name} className="chip-icon" />}
      {name}
      {extra !== undefined && extra !== '' && <i>{extra}</i>}
    </span>
  );
}

/** 头像：public/avatars/名字.png，没有时显示文字头像 */
export function Avatar({ name, tier, size = '' }: { name: string; tier?: number; size?: '' | 'sm' | 'lg' }) {
  return (
    <span className={`avatar ${tier ? `tier-${tier}` : ''} ${size}`} title={name}>
      <span className="avatar-fallback">{[...name][0] ?? '?'}</span>
      <Img src={asset('avatars', name)} />
      {tier ? <span className="avatar-tier">{TIER_ROMAN[tier]}</span> : null}
    </span>
  );
}

export function OpCell({ name, tier, note, generic, showCov = true }: {
  name: string; tier?: number; note?: string; generic?: boolean; showCov?: boolean;
}) {
  const op = OPERATORS[name];
  const t = tier ?? op?.tier;
  return (
    <div className={`op ${generic ? 'generic' : ''}`}>
      <Avatar name={generic ? '?' : name} tier={t} />
      <div className="name">{name}</div>
      {showCov && op?.covenants.length ? (
        <div className="covs">{op.covenants.map((c) => <CovChip key={c} name={c} />)}</div>
      ) : null}
      {note && <div className="note">{note}</div>}
    </div>
  );
}

/** 装备图标：没有图片时显示「装」 */
export function ItemIcon({ name, tier }: { name: string; tier?: number }) {
  return (
    <span className={`item-icon ${tier ? `it-${tier}` : ''}`}>
      <span className="item-fallback">装</span>
      <Img src={asset('items', name)} />
    </span>
  );
}

/** 推荐购买里既可能是干员也可能是装备 */
export function BuyCell({ name }: { name: string }) {
  if (OPERATORS[name]) return <OpCell name={name} showCov={false} />;
  const it = findItem(name);
  return (
    <div className="op mini-item" title={it?.effect || name}>
      <ItemIcon name={name} tier={it?.tier} />
      <div className="name">{name}</div>
    </div>
  );
}

export function ItemTag({ name }: { name: string }) {
  const it = findItem(name);
  return (
    <span className="item" title={it?.effect || '效果待补充'}>
      <ItemIcon name={name} tier={it?.tier} />
      <span className="item-text">
        {it ? <em>{TIER_ROMAN[it.tier]}</em> : null}
        {name}
      </span>
    </span>
  );
}
