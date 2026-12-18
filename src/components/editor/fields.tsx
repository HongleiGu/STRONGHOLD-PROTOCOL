'use client';

import { useId, useState, type ReactNode } from 'react';

export function Panel({ title, count, open, children }: { title: string; count?: number; open?: boolean; children: ReactNode }) {
  return (
    <details className="panel" open={open}>
      <summary>{title}{count !== undefined && <span className="count">（{count}）</span>}</summary>
      <div className="panel-body">{children}</div>
    </details>
  );
}

export function Text({ label, value, onChange, placeholder, area, hint }: {
  label: string; value?: string; onChange: (v: string) => void; placeholder?: string; area?: boolean; hint?: string;
}) {
  return (
    <label className="field">
      <span>{label}</span>
      {area
        ? <textarea value={value ?? ''} placeholder={placeholder} onChange={(e) => onChange(e.target.value)} />
        : <input value={value ?? ''} placeholder={placeholder} onChange={(e) => onChange(e.target.value)} />}
      {hint && <em className="hint-text">{hint}</em>}
    </label>
  );
}

/** 数组工具 */
export const arr = {
  set: <T,>(a: T[], i: number, v: T) => a.map((x, j) => (j === i ? v : x)),
  del: <T,>(a: T[], i: number) => a.filter((_, j) => j !== i),
  move: <T,>(a: T[], i: number, d: -1 | 1) => {
    const j = i + d;
    if (j < 0 || j >= a.length) return a;
    const b = a.slice();
    [b[i], b[j]] = [b[j], b[i]];
    return b;
  },
};

export function RowTools({ onUp, onDown, onDel }: { onUp: () => void; onDown: () => void; onDel: () => void }) {
  return (
    <>
      <button type="button" className="btn small" onClick={onUp} title="上移">↑</button>
      <button type="button" className="btn small" onClick={onDown} title="下移">↓</button>
      <button type="button" className="btn small danger" onClick={onDel} title="删除">✕</button>
    </>
  );
}

/** 一组字符串（一行一个输入框） */
export function StringList({ value, onChange, placeholder, area, addLabel = '＋ 添加一条' }: {
  value: string[]; onChange: (v: string[]) => void; placeholder?: string; area?: boolean; addLabel?: string;
}) {
  return (
    <>
      {value.map((v, i) => (
        <div className="row" key={i}>
          {area
            ? <textarea value={v} placeholder={placeholder} onChange={(e) => onChange(arr.set(value, i, e.target.value))} />
            : <input value={v} placeholder={placeholder} onChange={(e) => onChange(arr.set(value, i, e.target.value))} />}
          <RowTools onUp={() => onChange(arr.move(value, i, -1))} onDown={() => onChange(arr.move(value, i, 1))} onDel={() => onChange(arr.del(value, i))} />
        </div>
      ))}
      <div><button type="button" className="btn small" onClick={() => onChange([...value, ''])}>{addLabel}</button></div>
    </>
  );
}

/** 带候选的输入：回车或点按钮添加 */
export function Adder({ options, onAdd, placeholder, label = '添加' }: {
  options: string[]; onAdd: (v: string) => void; placeholder?: string; label?: string;
}) {
  const [v, setV] = useState('');
  const listId = useId();
  const add = () => { const t = v.trim(); if (t) { onAdd(t); setV(''); } };
  return (
    <div className="row">
      <input list={listId} value={v} placeholder={placeholder} onChange={(e) => setV(e.target.value)}
        onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); add(); } }} />
      <datalist id={listId}>{options.map((o) => <option key={o} value={o} />)}</datalist>
      <button type="button" className="btn small" onClick={add}>{label}</button>
    </div>
  );
}

/** 已选标签 + 添加 */
export function TagPicker({ value, onChange, options, placeholder, describe }: {
  value: string[]; onChange: (v: string[]) => void; options: string[]; placeholder?: string; describe?: (v: string) => string | undefined;
}) {
  return (
    <>
      {value.length > 0 && (
        <div className="picked">
          {value.map((v, i) => (
            <span className="tag" key={`${v}-${i}`}>
              {v}{describe?.(v) && <em>{describe(v)}</em>}
              <button type="button" onClick={() => onChange(arr.del(value, i))}>✕</button>
            </span>
          ))}
        </div>
      )}
      <Adder options={options.filter((o) => !value.includes(o))} placeholder={placeholder}
        onAdd={(t) => { if (!value.includes(t)) onChange([...value, t]); }} />
    </>
  );
}
