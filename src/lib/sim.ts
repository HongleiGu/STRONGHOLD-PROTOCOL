/*
 * 理想情况下的盟约层数模拟
 *
 * 假设（页面上会写明）：
 *  - 所有带“每回合 / 每场战斗至多叠加 N 层”的效果每回合都叠满 N 层；没有上限的“部署时 / 开启技能时”每回合触发一次；
 *  - 每回合都有完整的 8 人上场、所有条件（携带装备、存活人数等）都满足；
 *  - 依赖资金、售价、刷新次数的效果按上限计算，依赖随机掉落（装备、干员）的不计；
 *  - 层数没有上限（PRTS 未写上限）。
 *
 * 一回合的顺序：休整期（获得干员 → 刷新）→ 休整期结束时 → 战斗开始时（临时层数）→ 战斗中 → 战斗结束时
 *              → 下一回合进入休整期时（临时层数转为固定，然后清空临时层数）。
 */
import { COVENANTS } from '@/data/covenants';
import { TRAITS } from '@/data/traits';
import type { Dir } from './types';

export const CORE = COVENANTS.filter((c) => c.kind === 'core').map((c) => c.name);
export const EXTRA = COVENANTS.filter((c) => c.kind === 'extra').map((c) => c.name);
export const THRESHOLDS: Record<string, number[]> = Object.fromEntries(COVENANTS.map((c) => [c.name, c.levels.map((l) => l.n)]));
/** 规程等级 5 起才出现的盟约（PRTS 规程等级表） */
export const LEVEL5_COVS = ['阿戈尔', '卡西米尔', '灵巧', '突袭', '奇迹', '投资人', '独行', '绝技'];

export type When = 'gain' | 'refresh' | 'restEnd' | 'battleStart' | 'battle' | 'battleEnd' | 'restStart';
export const WHEN_LABEL: Record<When, string> = {
  gain: '获得时', refresh: '刷新时', restEnd: '休整期结束时', battleStart: '战斗开始时', battle: '战斗中', battleEnd: '战斗结束时', restStart: '进入休整期时',
};

export type Target =
  | { k: 'covs'; covs: string[] }
  | { k: 'self' } // 自身已激活的盟约
  | { k: 'selfAny' } // 自身所属盟约（无需激活）
  | { k: 'selfFront' } | { k: 'selfBack' }
  | { k: 'maxActive' } | { k: 'extraActive' } | { k: 'coreActive' } | { k: 'allActive' }
  | { k: 'bench' };

export type Mult =
  | { k: 'once' }
  | { k: 'cap'; cap: number }
  | { k: 'row'; per: number }
  | { k: 'equipped' }
  | { k: 'distinctTiers'; cov: string }
  | { k: 'benchCount' }
  | { k: 'alive' }
  | { k: 'center'; x: number };

export interface Rule {
  when: When[];
  target: Target;
  /** 每次触发的层数 */
  n: number;
  mult: Mult;
  temp?: boolean;
  needActive: boolean;
  onBench?: boolean;
  text: string;
}
export type Special =
  | { k: 'convert'; cov: string; n: number; perMember?: string; text: string }
  | { k: 'amp'; n: number; text: string }
  | { k: 'retrigger'; tiles: number; text: string }
  | { k: 'grantFront'; n: number; cap: number; text: string }
  | { k: 'capPct'; area: 'selfFront' | 'around8'; covs?: string[]; pct: number; text: string }
  | { k: 'capAdd'; n: number; text: string };

export interface Parsed { rules: Rule[]; specials: Special[]; skipped: string[] }

/* ---------- 解析特质文字 ---------- */
const TAG_WHEN: Record<string, When> = {
  获得时: 'gain', 刷新时: 'refresh', 休整期结束时: 'restEnd', 战斗开始时: 'battleStart', 战斗中: 'battle',
  战斗结束时: 'battleEnd', 进入休整期时: 'restStart', 休整期开始时: 'restStart',
};
const covsIn = (s: string) => [...s.matchAll(/【([^】]+)】/g)].map((m) => m[1]);

export function parseTrait(text: string | undefined): Parsed {
  const out: Parsed = { rules: [], specials: [], skipped: [] };
  if (!text) return out;
  // 按触发标签切段；没有标签的段继承上一段
  const segs: { when: When[]; s: string }[] = [];
  let cur: When[] = [];
  for (const piece of text.split(/(?=<[^>]+>(?!.*”))/)) {
    const tags = [...piece.matchAll(/^(?:<([^>]+)>)+/g)];
    let body = piece;
    if (tags.length) {
      const head = tags[0][0];
      cur = [...head.matchAll(/<([^>]+)>/g)].map((m) => TAG_WHEN[m[1]]).filter(Boolean);
      body = piece.slice(head.length);
    }
    for (const s of body.split(/[；\n]/).map((x) => x.trim()).filter(Boolean)) segs.push({ when: cur, s });
  }
  for (const { when, s } of segs) {
    if (!when.length || !/层/.test(s) || /每叠加\d+层/.test(s)) continue;
    const onBench = /整备区也生效/.test(s);
    let m: RegExpMatchArray | null;
    // 临时层数 → 固定
    if ((m = s.match(/转化(\d+)层【([^】]+)】临时层数为固定层数/))) {
      const per = s.match(/场上每有一名【([^】]+)】干员/);
      out.specials.push({ k: 'convert', cov: m[2], n: Number(m[1]), perMember: per?.[1], text: s });
      continue;
    }
    if ((m = s.match(/身前一格干员提升盟约层数时，每次提升的层数额外\+(\d+)/))) { out.specials.push({ k: 'amp', n: Number(m[1]), text: s }); continue; }
    if ((m = s.match(/触发身前(一|两)格的其他干员的“获得时”类效果/))) { out.specials.push({ k: 'retrigger', tiles: m[1] === '两' ? 2 : 1, text: s }); continue; }
    if ((m = s.match(/使身前一格干员获得特质“<开启技能时>使自身已激活的盟约层数\+(\d+)（每回合至多叠加(\d+)层）/))) {
      out.specials.push({ k: 'grantFront', n: Number(m[1]), cap: Number(m[2]), text: s }); continue;
    }
    if ((m = s.match(/自身及身前一格((?:【[^】]+】)+)干员每场战斗的叠层上限\+(\d+)%/))) {
      out.specials.push({ k: 'capPct', area: 'selfFront', covs: covsIn(m[1]), pct: Number(m[2]) / 100, text: s }); continue;
    }
    if ((m = s.match(/周围八格干员每场战斗的叠层上限\+(\d+)%/))) { out.specials.push({ k: 'capPct', area: 'around8', pct: Number(m[1]) / 100, text: s }); continue; }
    if ((m = s.match(/场上其他与自身拥有相同盟约的干员在本回合战斗期的叠层上限\+(\d+)/))) { out.specials.push({ k: 'capAdd', n: Number(m[1]), text: s }); continue; }
    if (/售出价格/.test(s) && /层数/.test(s)) { out.skipped.push(`${s}（依赖售价）`); continue; }
    if ((m = s.match(/获得等同于当前调度中心等级(两倍)?的【([^】]+)】层数/))) {
      out.rules.push({ when, target: { k: 'covs', covs: [m[2]] }, n: 1, mult: { k: 'center', x: m[1] ? 2 : 1 }, needActive: false, onBench, text: s });
      continue;
    }
    if ((m = s.match(/使已激活的((?:【[^】]+】)+)临时层数\+(\d+)/))) {
      out.rules.push({ when, target: { k: 'covs', covs: covsIn(m[1]) }, n: Number(m[2]), mult: { k: 'once' }, temp: true, needActive: true, onBench, text: s });
      continue;
    }
    // 通用：“……层数+N（……至多叠加 M 层）”，一段里可能有多处
    const re = /((?:自身及身前一格干员|自身以及身前一格干员|自身及身后一格干员|自身及被召唤干员|整备区每名干员|自身)?已激活的(?:附加|核心)?盟约|当前已激活且层数最多的盟约|自身所属盟约|(?:所有)?已激活的?(?:(?:【[^】]+】)+)(?:盟约)?|(?:【[^】]+】)+)层数\+(\d+)(?:（([^）]*)）)?/g;
    let any = false;
    for (const g of s.matchAll(re)) {
      any = true;
      const who = g[1], n = Number(g[2]), paren = g[3] ?? '';
      let target: Target;
      if (/身前一格/.test(who)) target = { k: 'selfFront' };
      else if (/身后一格/.test(who)) target = { k: 'selfBack' };
      else if (/整备区每名干员/.test(who)) target = { k: 'bench' };
      else if (/层数最多/.test(who)) target = { k: 'maxActive' };
      else if (/附加盟约/.test(who)) target = { k: 'extraActive' };
      else if (/核心盟约/.test(who)) target = { k: 'coreActive' };
      else if (/自身所属盟约/.test(who)) target = { k: 'selfAny' };
      else if (/自身/.test(who)) target = { k: 'self' };
      else target = { k: 'covs', covs: covsIn(who) };
      const before = s.slice(0, g.index);
      // “使已激活的【A】层数+N，【B】层数+M”：后一处沿用前面的“已激活”
      const needActive = (/已激活/.test(who) || (target.k === 'covs' && /已激活/.test(before))) && !/无需激活/.test(paren + s);
      const cap = paren.match(/至多叠加(\d+)层/);
      let mult: Mult = cap ? { k: 'cap', cap: Number(cap[1]) } : { k: 'once' };
      let r: RegExpMatchArray | null;
      if ((r = before.match(/同一行每有(\d+)名干员/))) mult = { k: 'row', per: Number(r[1]) };
      else if (/场上每有一名携带装备的干员/.test(before)) mult = { k: 'equipped' };
      else if ((r = before.match(/场上每有一名不同阶的【([^】]+)】干员/))) mult = { k: 'distinctTiers', cov: r[1] };
      else if (/整备区每有一名干员/.test(before)) mult = { k: 'benchCount' };
      else if (/每有一名存活的我方干员/.test(before)) mult = { k: 'alive' };
      // “每次触发后升级，至多叠加 N 层”（角峰）：理想情况按升满算
      if (/每次触发后升级/.test(paren) && cap) mult = { k: 'once' };
      const nn = /每次触发后升级/.test(paren) && cap ? Number(cap[1]) : n;
      out.rules.push({ when: when.map((w) => (w === 'gain' && /刷新/.test(s) ? 'refresh' : w)), target, n: nn, mult, needActive, onBench, text: s });
    }
    if (!any) out.skipped.push(s);
  }
  return out;
}

/* ---------- 模拟 ---------- */
export interface SimOp {
  name: string;
  covs: string[]; // 所属盟约（含调和展开、自选按阵营）
  tier?: number;
  trait?: string; // 当前形态的规程特质文字
  /** 第几回合获得（1 起；买不到 = Infinity） */
  join: number;
  /** 第几回合晋级为精锐（考虑资金时），之后改用 traitElite */
  eliteAt?: number;
  traitElite?: string;
}
export interface Placed { name: string; r: number; c: number; dir: Dir }
export interface SimSettings {
  rounds: number;
  centerLevel: number;
  equipped: number;
  bench: SimOp[];
  /** 带上限效果的达成率（1 = 理想情况，每回合叠满） */
  rate: number;
  /** 场地格子行列数（理想：全部可部署） */
  rows: number; cols: number;
  /** 每回合的调度中心等级（考虑资金时）；没有就用 centerLevel */
  centerByRound?: number[];
  /** 每回合累计买到的装备件数（考虑资金时）；没有就用 equipped */
  equippedByRound?: number[];
  /** 每回合花掉的资金（考虑资金时，“每消耗 N 资金”类特质用；没有就按上限） */
  spentByRound?: number[];
  /** 选用的策略 id（src/data/bands.ts）；这里只算铃兰【御守之力】：每回合休整期触发 1 名干员的“获得时”特质 */
  band?: string;
}
export interface RoundRow {
  round: number;
  /** 战斗中（叠满后，含临时层数）的层数，用来算伤害 */
  battle: Record<string, number>;
  /** 本回合结束、转换临时层数后的固定层数 */
  fixed: Record<string, number>;
  temp: Record<string, number>;
  active: Record<string, number>; // 盟约 → 激活档（0 = 未激活）
}
export interface SimResult {
  rows: RoundRow[];
  final: RoundRow;
  /** 每名干员（及盟约效果）给每个盟约贡献的层数（整场合计） */
  contrib: Record<string, Record<string, number>>;
  counts: Record<string, number>;
  skipped: { name: string; text: string }[];
}

const DV: Record<Dir, [number, number]> = { up: [-1, 0], down: [1, 0], left: [0, -1], right: [0, 1] };
export const frontOf = (p: Placed, k = 1): [number, number] => [p.r + DV[p.dir][0] * k, p.c + DV[p.dir][1] * k];
export const backOf = (p: Placed): [number, number] => [p.r - DV[p.dir][0], p.c - DV[p.dir][1]];
const parseCache = new Map<string, Parsed>();
export const parsedOf = (t?: string) => {
  if (!t) return { rules: [], specials: [], skipped: [] } as Parsed;
  let p = parseCache.get(t);
  if (!p) parseCache.set(t, (p = parseTrait(t)));
  return p;
};

/** 整备区成员也计入激活人数的盟约（官方 bondInfoDict.activeCondition = BOARD_AND_DECK） */
export const DECK_COVS = ['奇迹', '远见', '投资人'];
/** 盟约激活档：场上不同名成员数达到的最高门槛（奇迹 / 远见 / 投资人的整备区成员也计入） */
export function activation(field: SimOp[], bench: SimOp[]) {
  const counts: Record<string, number> = {};
  const add = (o: SimOp, cov: string) => { counts[cov] = (counts[cov] ?? 0) + 1; };
  const seen = new Set<string>();
  for (const o of field) { if (seen.has(o.name)) continue; seen.add(o.name); o.covs.forEach((c) => add(o, c)); }
  for (const o of bench) { if (seen.has(o.name)) continue; seen.add(o.name); o.covs.filter((c) => DECK_COVS.includes(c)).forEach((c) => add(o, c)); }
  const level: Record<string, number> = {};
  for (const [c, n] of Object.entries(counts)) level[c] = Math.max(0, ...(THRESHOLDS[c] ?? []).filter((t) => n >= t));
  return { counts, level };
}

export function simulate(team: SimOp[], place: Placed[], set: SimSettings): SimResult {
  const pos = new Map(place.map((p) => [p.name, p]));
  const at = new Map(place.map((p) => [`${p.r},${p.c}`, p.name]));
  const byName = new Map(team.map((o) => [o.name, o]));
  const layers: Record<string, number> = {};
  let temp: Record<string, number> = {};
  const contrib: Record<string, Record<string, number>> = {};
  const rows: RoundRow[] = [];
  const skipped: SimResult['skipped'] = [];
  const traitAt = (o: SimOp, round: number) => (o.eliteAt !== undefined && round >= o.eliteAt ? o.traitElite : o.trait);
  let parsed = new Map(team.map((o) => [o.name, parsedOf(traitAt(o, set.rounds))]));
  const benchParsed = set.bench.map((o) => ({ o, p: parsedOf(o.trait) }));
  for (const [n, p] of [...parsed, ...benchParsed.map((b) => [b.o.name, b.p] as const)]) p.skipped.forEach((t) => skipped.push({ name: n, text: t }));

  const neighbor = (name: string, f: (p: Placed) => [number, number]) => {
    const p = pos.get(name); if (!p) return undefined;
    const [r, c] = f(p);
    return at.get(`${r},${c}`);
  };
  const around8 = (a: Placed, b: Placed) => a !== b && Math.abs(a.r - b.r) <= 1 && Math.abs(a.c - b.c) <= 1;

  // 叠层上限加成（只影响战斗中带上限的效果）
  const capMod = (name: string) => {
    let pct = 0, add = 0;
    const me = pos.get(name); const op = byName.get(name);
    for (const [src, p] of parsed) {
      for (const sp of p.specials) {
        if (sp.k === 'capPct') {
          const sp_ = pos.get(src); if (!sp_ || !me) continue;
          if (sp.area === 'selfFront') {
            const ok = (src === name || neighbor(src, (x) => frontOf(x)) === name) && (!sp.covs || sp.covs.some((c) => op?.covs.includes(c)));
            if (ok) pct += sp.pct;
          } else if (around8(sp_, me)) pct += sp.pct;
        } else if (sp.k === 'capAdd' && src !== name) {
          const s = byName.get(src);
          if (s && op && s.covs.some((c) => op.covs.includes(c))) add += sp.n;
        }
      }
    }
    return { pct, add };
  };

  for (let round = 1; round <= set.rounds; round++) {
    parsed = new Map(team.map((o) => [o.name, parsedOf(traitAt(o, round))]));
    const field = team.filter((o) => o.join <= round);
    const { counts, level } = activation(field, set.bench);
    const active = (c: string) => (level[c] ?? 0) > 0;
    const fieldSet = new Set(field.map((o) => o.name));

    const give = (src: string, cov: string, v: number, isTemp?: boolean) => {
      if (v <= 0) return;
      if (isTemp) temp[cov] = (temp[cov] ?? 0) + v;
      else layers[cov] = (layers[cov] ?? 0) + v;
      (contrib[src] ??= {})[cov] = (contrib[src]?.[cov] ?? 0) + v;
    };
    const targetsOf = (o: SimOp, t: Target, need: boolean): string[] => {
      const ok = (c: string) => !need || active(c);
      switch (t.k) {
        case 'covs': return t.covs.filter(ok);
        case 'self': return o.covs.filter(ok);
        case 'selfAny': return [...o.covs];
        case 'selfFront': case 'selfBack': {
          const nb = neighbor(o.name, t.k === 'selfFront' ? (x) => frontOf(x) : backOf);
          const other = nb && fieldSet.has(nb) ? byName.get(nb) : undefined;
          return [...new Set([...o.covs, ...(other?.covs ?? [])])].filter(ok);
        }
        case 'maxActive': {
          const act = Object.keys(level).filter(active);
          if (!act.length) return [];
          return [act.reduce((a, b) => ((layers[b] ?? 0) > (layers[a] ?? 0) ? b : a))];
        }
        case 'extraActive': return EXTRA.filter(active);
        case 'coreActive': return CORE.filter(active);
        case 'allActive': return Object.keys(level).filter(active);
        case 'bench': return [...new Set(set.bench.flatMap((b) => b.covs))].filter(ok);
      }
    };
    const timesOf = (o: SimOp, r: Rule): number => {
      const m = r.mult;
      switch (m.k) {
        case 'once': return 1;
        case 'cap': {
          const per = set.spentByRound && r.text.match(/每消耗(\d+)资金/);
          if (per) return Math.min(Math.floor((m.cap * set.rate) / r.n), Math.floor((set.spentByRound![round - 1] ?? 0) / Number(per[1])));
          if (!r.when.includes('battle')) return Math.floor((m.cap * set.rate) / r.n);
          const { pct, add } = capMod(o.name);
          return Math.floor(((m.cap * (1 + pct) + add) * set.rate) / r.n);
        }
        case 'row': {
          const p = pos.get(o.name); if (!p) return 0;
          const inRow = place.filter((x) => x.r === p.r && fieldSet.has(x.name)).length;
          return Math.floor(inRow / m.per);
        }
        case 'equipped': return Math.min(set.equipped, set.equippedByRound?.[round - 1] ?? set.equipped, field.length);
        case 'distinctTiers': return new Set(field.filter((x) => x.covs.includes(m.cov) && x.tier).map((x) => x.tier)).size;
        case 'benchCount': return set.bench.length;
        case 'alive': return field.length;
        case 'center': return (set.centerByRound?.[round - 1] ?? set.centerLevel) * m.x;
      }
    };
    // 放大器：身前一格的干员每次提升层数额外 +N
    const ampFor = (name: string) => {
      let n = 0;
      for (const [src, p] of parsed) for (const sp of p.specials) if (sp.k === 'amp' && fieldSet.has(src) && neighbor(src, (x) => frontOf(x)) === name) n += sp.n;
      return n;
    };
    const fire = (o: SimOp, r: Rule, srcLabel = o.name) => {
      const tg = targetsOf(o, r.target, r.needActive);
      const times = timesOf(o, r);
      const amp = ampFor(o.name);
      for (const c of tg) give(srcLabel, c, r.n * times + amp * (r.mult.k === 'cap' ? times : 1), r.temp);
    };
    const runPhase = (w: When) => {
      for (const o of field) {
        if (w === 'gain' && o.join !== round) continue;
        for (const r of parsed.get(o.name)!.rules) if (r.when.includes(w)) fire(o, r);
        if (w === 'battle') {
          // 身后一格的干员给了“开启技能时 +N（每回合至多 M）”
          for (const [src, p] of parsed) for (const sp of p.specials) {
            if (sp.k === 'grantFront' && fieldSet.has(src) && neighbor(src, (x) => frontOf(x)) === o.name) {
              fire(o, { when: ['battle'], target: { k: 'self' }, n: sp.n, mult: { k: 'cap', cap: sp.cap }, needActive: true, text: sp.text }, `${src}→${o.name}`);
            }
          }
        }
      }
      for (const { o, p } of benchParsed) for (const r of p.rules) {
        if (!r.onBench || !r.when.includes(w)) continue;
        if (w === 'gain' && o.join !== round) continue;
        fire(o, r, `${o.name}（整备区）`);
      }
      // 盟约自身效果：助力 2/3 档，休整期结束时所有已激活盟约层数 +2 / +4
      if (w === 'restEnd' && (level['助力'] ?? 0) > 0) {
        const n = level['助力'] >= 3 ? 4 : 2;
        for (const c of Object.keys(level).filter(active)) give('盟约·助力', c, n);
      }
    };

    // 进入休整期时（第 2 回合起，上一场战斗之后）
    if (round > 1) {
      for (const o of field) {
        if (o.join >= round) continue;
        const p = parsed.get(o.name)!;
        for (const r of p.rules) if (r.when.includes('restStart')) fire(o, r);
        for (const sp of p.specials) {
          if (sp.k === 'convert') {
            const k = sp.perMember ? field.filter((x) => x.covs.includes(sp.perMember!)).length : 1;
            const v = Math.min(temp[sp.cov] ?? 0, sp.n * k);
            if (v > 0) { temp[sp.cov] -= v; give(o.name, sp.cov, v); }
          } else if (sp.k === 'retrigger') {
            for (let k = 1; k <= sp.tiles; k++) {
              const nb = neighbor(o.name, (x) => frontOf(x, k));
              const other = nb && fieldSet.has(nb) ? byName.get(nb) : undefined;
              if (other) for (const r of parsed.get(other.name)!.rules) if (r.when.includes('gain')) fire(other, r, `${o.name}→${other.name}`);
            }
          }
        }
      }
      temp = {};
    }
    runPhase('gain');
    if (set.band === 'band_gain') {
      // 铃兰【御守之力】（消耗 0，每回合用一次）：挑“获得时”特质给层数最多的在场干员
      const worth = (o: SimOp) => parsed.get(o.name)!.rules.filter((r) => r.when.includes('gain'))
        .reduce((s, r) => s + targetsOf(o, r.target, r.needActive).length * r.n * timesOf(o, r), 0);
      const best = field.reduce<{ o?: SimOp; v: number }>((b, o) => { const v = worth(o); return v > b.v ? { o, v } : b; }, { v: 0 });
      if (best.o) for (const r of parsed.get(best.o.name)!.rules) if (r.when.includes('gain')) fire(best.o, r, `铃兰策略→${best.o.name}`);
    }
    runPhase('refresh');
    runPhase('restEnd');
    runPhase('battleStart');
    runPhase('battle');
    runPhase('battleEnd');
    const covsNow = new Set([...Object.keys(layers), ...Object.keys(temp), ...Object.keys(level)]);
    const battle: Record<string, number> = {};
    for (const c of covsNow) battle[c] = (layers[c] ?? 0) + (temp[c] ?? 0);
    rows.push({ round, battle, fixed: { ...layers }, temp: { ...temp }, active: { ...level } });
    void counts;
  }
  const final = rows[rows.length - 1];
  return { rows, final, contrib, counts: activation(team.filter((o) => o.join <= set.rounds), set.bench).counts, skipped };
}

/** 默认特质文字：普通 / 精锐 */
export const traitOf = (name: string, elite: boolean) => {
  const t = TRAITS[name];
  return t ? (elite ? t[1] ?? t[0] : t[0]) : undefined;
};

/** 规则是否和站位有关（身前 / 身后 / 同一行 / 周围） */
export const positional = (p: Parsed) =>
  p.rules.some((r) => r.target.k === 'selfFront' || r.target.k === 'selfBack' || r.mult.k === 'row') ||
  p.specials.some((s) => s.k !== 'convert' && s.k !== 'capAdd');
