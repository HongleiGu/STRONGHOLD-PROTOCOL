/*
 * 生成伤害计算器用的干员数据 public/data/calc-ops.json
 *
 * 数据来源：游戏解包数据 Kengxxiao/ArknightsGameData（zh_CN），PRTS 的干员页面也来自同一份数据。
 * 干员名单取自 src/data/operators.ts 的 TIERS；养成状态按 PRTS「卫戍协议·规程」模拟配置：
 *   Ⅰ  普通 精英1 Lv.55 技能4         精锐 精英2 Lv.50 技能7 模组1
 *   Ⅱ  普通 精英1 Lv.60 技能4         精锐 精英2 Lv.55 技能7 模组1
 *   Ⅲ–Ⅴ 普通 精英2 Lv.1 技能4         精锐 精英2 Lv.60 技能7 模组1
 *   Ⅵ  普通 精英2 Lv.1 技能4         精锐 精英2 Lv.60 技能7 模组3
 *   信赖 0%，潜能按 1 潜计算（页面未写潜能）。
 *
 * 用法：node scripts/build-calc-data.mjs [缓存目录，默认 .cache/gamedata]
 *   缓存目录里没有表就自动下载（约 37MB）。
 */
import fs from 'node:fs';
import path from 'node:path';

const ROOT = path.resolve(import.meta.dirname, '..');
const CACHE = path.resolve(process.argv[2] ?? path.join(ROOT, '.cache/gamedata'));
const OUT = path.join(ROOT, 'public/data/calc-ops.json');
const BASE = 'https://raw.githubusercontent.com/Kengxxiao/ArknightsGameData/master/zh_CN/gamedata/excel/';
const TABLES = ['character_table', 'char_patch_table', 'skill_table', 'uniequip_table', 'battle_equip_table'];

async function load(name) {
  const file = path.join(CACHE, `${name}.json`);
  if (!fs.existsSync(file)) {
    fs.mkdirSync(CACHE, { recursive: true });
    console.log('下载', name);
    const res = await fetch(BASE + name + '.json');
    if (!res.ok) throw new Error(`${name}: HTTP ${res.status}`);
    fs.writeFileSync(file, Buffer.from(await res.arrayBuffer()));
  }
  return JSON.parse(fs.readFileSync(file, 'utf8'));
}

/* ---------- 干员名单（从 operators.ts 的 TIERS 读出） ---------- */
function readTiers() {
  const src = fs.readFileSync(path.join(ROOT, 'src/data/operators.ts'), 'utf8');
  const block = src.match(/const TIERS[^{]*{([\s\S]*?)\n};/)[1];
  const tiers = {};
  for (const line of block.split('\n')) {
    const m = line.match(/^\s*(\d):\s*\[(.*)\]/);
    if (m) for (const [, n] of m[2].matchAll(/'([^']+)'/g)) tiers[n] = Number(m[1]);
  }
  return tiers;
}

/** 名字对不上游戏数据的干员 */
const ALIAS = { 暴躁铁皮: '“暴躁铁皮”', '阿米娅(医疗)': ['阿米娅', 'MEDIC'] };

const CONFIG = {
  1: [{ phase: 1, level: 55, skill: 4, mod: 0 }, { phase: 2, level: 50, skill: 7, mod: 1 }],
  2: [{ phase: 1, level: 60, skill: 4, mod: 0 }, { phase: 2, level: 55, skill: 7, mod: 1 }],
  3: [{ phase: 2, level: 1, skill: 4, mod: 0 }, { phase: 2, level: 60, skill: 7, mod: 1 }],
  6: [{ phase: 2, level: 1, skill: 4, mod: 0 }, { phase: 2, level: 60, skill: 7, mod: 3 }],
};
CONFIG[4] = CONFIG[5] = CONFIG[3];

const phaseNo = (p) => Number(String(p).replace('PHASE_', ''));
const bbObj = (bb = []) => Object.fromEntries(bb.map((x) => [x.key, x.valueStr ?? x.value]));

/** 把 {atk:0%} 之类的模板换成数值，去掉颜色标签 */
function render(desc, bb) {
  if (!desc) return '';
  const lower = Object.fromEntries(Object.entries(bb).map(([k, v]) => [k.toLowerCase(), v]));
  return desc
    .replace(/\{(-?)([^}:]+)(?::([^}]+))?\}/g, (all, neg, key, fmt) => {
      let v = lower[key.toLowerCase()];
      if (typeof v !== 'number') return v ?? all;
      if (neg) v = -v;
      if (fmt && fmt.includes('%')) {
        const d = (fmt.split('.')[1] ?? '').replace('%', '').length;
        return `${+(v * 100).toFixed(d)}%`;
      }
      return String(+v.toFixed(fmt?.split('.')[1]?.length ?? 2));
    })
    .replace(/<[@$][^>]*>/g, '')
    .replace(/<\/>/g, '');
}

function attrsAt(ch, phase, level) {
  const ph = ch.phases[Math.min(phase, ch.phases.length - 1)];
  const lv = Math.min(level, ph.maxLevel);
  const [a, b] = ph.attributesKeyFrames;
  const t = b && b.level > a.level ? (lv - a.level) / (b.level - a.level) : 0;
  const v = (k) => a.data[k] + ((b?.data[k] ?? a.data[k]) - a.data[k]) * t;
  return {
    actualPhase: ch.phases.indexOf(ph), actualLevel: lv,
    hp: Math.round(v('maxHp')), atk: Math.round(v('atk')), def: Math.round(v('def')),
    res: +v('magicResistance').toFixed(1), interval: a.data.baseAttackTime, aspd: a.data.attackSpeed,
    block: a.data.blockCnt, cost: a.data.cost, respawn: a.data.respawnTime,
  };
}

/** 选出当前精英/等级下（0 潜能）生效的候选 */
function pick(cands, phase, level) {
  let best = null;
  for (const c of cands ?? []) {
    const u = c.unlockCondition ?? c.unlockCond;
    if ((c.requiredPotentialRank ?? 0) > 0) continue;
    const p = phaseNo(u.phase);
    if (p < phase || (p === phase && u.level <= level)) best = c;
  }
  return best;
}

function buildForm(ch, cfg, tables, charId) {
  const attr = attrsAt(ch, cfg.phase, cfg.level);
  const phase = attr.actualPhase, level = attr.actualLevel;

  const tr = pick(ch.trait?.candidates, phase, level);
  const traitBB = bbObj(tr?.blackboard);
  const trait = { desc: render(tr?.overrideDescripton || ch.description, traitBB), bb: traitBB };

  const talents = (ch.talents ?? []).map((g, i) => {
    const c = pick(g.candidates, phase, level);
    if (!c || c.isHideTalent) return null;
    const bb = bbObj(c.blackboard);
    return { index: i, prefab: c.prefabKey, name: c.name, desc: render(c.description, bb), bb };
  }).filter(Boolean);

  const skills = (ch.skills ?? []).map((s, i) => {
    if (!s.skillId || phaseNo(s.unlockCond.phase) > phase) return null;
    const t = tables.skill[s.skillId];
    if (!t) return null;
    const l = t.levels[Math.min(cfg.skill, t.levels.length) - 1];
    const bb = bbObj(l.blackboard);
    return {
      no: i + 1, id: s.skillId, name: l.name, desc: render(l.description, bb), bb,
      skillType: l.skillType, durationType: l.durationType, duration: l.duration,
      spType: l.spData.spType, spCost: l.spData.spCost, initSp: l.spData.initSp,
    };
  }).filter(Boolean);

  const modules = [];
  if (cfg.mod && phase === 2) {
    for (const eid of tables.uni.charEquip[charId] ?? []) {
      const info = tables.uni.equipDict[eid];
      const be = tables.battle[eid];
      if (!info || !be || info.typeIcon === 'original') continue;
      const st = be.phases[Math.min(cfg.mod, be.phases.length) - 1];
      const m = {
        id: eid, name: info.uniEquipName, type: [info.typeName1, info.typeName2].filter(Boolean).join('-'),
        stage: st.equipLevel, attr: bbObj(st.attributeBlackboard), trait: null, talent: null,
      };
      for (const part of st.parts) {
        if (part.isToken) continue;
        if (part.target === 'TRAIT' || part.target === 'DISPLAY') {
          const c = part.overrideTraitDataBundle?.candidates?.filter((x) => (x.requiredPotentialRank ?? 0) === 0).at(-1);
          if (c) { const bb = bbObj(c.blackboard); m.trait = { desc: render(c.additionalDescription || c.overrideDescripton, bb), override: !c.additionalDescription, bb }; }
        } else if (part.target.startsWith('TALENT')) {
          const c = part.addOrOverrideTalentDataBundle?.candidates?.filter((x) => (x.requiredPotentialRank ?? 0) === 0).at(-1);
          if (c) { const bb = bbObj(c.blackboard); m.talent = { index: c.talentIndex, prefab: c.prefabKey, name: c.name, desc: render(c.upgradeDescription || c.description, bb), bb }; }
        }
      }
      modules.push(m);
    }
  }
  return {
    phase, level, skillLevel: cfg.skill, moduleStage: cfg.mod,
    note: phase !== cfg.phase || level !== cfg.level ? `该干员无法达到 精英${cfg.phase} Lv.${cfg.level}，按 精英${phase} Lv.${level} 计算` : undefined,
    attr, trait, talents, skills, modules,
  };
}

const [character, patch, skill, uni, battle] = await Promise.all(TABLES.map(load));
// 阿米娅的近卫 / 医疗形态在 char_patch_table 里
Object.assign(character, patch.patchChars);
const tables = { skill, uni, battle };
const tiers = readTiers();

const byName = new Map();
for (const [id, ch] of Object.entries(character)) {
  if (!id.startsWith('char_')) continue;
  (byName.get(ch.name) ?? byName.set(ch.name, []).get(ch.name)).push([id, ch]);
}

const out = {};
const missing = [];
for (const [name, tier] of Object.entries(tiers)) {
  const alias = ALIAS[name];
  const want = Array.isArray(alias) ? alias[0] : alias ?? name;
  let hits = byName.get(want) ?? [];
  if (Array.isArray(alias)) hits = hits.filter(([, c]) => c.profession === alias[1]);
  if (!hits.length) { missing.push(name); continue; }
  const [id, ch] = hits[0];
  const [n, e] = CONFIG[tier];
  out[name] = {
    name, id, tier, rarity: Number(String(ch.rarity).replace('TIER_', '')),
    profession: ch.profession, subProf: ch.subProfessionId, position: ch.position,
    forms: { normal: buildForm(ch, n, tables, id), elite: buildForm(ch, e, tables, id) },
  };
}

/* ---------- 自选编队：名单外、自己持有的 6★ 干员 ----------
 * PRTS：第Ⅴ、Ⅵ阶各有 6 个自选槽位，模拟开始时每阶选 0–2 名（共至多 4 名）；不能选已在名单中的固定干员；
 * 按实际阵营分配核心盟约，没有匹配的改为「协防干员」；自选干员没有任何特质。
 * PRTS 没写自选干员的养成状态，这里按所在阶的配置：Ⅵ阶（精锐 模组3）为默认，另给Ⅴ阶（精锐 模组1）一个形态。 */
const NATION_COV = {
  yan: '炎', lungmen: '炎', sargon: '萨尔贡', victoria: '维多利亚', kjerag: '谢拉格', egir: '阿戈尔',
  siracusa: '叙拉古', kazimierz: '卡西米尔', ursus: '乌萨斯', iberia: '伊比利亚', leithanien: '莱塔尼亚',
};
const rosterIds = new Set(Object.values(out).map((o) => o.id));
const patchIds = new Set(Object.keys(patch.patchChars ?? {}));
let picks = 0;
for (const [id, ch] of Object.entries(character)) {
  if (!id.startsWith('char_') || patchIds.has(id) || rosterIds.has(id) || out[ch.name]) continue;
  if (ch.isNotObtainable || !['TIER_6', 5].includes(ch.rarity)) continue;
  if (['TOKEN', 'TRAP'].includes(ch.profession)) continue;
  const cov = NATION_COV[ch.nationId];
  out[ch.name] = {
    name: ch.name, id, tier: 6, rarity: 6, pick: true, covenants: [cov ?? '协防干员'], nation: ch.nationId ?? undefined,
    profession: ch.profession, subProf: ch.subProfessionId, position: ch.position,
    forms: {
      normal: buildForm(ch, CONFIG[6][0], tables, id),
      elite: buildForm(ch, CONFIG[6][1], tables, id),
      elite5: buildForm(ch, CONFIG[5][1], tables, id),
    },
  };
  picks++;
}
console.log(`自选 6★ 干员 ${picks} 名`);

// 网站其他地方（编辑器、站位图、盟约页）也要能选到自选干员：写一份名单到 src/data/picks.ts
{
  const list = Object.values(out).filter((o) => o.pick)
    .sort((a, b) => a.covenants[0].localeCompare(b.covenants[0], 'zh') || a.name.localeCompare(b.name, 'zh'));
  const body = list.map((o) => `  [${JSON.stringify(o.name)}, ${JSON.stringify(o.covenants[0])}],`).join('\n');
  fs.writeFileSync(path.join(ROOT, 'src/data/picks.ts'), `/*
 * 自选编队干员：名单外、玩家自己持有的 6★（由 scripts/build-calc-data.mjs 生成，勿手改）
 * 规则（PRTS 规程页）：Ⅴ、Ⅵ 阶各 6 个自选槽，每阶选 0–2 名、共至多 4 名；按实际阵营分配核心盟约，没有匹配的分到协防干员；没有特质。
 */
export const PICKS: [name: string, covenant: string][] = [
${body}
];
`);
}

fs.mkdirSync(path.dirname(OUT), { recursive: true });
fs.writeFileSync(OUT, JSON.stringify({ source: 'Kengxxiao/ArknightsGameData zh_CN', generated: new Date().toISOString().slice(0, 10), ops: out }));
console.log(`写出 ${Object.keys(out).length} 名干员 → ${path.relative(ROOT, OUT)} (${(fs.statSync(OUT).size / 1024).toFixed(0)} KB)`);
if (missing.length) console.log('游戏数据里找不到：', missing.join('、'));
