'use client';

import { BANDS } from '@/data/bands';
import { useRouter, useSearchParams } from 'next/navigation';
import { useEffect, useMemo, useRef, useState } from 'react';
import { COVENANTS } from '@/data/covenants';
import { ITEM_NAMES, findItem } from '@/data/items';
import { OPERATORS, OPERATOR_NAMES } from '@/data/operators';
import { emptyStrategy, isValidId, normalizeStrategy, opTier, today } from '@/lib/strategy';
import { DIFFICULTIES, PHASE_LABEL, TIER_ROMAN, type CovenantPick, type OpPick, type Phase, type Strategy } from '@/lib/types';
import { StrategyView } from '../StrategyView';
import { Adder, Panel, RowTools, StringList, TagPicker, Text, arr } from './fields';
import { MapsEditor } from './MapEditor';

/* ---------- 本地草稿 ---------- */
const LS_KEY = 'weishu-editor-drafts';
type Drafts = Record<string, { s: Strategy; at: string }>;
const readDrafts = (): Drafts => { try { return JSON.parse(localStorage.getItem(LS_KEY) || '{}'); } catch { return {}; } };
const writeDraft = (key: string, s: Strategy | null) => {
  const d = readDrafts();
  if (s) d[key] = { s, at: new Date().toISOString() }; else delete d[key];
  localStorage.setItem(LS_KEY, JSON.stringify(d));
};
const NEW_KEY = '__new';

type Status = { text: string; kind?: 'ok' | 'err' } | null;

export function Editor({ strategies, canSaveToProject }: {
  strategies: Strategy[]; canSaveToProject: boolean;
}) {
  const router = useRouter();
  const initialId = useSearchParams().get('id') ?? undefined;
  const byId = useMemo(() => new Map(strategies.map((s) => [s.id, s])), [strategies]);
  const startKey = initialId && byId.has(initialId) ? initialId : NEW_KEY;

  const [draftKey, setDraftKey] = useState(startKey);
  const [s, setS] = useState<Strategy>(() => byId.get(startKey) ?? emptyStrategy());
  const [status, setStatus] = useState<Status>(null);
  const [preview, setPreview] = useState(true);
  const [localDrafts, setLocalDrafts] = useState<Drafts>({});
  const loaded = useRef(false);
  const fileInput = useRef<HTMLInputElement>(null);

  // 首次进入：如果浏览器里有这篇的未保存修改，用它
  useEffect(() => {
    const d = readDrafts();
    setLocalDrafts(d);
    if (d[startKey]) {
      setS(normalizeStrategy(d[startKey].s));
      setStatus({ text: `已恢复浏览器里的未保存修改（${new Date(d[startKey].at).toLocaleString()}）` });
    }
    loaded.current = true;
  }, [startKey]);

  // 自动保存到浏览器
  useEffect(() => {
    if (!loaded.current) return;
    const t = setTimeout(() => {
      // 和项目里的版本一样就不算修改
      const base = byId.get(draftKey) ?? emptyStrategy();
      writeDraft(draftKey, JSON.stringify(s) === JSON.stringify(base) ? null : s);
      setLocalDrafts(readDrafts());
    }, 400);
    return () => clearTimeout(t);
  }, [s, draftKey, byId]);

  const patch = (p: Partial<Strategy>) => setS((x) => ({ ...x, ...p }));

  const open = (key: string) => {
    const d = readDrafts();
    const base = key === NEW_KEY ? emptyStrategy() : byId.get(key) ?? (d[key] ? normalizeStrategy(d[key].s) : emptyStrategy());
    setDraftKey(key);
    setS(d[key] ? normalizeStrategy(d[key].s) : base);
    setStatus(d[key] ? { text: '已载入浏览器里的未保存版本' } : null);
    history.replaceState(null, '', key === NEW_KEY ? '/editor' : `/editor?id=${key}`);
  };

  const discard = () => {
    if (!confirm('丢弃浏览器里的修改，恢复到项目里保存的版本？')) return;
    writeDraft(draftKey, null);
    setLocalDrafts(readDrafts());
    setS(byId.get(draftKey) ?? emptyStrategy());
    setStatus({ text: '已恢复' });
  };

  const validate = (): string | null => {
    if (!s.title.trim()) return '标题不能为空';
    if (!isValidId(s.id)) return 'ID 只能用小写字母、数字和连字符（例如 weixie-dachou）';
    if (draftKey !== s.id && byId.has(s.id)) return `ID「${s.id}」已被其他攻略使用`;
    return null;
  };

  const exportJson = () => {
    const err = validate();
    if (err) return setStatus({ text: err, kind: 'err' });
    const blob = new Blob([JSON.stringify({ ...s, updated: s.updated || today() }, null, 2) + '\n'], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `${s.id}.json`;
    a.click();
    URL.revokeObjectURL(a.href);
    setStatus({ text: `已导出 ${s.id}.json，放进 content/strategies/ 即可`, kind: 'ok' });
  };

  const importJson = async (f: File) => {
    try {
      const data = normalizeStrategy(JSON.parse(await f.text()));
      setS(data);
      setDraftKey(byId.has(data.id) ? data.id : NEW_KEY);
      setStatus({ text: `已导入 ${f.name}`, kind: 'ok' });
    } catch {
      setStatus({ text: '导入失败：不是有效的攻略 JSON', kind: 'err' });
    }
  };

  const saveToProject = async () => {
    const err = validate();
    if (err) return setStatus({ text: err, kind: 'err' });
    const body = { ...s, updated: today() };
    setStatus({ text: '保存中…' });
    const res = await fetch('/api/strategies', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
    const json = await res.json().catch(() => ({}));
    if (!res.ok) return setStatus({ text: json.error ?? '保存失败', kind: 'err' });
    writeDraft(draftKey, null);
    if (draftKey !== s.id) writeDraft(s.id, null);
    setS(body);
    setDraftKey(s.id);
    setLocalDrafts(readDrafts());
    history.replaceState(null, '', `/editor?id=${s.id}`);
    setStatus({ text: `已保存到 ${json.file}`, kind: 'ok' });
    router.refresh();
  };

  const err = validate();
  const hasLocal = !!localDrafts[draftKey] && draftKey !== NEW_KEY && byId.has(draftKey);

  return (
    <>
      <div className="editor-bar">
        <select value={draftKey} onChange={(e) => open(e.target.value)}>
          <option value={NEW_KEY}>＋ 新攻略</option>
          {strategies.map((x) => <option key={x.id} value={x.id}>{x.title}{localDrafts[x.id] ? ' *' : ''}</option>)}
        </select>
        {canSaveToProject && <button className="btn primary" onClick={saveToProject} disabled={!!err}>保存到项目</button>}
        <button className="btn" onClick={exportJson}>导出 JSON</button>
        <button className="btn" onClick={() => fileInput.current?.click()}>导入 JSON</button>
        <input ref={fileInput} type="file" accept=".json,application/json" hidden
          onChange={(e) => { const f = e.target.files?.[0]; if (f) importJson(f); e.target.value = ''; }} />
        {hasLocal && <button className="btn danger" onClick={discard}>丢弃修改</button>}
        {byId.has(s.id) && <a className="btn" href={`/s/${s.id}`} target="_blank">查看页面 ↗</a>}
        <span className="grow" />
        <span className={`status ${status?.kind ?? ''}`}>{status?.text ?? (err ? `⚠ ${err}` : '修改会自动保存在浏览器里')}</span>
        <button className={`btn small ${preview ? 'on' : ''}`} onClick={() => setPreview((p) => !p)}>预览</button>
      </div>

      <div className={`editor ${preview ? '' : 'full-form'}`}>
        <div className="form">
          <BasicPanel s={s} patch={patch} />
          <CovenantPanel s={s} patch={patch} />
          <CoreOpsPanel s={s} patch={patch} />
          <Panel title="关键干员" count={s.keyOps.length}>
            <OpPickList value={s.keyOps} onChange={(v) => patch({ keyOps: v })} />
          </Panel>
          <Panel title="其他可选牌" count={s.optionalOps.length}>
            <OpPickList value={s.optionalOps} onChange={(v) => patch({ optionalOps: v })} />
          </Panel>
          <Panel title="装备选择" count={s.items.combat.length + s.items.growth.length}>
            <div className="field"><span>战斗装备</span>
              <TagPicker value={s.items.combat} onChange={(v) => patch({ items: { ...s.items, combat: v } })} options={ITEM_NAMES} placeholder="输入装备名" describe={itemTier} />
            </div>
            <div className="field"><span>发育装备</span>
              <TagPicker value={s.items.growth} onChange={(v) => patch({ items: { ...s.items, growth: v } })} options={ITEM_NAMES} placeholder="输入装备名" describe={itemTier} />
            </div>
          </Panel>
          <Panel title="打法思路" count={s.ideas.length}>
            <StringList area value={s.ideas} onChange={(v) => patch({ ideas: v })} placeholder="**前期**：……" addLabel="＋ 添加一段" />
          </Panel>
          <RoundsPanel s={s} patch={patch} />
          <Panel title="地图站位" count={s.maps.length}>
            <MapsEditor value={s.maps} onChange={(maps) => patch({ maps })} />
          </Panel>
          <Panel title="注意事项" count={s.tips.length}>
            <StringList value={s.tips} onChange={(v) => patch({ tips: v })} placeholder="一条注意事项" />
          </Panel>
        </div>
        {preview && <div className="preview"><StrategyView s={s} /></div>}
      </div>
    </>
  );
}

const itemTier = (n: string) => { const t = findItem(n)?.tier; return t ? TIER_ROMAN[t] : undefined; };

type PanelProps = { s: Strategy; patch: (p: Partial<Strategy>) => void };

/* ---------- 基本信息 ---------- */
function BasicPanel({ s, patch }: PanelProps) {
  return (
    <Panel title="基本信息" open>
      <div className="cols-2">
        <Text label="标题 *" value={s.title} onChange={(v) => patch({ title: v })} placeholder="维谢大丑" />
        <Text label="ID *（网址用，小写字母/数字/连字符）" value={s.id} onChange={(v) => patch({ id: v.toLowerCase().replace(/[^a-z0-9-]/g, '-') })} placeholder="weixie-dachou" />
      </div>
      <Text label="一句话简介" value={s.subtitle} onChange={(v) => patch({ subtitle: v })} placeholder="灵巧奇迹叠层 → 转职 → 冲上限" />
      <div className="cols-3">
        <Text label="C位外号" value={s.carry?.alias} onChange={(v) => patch({ carry: { ...s.carry, alias: v } })} placeholder="大丑" />
        <label className="field"><span>C位干员</span>
          <input list="op-names" value={s.carry?.name ?? ''} onChange={(e) => patch({ carry: { ...s.carry, name: e.target.value } })} />
        </label>
        <Text label="C位备注" value={s.carry?.note} onChange={(v) => patch({ carry: { ...s.carry, note: v } })} />
      </div>
      <label className="field"><span>策略（发起人）</span>
        <select value={s.band ?? ''} onChange={(e) => patch({ band: e.target.value })}>
          <option value="">不指定</option>
          {BANDS.map((b) => <option key={b.id} value={b.leader}>{b.leader}【{b.title}】</option>)}
        </select>
      </label>
      <div className="cols-3">
        <Text label="作者" value={s.author} onChange={(v) => patch({ author: v })} />
        <Text label="来源名称" value={s.source?.name} onChange={(v) => patch({ source: { ...s.source, name: v } })} placeholder="B站视频标题" />
        <Text label="来源链接" value={s.source?.url} onChange={(v) => patch({ source: { ...s.source, url: v } })} placeholder="https://www.bilibili.com/…" />
      </div>
      <div className="field"><span>难度</span>
        <div className="check-row">
          {DIFFICULTIES.map((d) => {
            const on = s.difficulty.includes(d);
            return (
              <label key={d} className={on ? 'on' : ''}>
                <input type="checkbox" checked={on} onChange={() => patch({ difficulty: on ? s.difficulty.filter((x) => x !== d) : [...s.difficulty, d] })} />{d}
              </label>
            );
          })}
        </div>
      </div>
      <div className="field"><span>标签</span>
        <TagPicker value={s.tags} onChange={(v) => patch({ tags: v })} options={['叠层', '转职', '经济', '速攻', '后期', '新手向']} placeholder="输入标签后回车" />
      </div>
      <Text area label="总览" value={s.summary} onChange={(v) => patch({ summary: v })} hint="==文字== 橙色高亮，**文字** 加粗" />
      <label className="row" style={{ alignItems: 'center', fontSize: 13 }}>
        <input type="checkbox" style={{ width: 'auto' }} checked={!!s.draft} onChange={(e) => patch({ draft: e.target.checked })} />
        草稿（线上广场不显示）
      </label>
      <datalist id="op-names">{OPERATOR_NAMES.map((o) => <option key={o} value={o} />)}</datalist>
    </Panel>
  );
}

/* ---------- 盟约 ---------- */
function CovList({ value, onChange, kinds }: { value: CovenantPick[]; onChange: (v: CovenantPick[]) => void; kinds: string[] }) {
  const options = COVENANTS.filter((c) => kinds.includes(c.kind));
  return (
    <>
      {value.map((c, i) => (
        <div className="row" key={i}>
          <select className="w-md" value={c.name} onChange={(e) => onChange(arr.set(value, i, { ...c, name: e.target.value }))}>
            {!options.some((o) => o.name === c.name) && <option value={c.name}>{c.name}</option>}
            {options.map((o) => <option key={o.name} value={o.name}>{o.name}（{o.levels.map((l) => l.n).join('/')}）</option>)}
          </select>
          <input className="w-sm" type="number" min={1} max={12} placeholder="目标人数" value={c.target ?? ''}
            onChange={(e) => onChange(arr.set(value, i, { ...c, target: e.target.value ? Number(e.target.value) : undefined }))} />
          <input placeholder="作用 / 备注" value={c.note ?? ''} onChange={(e) => onChange(arr.set(value, i, { ...c, note: e.target.value }))} />
          <RowTools onUp={() => onChange(arr.move(value, i, -1))} onDown={() => onChange(arr.move(value, i, 1))} onDel={() => onChange(arr.del(value, i))} />
        </div>
      ))}
      <div>
        <button type="button" className="btn small" onClick={() => {
          const first = options.find((o) => !value.some((v) => v.name === o.name)) ?? options[0];
          onChange([...value, { name: first.name, target: first.levels[first.levels.length - 1].n }]);
        }}>＋ 添加盟约</button>
      </div>
    </>
  );
}

function CovenantPanel({ s, patch }: PanelProps) {
  return (
    <Panel title="主要盟约" count={s.covenants.core.length + s.covenants.extra.length} open>
      <div className="field"><span>核心盟约</span>
        <CovList kinds={['core']} value={s.covenants.core} onChange={(v) => patch({ covenants: { ...s.covenants, core: v } })} />
      </div>
      <div className="field"><span>附加 / 特殊盟约</span>
        <CovList kinds={['extra', 'special']} value={s.covenants.extra} onChange={(v) => patch({ covenants: { ...s.covenants, extra: v } })} />
      </div>
    </Panel>
  );
}

/* ---------- 核心干员 ---------- */
function CoreOpsPanel({ s, patch }: PanelProps) {
  const v = s.coreOps;
  const set = (coreOps: typeof v) => patch({ coreOps });
  return (
    <Panel title="核心干员" count={v.length}>
      {v.map((o, i) => {
        const op = OPERATORS[o.name];
        return (
          <div className="item-box" key={i}>
            <div className="item-box-head">
              <b>{o.name || '（未填）'} {op ? <span className="hint-text">{op.tier ? `${TIER_ROMAN[op.tier]}阶 · ` : ''}{op.covenants.join(' / ')}</span> : o.name && <span className="unverified">干员库里没有</span>}</b>
              <RowTools onUp={() => set(arr.move(v, i, -1))} onDown={() => set(arr.move(v, i, 1))} onDel={() => set(arr.del(v, i))} />
            </div>
            <div className="row">
              <input list="op-names" className="w-md" value={o.name} placeholder="干员名" onChange={(e) => set(arr.set(v, i, { ...o, name: e.target.value }))} />
              <input value={o.why ?? ''} placeholder="为什么是核心" onChange={(e) => set(arr.set(v, i, { ...o, why: e.target.value }))} />
            </div>
            <textarea value={o.effect ?? ''} style={{ border: '1px solid var(--line)', borderRadius: 7, padding: '6px 10px', minHeight: 48 }}
              placeholder={op?.trait ? `留空则使用干员库里的特质：${op.trait}` : '特质效果（可选）'}
              onChange={(e) => set(arr.set(v, i, { ...o, effect: e.target.value }))} />
          </div>
        );
      })}
      <Adder options={OPERATOR_NAMES} placeholder="输入干员名" onAdd={(name) => set([...v, { name }])} />
    </Panel>
  );
}

/* ---------- 干员列表（按阶自动分组） ---------- */
function OpPickList({ value, onChange }: { value: OpPick[]; onChange: (v: OpPick[]) => void }) {
  return (
    <>
      <div className="hint-text">预览会按干员库里的阶自动分组。泛指（如「灵巧干员」）请勾选「泛指」并手动选阶。</div>
      {value.map((o, i) => {
        const known = OPERATORS[o.name];
        return (
          <div className="row" key={i}>
            <input list="op-names" className="w-md" value={o.name} onChange={(e) => onChange(arr.set(value, i, { ...o, name: e.target.value }))} />
            <select className="w-sm" value={o.tier ?? ''} title="阶"
              onChange={(e) => onChange(arr.set(value, i, { ...o, tier: e.target.value ? Number(e.target.value) : undefined }))}>
              <option value="">{known?.tier ? `${TIER_ROMAN[known.tier]}阶` : '阶?'}</option>
              {[1, 2, 3, 4, 5, 6].map((t) => <option key={t} value={t}>{TIER_ROMAN[t]}阶</option>)}
            </select>
            <label className="row" style={{ alignItems: 'center', fontSize: 12.5, flex: 'none', gap: 2 }}>
              <input type="checkbox" style={{ width: 'auto' }} checked={!!o.generic} onChange={(e) => onChange(arr.set(value, i, { ...o, generic: e.target.checked || undefined }))} />泛指
            </label>
            <input placeholder="备注" value={o.note ?? ''} onChange={(e) => onChange(arr.set(value, i, { ...o, note: e.target.value || undefined }))} />
            <RowTools onUp={() => onChange(arr.move(value, i, -1))} onDown={() => onChange(arr.move(value, i, 1))} onDel={() => onChange(arr.del(value, i))} />
          </div>
        );
      })}
      <Adder options={OPERATOR_NAMES} placeholder="输入干员名后回车"
        onAdd={(name) => onChange([...value, OPERATORS[name] ? { name } : { name, generic: true }])} />
      {value.some((o) => !opTier(o)) && <div className="unverified">有干员查不到阶，请手动选择</div>}
    </>
  );
}

/* ---------- 回合 ---------- */
function RoundsPanel({ s, patch }: PanelProps) {
  const v = s.rounds;
  const set = (rounds: typeof v) => patch({ rounds });
  const buyOptions = useMemo(() => [...OPERATOR_NAMES, ...ITEM_NAMES], []);
  return (
    <Panel title="全局流程（每回合做什么）" count={v.length}>
      {v.map((r, i) => (
        <div className="item-box" key={i}>
          <div className="item-box-head">
            <b>第 {r.range || '?'} 回合</b>
            <RowTools onUp={() => set(arr.move(v, i, -1))} onDown={() => set(arr.move(v, i, 1))} onDel={() => set(arr.del(v, i))} />
          </div>
          <div className="row">
            <input className="w-md" value={r.range} placeholder="回合，如 3–6" onChange={(e) => set(arr.set(v, i, { ...r, range: e.target.value }))} />
            <select className="w-md" value={r.phase} onChange={(e) => set(arr.set(v, i, { ...r, phase: e.target.value as Phase }))}>
              {(Object.keys(PHASE_LABEL) as Phase[]).map((p) => <option key={p} value={p}>{PHASE_LABEL[p]}</option>)}
            </select>
          </div>
          <label className="field"><span>要点（一行一条，第一条会加粗）</span>
            <textarea value={r.points.join('\n')} rows={Math.max(3, r.points.length + 1)}
              onChange={(e) => set(arr.set(v, i, { ...r, points: e.target.value.split('\n') }))} />
          </label>
          <div className="field"><span>推荐购买（干员或装备，可选）</span>
            <TagPicker value={r.buys ?? []} onChange={(b) => set(arr.set(v, i, { ...r, buys: b }))} options={buyOptions} placeholder="输入干员或装备名" />
          </div>
          {(r.buys?.length ?? 0) > 0 && (
            <input value={r.buysNote ?? ''} placeholder="推荐购买的说明" style={{ border: '1px solid var(--line)', borderRadius: 7, padding: '6px 10px' }}
              onChange={(e) => set(arr.set(v, i, { ...r, buysNote: e.target.value }))} />
          )}
        </div>
      ))}
      <div>
        <button type="button" className="btn small" onClick={() => {
          const last = v[v.length - 1];
          const next = last ? String((parseInt(last.range.split(/[–-]/).pop() ?? '0', 10) || 0) + 1) : '1';
          set([...v, { range: next, phase: last?.phase ?? 'early', points: [''] }]);
        }}>＋ 添加回合</button>
      </div>
    </Panel>
  );
}
