/*
 * 卫戍协议·规程 盟约数据
 * 来源：PRTS「卫戍协议·规程/PRTS盟约记录/盟约报告」
 * 效果文字为整理转述（数值保留原文公式）；verified: false 的条目只取得了摘要，需对照游戏内核实。
 */
import type { Covenant } from '@/lib/types';

export const COVENANTS: Covenant[] = [
  /* ---------- 核心盟约 ---------- */
  { name: '炎', kind: 'core', verified: true, levels: [
    { n: 3, text: '炎干员攻击力 +(23+0.9×层数)%' },
    { n: 6, text: '炎干员每次攻击额外造成 20% 攻击力的随机元素伤害；敌人元素损伤恢复速度 +(80+1.5×层数)%' },
  ] },
  { name: '萨尔贡', kind: 'core', verified: true, levels: [
    { n: 3, text: '萨尔贡干员开启技能时，所有萨尔贡干员攻速 +12（上限 +300），持续 (5+0.22×层数) 秒' },
    { n: 6, text: '开启技能时放置流沙地块，其上敌人减速 (20+0.025×层数)% 并持续受到法术伤害' },
  ] },
  { name: '维多利亚', kind: 'core', verified: true, levels: [
    { n: 3, text: '携带装备的维多利亚干员造成 (125+0.8×层数)% 伤害；每 25 层获得 1 件随机效果的维式重锤' },
    { n: 6, text: '每携带 1 件装备攻击力 +40%（进阶装备 +80%）' },
  ] },
  { name: '谢拉格', kind: 'core', verified: true, levels: [
    { n: 3, text: '谢拉格干员造成 125% 伤害，对寒冷 / 冻结敌人造成 (135+1×层数)%；每 100 层获得 1 个谢拉格不融冰' },
    { n: 6, text: '每 25 秒刮一阵寒风，使敌人寒冷 (20+0.1×层数) 秒' },
  ] },
  { name: '阿戈尔', kind: 'core', verified: true, levels: [
    { n: 3, text: '阿戈尔干员最大生命 +(35+1×层数)%；战斗开始时吞噬身前一格干员，造成 5000 物理伤害并获得其攻击力和阻挡数' },
    { n: 6, text: '前 3 名被击倒的阿戈尔干员复活一次' },
  ] },
  { name: '叙拉古', kind: 'core', verified: true, levels: [
    { n: 3, text: '叙拉古干员部署后攻速 +(25+0.8×层数)%，持续 (32+0.4×层数) 秒' },
    { n: 6, text: '部署后进入隐匿；每次攻击 3% 概率造成 (5000+50×层数) 真实伤害并恐惧' },
  ] },
  { name: '卡西米尔', kind: 'core', verified: true, levels: [
    { n: 3, text: '每有干员部署，卡西米尔干员攻击力 +20%（上限 +(50+1×层数)%）' },
    { n: 6, text: '地面卡西米尔干员被击倒时由休整区最右侧的卡西米尔干员替换上场；开技能或部署 30 秒后攻击附带 55% 真实伤害' },
  ] },
  { name: '乌萨斯', kind: 'core', verified: true, levels: [
    { n: 3, text: '乌萨斯干员攻击力 +(35+0.75×层数)%，生命 +(10+0.3×层数)%；击杀获得临时层数' },
    { n: 6, text: '受到伤害的 (15+0.05×层数)% 转为 10 秒内的生命流失，并每秒对阻挡的敌人造成法术伤害' },
  ] },
  { name: '伊比利亚', kind: 'core', verified: true, levels: [
    { n: 3, text: '伊比利亚干员与炼金单位攻击附加每秒 (11+0.06×层数)% 攻击力的持续法术伤害（最多 10 层，10 秒）' },
    { n: 6, text: '持续伤害翻倍，目标减速，20% 概率传导' },
  ] },
  { name: '莱塔尼亚', kind: 'core', verified: true, levels: [
    { n: 3, text: '莱塔尼亚干员与召唤物攻击力 +(30+1×层数)%；敌人被击倒时召唤「一小节」（上限 10）' },
    { n: 6, text: '概率改为召唤「一支乐队」，攻速 +20，召唤上限 20' },
  ] },

  /* ---------- 附加盟约 ---------- */
  { name: '精准', kind: 'extra', verified: true, levels: [
    { n: 2, text: '精准干员攻击力 +(10+1.2×层数)%' },
    { n: 3, text: '范围扩大到所有远程干员；攻击无视 30% 防御和法抗' },
  ] },
  { name: '迅捷', kind: 'extra', verified: true, levels: [
    { n: 2, text: '技能结束时 (20+0.35×层数)% 概率回复 12 技力；40 层时所有干员技能结束都有同等概率额外回复 15 技力' },
  ] },
  { name: '灵巧', kind: 'extra', verified: true, levels: [
    { n: 2, text: '灵巧干员及周围 4 格干员攻速 +(10+1×层数)；40 层时范围变为周围 8 格' },
  ] },
  { name: '坚守', kind: 'extra', verified: true, levels: [
    { n: 2, text: '所有干员生命 +(25+1.2×层数)%' },
    { n: 3, text: '非坚守干员 40% 的伤害由坚守干员分担；坚守干员反弹法术伤害并施加 5 秒脆弱' },
  ] },
  { name: '助力', kind: 'extra', verified: true, levels: [
    { n: 2, text: '所有干员防御 +(15+1.2×层数)%，再部署时间 -30%；休整期结束时所有已激活盟约层数 +2' },
    { n: 3, text: '休整期结束时层数改为 +4' },
  ] },
  { name: '远见', kind: 'extra', verified: true, levels: [
    { n: 2, text: '每 10 层 +2 资金；80 层时远见干员购买价永久 -1，150 层时再 -1；休整区的远见干员也计入激活' },
  ] },
  { name: '奇迹', kind: 'extra', verified: true, levels: [
    { n: 2, text: '刷新调度中心时 (18+0.25×层数)% 概率不消耗资金；100 层时刷新必出 1 名当前调度等级的干员；休整区的奇迹干员也计入激活' },
  ] },
  { name: '投资人', kind: 'extra', verified: true, levels: [
    { n: 3, text: '「获得时」类特质触发 2 次，100 层时触发 3 次；休整区干员也计入激活' },
  ] },
  { name: '突袭', kind: 'extra', verified: true, levels: [
    { n: 2, text: '干员空闲 10 秒且范围内无敌人时，保留技力再部署到地面敌人身边，期间攻击 / 生命 +(25+1×层数)%；50 层时所有干员攻速 +50' },
  ] },
  { name: '不屈', kind: 'extra', verified: true, levels: [
    { n: 2, text: '地面干员被击倒时 (18+0.4×层数)% 概率立即重新部署' },
    { n: 3, text: '每有地面干员被击倒，所有干员 +5 技力' },
  ] },
  { name: '聚合', kind: 'extra', verified: false, levels: [
    { n: 2, text: '聚合干员攻击范围内的友方持续回复生命' },
    { n: 3, text: '攻击范围内的友方获得护盾' },
  ] },
  { name: '奥术', kind: 'extra', verified: false, levels: [
    { n: 2, text: '奥术干员攻击额外造成一次法术伤害' },
    { n: 3, text: '每次命中降低敌人法抗' },
  ] },

  /* ---------- 特殊盟约 ---------- */
  { name: '调和', kind: 'special', verified: false, levels: [
    { n: 1, text: '激活时使核心盟约激活人数 +1' },
  ] },
  { name: '协防干员', kind: 'special', verified: false, levels: [
    { n: 2, text: '所有干员受到的物理和法术伤害 -20%；协防干员造成 120% 伤害（精锐 140%）' },
  ] },
  { name: '独行', kind: 'special', verified: false, levels: [
    { n: 1, text: '场上只有 1 名独行干员时，其攻击力和生命 +60%，初始技力 +15' },
  ] },
  { name: '绝技', kind: 'special', verified: false, levels: [
    { n: 2, text: '2 名精锐干员在场时精锐干员攻击力 +30%' },
    { n: 5, text: '精锐干员技力消耗 -30%' },
  ] },
];

export const COVENANT_KIND_LABEL = { core: '核心盟约', extra: '附加盟约', special: '特殊盟约' } as const;

export const findCovenant = (name: string) => COVENANTS.find((c) => c.name === name);
