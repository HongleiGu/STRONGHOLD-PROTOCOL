'use client';

import { useState } from 'react';
import { BATTLEFIELDS, COMMON_RULES, FIELD_KINDS, FIELD_NOS, findBattlefield, mapImage, normFieldNo, prtsImageUrl } from '@/data/battlefields';
import { Img } from '../bits';
import { OPERATOR_NAMES } from '@/data/operators';
import type { Dir, MapUnit, StrategyMap } from '@/lib/types';
import { ARROW, DIR_LABEL, MapGrid, MapLegend, TILE_LABEL, UnitTable, coord, mapCols } from '../MapGrid';
import { arr } from './fields';

const DEFAULT_ROWS = 8;
const DEFAULT_COLS = 12;
const TERRAIN = ['.', '#', 'x', 'R', 'B', ' '] as const;
const SWATCH: Record<string, string> = { '.': '#e4e6e3', '#': '#8e9a96', x: '#3a3d3c', R: '#d9534f', B: '#3b82c4', ' ': 'transparent' };
const DIRS = Object.keys(ARROW) as Dir[];

type Tool = 'place' | 'select' | 'move' | 'terrain';

const blank = (rows = DEFAULT_ROWS, cols = DEFAULT_COLS): StrategyMap => ({
  name: '', note: '', battlefield: '', kind: FIELD_KINDS[0], fieldNo: '1',
  tiles: Array.from({ length: rows }, () => '.'.repeat(cols)), units: [],
});

function resize(m: StrategyMap, rows: number, cols: number): StrategyMap {
  const tiles = Array.from({ length: rows }, (_, r) => (m.tiles[r] ?? '').padEnd(cols, '.').slice(0, cols));
  return { ...m, tiles, units: m.units.filter((u) => u.r < rows && u.c < cols) };
}

const same = (u: MapUnit, r: number, c: number) => u.r === r && u.c === c;

/** 多张站位图：标签页切换 */
export function MapsEditor({ value, onChange }: { value: StrategyMap[]; onChange: (v: StrategyMap[]) => void }) {
  const [cur, setCur] = useState(0);
  const i = Math.min(cur, value.length - 1);

  const add = () => {
    const prev = value[value.length - 1];
    // 新站位沿用上一张的战场和尺寸，方便同一张图画不同回合
    const m = prev ? { ...blank(prev.tiles.length, mapCols(prev)), battlefield: prev.battlefield, fieldNo: prev.fieldNo, tiles: prev.tiles } : blank();
    onChange([...value, m]);
    setCur(value.length);
  };

  return (
    <>
      <div className="map-tabs">
        {value.map((m, j) => (
          <button key={j} type="button" className={`btn small ${j === i ? 'on' : ''}`} onClick={() => setCur(j)}>
            {m.name || `站位 ${j + 1}`}
          </button>
        ))}
        <button type="button" className="btn small" onClick={add}>＋ 新建站位</button>
      </div>
      {value.length === 0 && <div className="hint-text">一篇攻略可以有多张站位图，例如常规场地和最终领袖场地各一张。</div>}
      {i >= 0 && value[i] && (
        <OneMapEditor
          key={i}
          value={value[i]}
          onChange={(m) => onChange(arr.set(value, i, m))}
          onDelete={() => { if (confirm('删除这张站位图？')) { onChange(arr.del(value, i)); setCur(Math.max(0, i - 1)); } }}
          onCopy={() => { onChange([...value, structuredClone({ ...value[i], name: `${value[i].name || `站位 ${i + 1}`}（副本）` })]); setCur(value.length); }}
        />
      )}
    </>
  );
}

function OneMapEditor({ value: m, onChange, onDelete, onCopy }: {
  value: StrategyMap; onChange: (m: StrategyMap) => void; onDelete: () => void; onCopy: () => void;
}) {
  const [tool, setTool] = useState<Tool>('place');
  const [opName, setOpName] = useState('');
  const [dir, setDir] = useState<Dir | undefined>('left');
  const [brush, setBrush] = useState<string>('#');
  const [sel, setSel] = useState<{ r: number; c: number } | null>(null);

  const rows = m.tiles.length;
  const cols = mapCols(m);
  const selUnit = sel ? m.units.find((u) => same(u, sel.r, sel.c)) : undefined;
  const bf = findBattlefield(m.battlefield);

  const setUnits = (units: MapUnit[]) => onChange({ ...m, units });
  const updateSel = (p: Partial<MapUnit>) => {
    if (!sel) return;
    setUnits(m.units.map((u) => (same(u, sel.r, sel.c) ? { ...u, ...p } : u)));
  };

  const click = (r: number, c: number) => {
    const hit = m.units.find((u) => same(u, r, c));
    if (tool === 'terrain') {
      const tiles = m.tiles.map((row, i) => (i === r ? row.padEnd(cols, '.').slice(0, c) + brush + row.padEnd(cols, '.').slice(c + 1) : row));
      onChange({ ...m, tiles });
      return;
    }
    if (tool === 'move' && sel) {
      if (hit) return setSel({ r, c }); // 点到别的干员就改选它
      setUnits(m.units.map((u) => (same(u, sel.r, sel.c) ? { ...u, r, c } : u)));
      setSel({ r, c });
      setTool('select');
      return;
    }
    if (hit || tool === 'select') return setSel(hit ? { r, c } : null);
    // place
    const name = opName.trim();
    if (!name) return setSel(null);
    setUnits([...m.units, { name, r, c, ...(dir ? { dir } : {}) }]);
    setSel({ r, c });
  };

  const num = (v: string, min: number, max: number) => Math.min(max, Math.max(min, Number(v) || min));

  return (
    <div className="map-editor">
      {/* 战场与基本信息 */}
      <div className="row">
        <input value={m.name ?? ''} placeholder="站位标题，例如：第 14 回合 打 BOSS" onChange={(e) => onChange({ ...m, name: e.target.value })} />
        <button type="button" className="btn small" onClick={onCopy}>复制</button>
        <button type="button" className="btn small danger" onClick={onDelete}>删除</button>
      </div>
      <div className="row">
        <select value={m.battlefield ?? ''} onChange={(e) => onChange({ ...m, battlefield: e.target.value })}>
          <option value="">不指定战场</option>
          {BATTLEFIELDS.map((b) => <option key={b.id} value={b.id}>战场 #{b.id}</option>)}
        </select>
        <select value={m.kind ?? ''} onChange={(e) => onChange({ ...m, kind: e.target.value })}>
          <option value="">场地类型</option>
          {FIELD_KINDS.map((k) => <option key={k} value={k}>{k}</option>)}
        </select>
      </div>
      {bf && (
        <div className="bf-hint">
          <b>战场 #{bf.id}</b>：{bf.feature}
          <div>出现：{bf.appears}</div>
          <div className="field-pick">
            {FIELD_NOS.map((n) => (
              <button key={n} type="button" className={`field-thumb ${normFieldNo(m.fieldNo) === n ? 'on' : ''}`}
                onClick={() => onChange({ ...m, fieldNo: n })}>
                <Img src={mapImage(bf.id, n)} alt={`场地${n}`} />
                <span>场地{n}</span>
              </button>
            ))}
          </div>
          <div>
            <a href={mapImage(bf.id, m.fieldNo)} target="_blank" rel="noopener noreferrer">看场地{normFieldNo(m.fieldNo)}大图 ↗</a>
            {'　'}<a href={prtsImageUrl(bf.id, m.fieldNo)} target="_blank" rel="noopener noreferrer">PRTS ↗</a>
            <span className="hint-text">　对照图片调整下面的行列数</span>
          </div>
        </div>
      )}
      <details className="hint-text"><summary>通用规则</summary>{COMMON_RULES}</details>
      <textarea value={m.note ?? ''} placeholder="整体说明（可选），例如：主 C 放 C6 高台，两侧挡人" rows={2}
        onChange={(e) => onChange({ ...m, note: e.target.value })} />

      <div className="row" style={{ alignItems: 'center' }}>
        <span className="hint-text">行</span>
        <input className="w-sm" type="number" min={1} max={20} value={rows} onChange={(e) => onChange(resize(m, num(e.target.value, 1, 20), cols))} />
        <span className="hint-text">列</span>
        <input className="w-sm" type="number" min={1} max={20} value={cols} onChange={(e) => onChange(resize(m, rows, num(e.target.value, 1, 20)))} />
        <span className="hint-text">格子坐标：行用字母、列用数字（如 B3）</span>
      </div>

      {/* 工具 */}
      <div className="map-tools">
        <div className="seg">
          {([['place', '放干员'], ['select', '选择'], ['terrain', '标地形（可选）']] as const).map(([t, label]) => (
            <button key={t} type="button" className={`btn small ${tool === t || (t === 'select' && tool === 'move') ? 'on' : ''}`} onClick={() => setTool(t)}>{label}</button>
          ))}
        </div>
        {tool === 'place' && (
          <div className="row" style={{ alignItems: 'center' }}>
            <input list="map-op-list" value={opName} placeholder="先输入干员名，再点空格子" onChange={(e) => setOpName(e.target.value)} />
            <DirPicker value={dir} onChange={setDir} />
          </div>
        )}
        {tool === 'terrain' && (
          <div className="palette">
            {TERRAIN.map((ch) => (
              <span key={ch} title={TILE_LABEL[ch]} className={`swatch ${brush === ch ? 'on' : ''}`}
                style={{ background: SWATCH[ch], outline: ch === ' ' ? '1px dashed #aaa' : undefined }}
                onClick={() => setBrush(ch)} />
            ))}
            <span className="hint-text">当前：{TILE_LABEL[brush]}（不标也可以，格子默认是普通格）</span>
          </div>
        )}
        {tool === 'move' && <div className="status">点一个空格子，把 {selUnit?.name} 移过去</div>}
        <datalist id="map-op-list">{OPERATOR_NAMES.map((o) => <option key={o} value={o} />)}</datalist>
      </div>

      <div className="map-box" style={{ padding: 10, background: '#fbfbfa' }}>
        <div className="map-scroll"><MapGrid map={m} onCell={click} selected={sel} /></div>
        <MapLegend map={m} />
      </div>

      {/* 选中的干员 */}
      {selUnit && sel && (
        <div className="item-box">
          <div className="item-box-head">
            <b>{coord(sel.r, sel.c)} · {selUnit.name}</b>
            <button type="button" className={`btn small ${tool === 'move' ? 'on' : ''}`} onClick={() => setTool('move')}>移动</button>
            <button type="button" className="btn small danger" onClick={() => { setUnits(m.units.filter((u) => !same(u, sel.r, sel.c))); setSel(null); }}>移除</button>
          </div>
          <div className="row" style={{ alignItems: 'center' }}>
            <input className="w-md" list="map-op-list" value={selUnit.name} onChange={(e) => updateSel({ name: e.target.value })} />
            <DirPicker value={selUnit.dir} onChange={(d) => updateSel({ dir: d })} />
          </div>
          <input value={selUnit.note ?? ''} placeholder="备注，例如：第 14 回合换上；开 2 技能；先手放" onChange={(e) => updateSel({ note: e.target.value || undefined })}
            style={{ border: '1px solid var(--line)', borderRadius: 7, padding: '6px 10px' }} />
        </div>
      )}

      {m.units.length > 0 && <UnitTable units={m.units} onPick={(u) => { setSel({ r: u.r, c: u.c }); setTool('select'); }} />}
    </div>
  );
}

function DirPicker({ value, onChange }: { value?: Dir; onChange: (d: Dir | undefined) => void }) {
  return (
    <div className="seg">
      {DIRS.map((d) => (
        <button key={d} type="button" title={DIR_LABEL[d]} className={`btn small ${value === d ? 'on' : ''}`} onClick={() => onChange(d)}>{ARROW[d]}</button>
      ))}
      <button type="button" title="不标朝向" className={`btn small ${!value ? 'on' : ''}`} onClick={() => onChange(undefined)}>—</button>
    </div>
  );
}
