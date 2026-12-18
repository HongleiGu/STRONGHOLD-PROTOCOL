'use client';

import { findBattlefield, mapImage, normFieldNo, prtsImageUrl } from '@/data/battlefields';
import type { Dir, MapUnit, StrategyMap } from '@/lib/types';
import { Avatar, Img } from './bits';

export const TILE_CLASS: Record<string, string> = { '.': 'g', '#': 'h', x: 'x', R: 'r', B: 'b', ' ': 'n' };
export const TILE_LABEL: Record<string, string> = { '.': '普通格', '#': '高台', x: '不可部署', R: '红门', B: '蓝门', ' ': '无' };
export const ARROW: Record<Dir, string> = { up: '↑', down: '↓', left: '←', right: '→' };
export const DIR_LABEL: Record<Dir, string> = { up: '朝上', down: '朝下', left: '朝左', right: '朝右' };

export const mapCols = (m: StrategyMap) => Math.max(1, ...m.tiles.map((r) => r.length));
export const rowLabel = (r: number) => String.fromCharCode(65 + r);
/** 坐标，例如 B3 */
export const coord = (r: number, c: number) => `${rowLabel(r)}${c + 1}`;

/** 有备注的干员按位置排序后编号，格子里显示编号，下方列表对应 */
export const sortedUnits = (units: MapUnit[]) => [...units].sort((a, b) => a.r - b.r || a.c - b.c);

export function MapGrid({ map, onCell, selected }: {
  map: StrategyMap;
  onCell?: (r: number, c: number) => void;
  selected?: { r: number; c: number } | null;
}) {
  const cols = mapCols(map);
  const units = sortedUnits(map.units);
  const unitAt = new Map(units.map((u, i) => [`${u.r},${u.c}`, { u, no: i + 1 }]));
  return (
    <div className={`map-grid ${onCell ? 'editable' : ''}`} style={{ gridTemplateColumns: `22px repeat(${cols}, 58px)` }}>
      <div />
      {Array.from({ length: cols }, (_, c) => <div key={`h${c}`} className="axis">{c + 1}</div>)}
      {map.tiles.flatMap((row, r) => [
        <div key={`r${r}`} className="axis">{rowLabel(r)}</div>,
        ...Array.from({ length: cols }, (_, c) => {
          const ch = row[c] ?? '.';
          const hit = unitAt.get(`${r},${c}`);
          const sel = selected && selected.r === r && selected.c === c;
          return (
            <div key={`${r}-${c}`} className={`tile ${TILE_CLASS[ch] ?? 'g'} ${hit ? 'has-unit' : ''} ${sel ? 'selected' : ''}`}
              title={hit ? `${coord(r, c)} ${hit.u.name}${hit.u.note ? `：${hit.u.note}` : ''}` : coord(r, c)}
              onClick={onCell ? () => onCell(r, c) : undefined}>
              {(ch === 'R' || ch === 'B') && !hit ? ch : null}
              {hit && (
                <>
                  <Avatar name={hit.u.name} size="sm" />
                  <span className="unit-name">{hit.u.name}</span>
                  {hit.u.dir && <span className={`dir dir-${hit.u.dir}`}>{ARROW[hit.u.dir]}</span>}
                  <span className="unit-no">{hit.no}</span>
                </>
              )}
            </div>
          );
        }),
      ])}
    </div>
  );
}

export function MapLegend({ map }: { map: StrategyMap }) {
  const used = new Set(map.tiles.join('').split(''));
  const items = (['#', 'x', 'R', 'B'] as const).filter((ch) => used.has(ch));
  if (!items.length) return null;
  const color: Record<string, string> = { '#': '#8e9a96', x: '#3a3d3c', R: '#d9534f', B: '#3b82c4' };
  return (
    <div className="legend">
      {items.map((ch) => <span key={ch} style={{ ['--c' as string]: color[ch] }}>{TILE_LABEL[ch]}</span>)}
    </div>
  );
}

/** 战场信息条：编号 / 场地 / 机制 / 原图链接 */
export function BattlefieldInfo({ map }: { map: StrategyMap }) {
  const bf = findBattlefield(map.battlefield);
  if (!map.battlefield && !map.kind) return null;
  return (
    <div className="bf-info">
      {map.battlefield && <span className="chip chip-diff">战场 #{map.battlefield}</span>}
      {map.kind && <span className="chip chip-tag">{map.kind}</span>}
      {map.battlefield && <span className="chip chip-tag">场地{normFieldNo(map.fieldNo)}</span>}
      {bf && <span className="bf-feature">{bf.feature}</span>}
      {map.battlefield && (
        <a href={prtsImageUrl(map.battlefield, map.fieldNo)} target="_blank" rel="noopener noreferrer">PRTS ↗</a>
      )}
    </div>
  );
}

/** 战场地图图片（来自 PRTS），点开看大图 */
export function MapPicture({ map, className = 'map-picture' }: { map: StrategyMap; className?: string }) {
  if (!map.battlefield) return null;
  const src = mapImage(map.battlefield, map.fieldNo);
  return (
    <a className={className} href={src} target="_blank" rel="noopener noreferrer" title="查看大图">
      <Img src={src} alt={`战场 #${map.battlefield} 场地${normFieldNo(map.fieldNo)}`} />
    </a>
  );
}

/** 展示用：标题 + 战场信息 + 地图图片 + 格子 + 站位列表 */
export function MapView({ map }: { map: StrategyMap }) {
  const units = sortedUnits(map.units);
  return (
    <div className="map-box">
      {map.name && <div className="map-title">{map.name}</div>}
      <BattlefieldInfo map={map} />
      {map.note && <p className="map-note">{map.note}</p>}
      <div className="map-pair">
        {map.battlefield && (
          <figure className="map-ref">
            <MapPicture map={map} />
            <figcaption>地图原图（点击放大）</figcaption>
          </figure>
        )}
        <div className="map-scroll"><MapGrid map={map} /></div>
      </div>
      <MapLegend map={map} />
      {units.length > 0 && <UnitTable units={units} />}
    </div>
  );
}

export function UnitTable({ units, onPick }: { units: MapUnit[]; onPick?: (u: MapUnit) => void }) {
  return (
    <table className="unit-table">
      <thead><tr><th>#</th><th>干员</th><th>位置</th><th>朝向</th><th>备注</th></tr></thead>
      <tbody>
        {sortedUnits(units).map((u, i) => (
          <tr key={`${u.r}-${u.c}`} onClick={onPick ? () => onPick(u) : undefined} className={onPick ? 'clickable' : ''}>
            <td>{i + 1}</td>
            <td>{u.name}</td>
            <td>{coord(u.r, u.c)}</td>
            <td>{u.dir ? `${ARROW[u.dir]} ${DIR_LABEL[u.dir]}` : '—'}</td>
            <td>{u.note || ''}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}
