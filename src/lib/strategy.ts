import { OPERATORS } from '@/data/operators';
import type { OpPick, Strategy, StrategyMap } from './types';

/** 补齐缺省字段，旧数据或手写 JSON 少字段时不报错 */
export function normalizeStrategy(raw: Partial<Strategy> & { map?: StrategyMap | null }): Strategy {
  return {
    id: raw.id ?? '',
    title: raw.title ?? '',
    subtitle: raw.subtitle ?? '',
    author: raw.author ?? '',
    source: raw.source ?? { name: '', url: '' },
    difficulty: raw.difficulty ?? [],
    tags: raw.tags ?? [],
    updated: raw.updated ?? '',
    draft: raw.draft ?? false,
    summary: raw.summary ?? '',
    band: raw.band ?? '',
    carry: raw.carry ?? { alias: '', name: '', note: '' },
    covenants: { core: raw.covenants?.core ?? [], extra: raw.covenants?.extra ?? [] },
    coreOps: raw.coreOps ?? [],
    keyOps: raw.keyOps ?? [],
    optionalOps: raw.optionalOps ?? [],
    items: { combat: raw.items?.combat ?? [], growth: raw.items?.growth ?? [] },
    ideas: raw.ideas ?? [],
    rounds: raw.rounds ?? [],
    maps: raw.maps ?? (raw.map ? [raw.map] : []),
    tips: raw.tips ?? [],
  };
}

export const emptyStrategy = (): Strategy =>
  normalizeStrategy({ id: '', title: '新攻略', updated: today() });

export const today = () => new Date().toISOString().slice(0, 10);

export const opTier = (p: { name: string; tier?: number }) => p.tier ?? OPERATORS[p.name]?.tier;

/** 按阶分组（查不到阶的归到 0 组） */
export function groupByTier(picks: OpPick[]): [number, OpPick[]][] {
  const m = new Map<number, OpPick[]>();
  for (const p of picks) {
    const t = opTier(p) ?? 0;
    if (!m.has(t)) m.set(t, []);
    m.get(t)!.push(p);
  }
  return [...m.entries()].sort((a, b) => a[0] - b[0]);
}

/** id 只允许小写字母、数字、连字符 */
export const isValidId = (id: string) => /^[a-z0-9][a-z0-9-]{0,60}$/.test(id);
