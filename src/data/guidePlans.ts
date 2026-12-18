/*
 * 理想模拟的「参考方案」：B 站 12.2 大更新（2026-12-02）之后的攻略，按攻略给的阵容 / 策略 / 升本节奏放进模拟器。
 * 阵容按攻略的「最终阵容」，顺序 = 购买优先级；升本节奏 minUp[L] = 攻略说的最早第几回合到 L 级（99 = 攻略不主动升）。
 * 攻略里靠运气的部分（找对子、碰六本、刷新找卡）按理想情况处理：想要的干员都能刷到，三合一的晋级奖励正好是阵容里缺的。
 */
import type { Policy } from '@/lib/economy';

export interface GuidePlan {
  id: string;
  /** 例如「铃兰迅捷叙」 */
  title: string;
  /** 策略 id（src/data/bands.ts） */
  band: string;
  /** 攻略广场里对应的攻略（content/strategies/<id>.json） */
  strategy: string;
  source: { author: string; title: string; url: string; date: string };
  carry: string;
  /** 场上 8 人，顺序 = 购买优先级 */
  team: string[];
  bench: string[];
  focus: string[];
  policy: Policy;
  pickTier?: Record<string, number>;
  convert?: Record<string, string[]>;
  /** 攻略原话的升本节奏 */
  rhythm: string;
  /** 模拟时的取舍 */
  notes: string[];
}

const up = (l2: number, l3: number, l4: number, l5: number, l6: number) => [0, 0, l2, l3, l4, l5, l6];

export const GUIDE_PLANS: GuidePlan[] = [
  {
    id: 'linglan-xu',
    title: '铃兰迅捷叙拉古',
    band: 'band_gain',
    strategy: 'linglan-xunjie-xu',
    source: { author: '柠檬味の小小猪', title: '最高上限！铃兰叙拉古运营思路保姆级解说一图流', url: 'https://www.bilibili.com/video/BV1HtC8zUEfW/', date: '2026-12-08' },
    carry: '贝洛内',
    team: ['奥斯塔', '忍冬', '青枳', '伺夜', '斥罪', '安洁莉娜', '铃兰', '贝洛内'],
    bench: ['锡人', '山', '可露希尔'],
    focus: ['叙拉古', '迅捷'],
    policy: { minUp: up(2, 4, 7, 10, 99), eager: false, order: 'spread' },
    rhythm: '第 2 回合有对子升 2 本；4/5 回合 3 本；7/8 回合 4 本；有铃兰或凑齐 3 投资人就升 5 本，最迟第 11 回合',
    notes: [
      '最终阵容按「至少 6 叙拉古 2 迅捷」：7 名叙拉古 + 青枳（迅捷，背对忍冬叠层）；贝洛内 1 技能当终端',
      '3 名投资人放整备区（投资人在整备区也计入激活人数）',
      '攻略里铃兰策略前期给奥斯塔拿刷新、后期给忍冬叠层；模拟按每回合挑“获得时”给层数最多的干员',
    ],
  },
  {
    id: 'baisong-yan',
    title: '拜松炎（炎维灵巧）',
    band: 'band_closeout',
    strategy: 'baisong-yan',
    source: { author: '丨双生花丨15000杯卫王', title: '灵迅炎维！版本答案！最详细新版超模灵迅炎维攻略！', url: 'https://www.bilibili.com/video/BV1cXkszAEdT/', date: '2026-12-04' },
    carry: '仇白',
    team: ['拜松', '风絮', '余', '华法琳', '仇白', '老鲤', '黍', '烛煌'],
    bench: ['锡人', '山'],
    focus: ['炎', '灵巧'],
    policy: { minUp: up(3, 4, 5, 10, 99), eager: false, order: 'spread' },
    rhythm: '基本固定：3 回合 2 本，4 回合 3 本，5 回合 4 本；有对子就碰五，10 或 11 回合上 5 本',
    notes: [
      '作者原话：拜松和铃兰更偏向玩炎，5 回合四本找华法琳、仇白、投资人；殊途同归都是炎维烛煌和仇白 C',
      '烛煌是 Ⅵ 阶：攻略不升 6 本，按 5 本精锐晋级奖励（碰六）拿到',
      '老鲤在场 + 锡人 / 山在整备区凑 3 投资人',
    ],
  },
  {
    id: 'luoluo-wei',
    title: '洛洛维多利亚',
    band: 'band_victoria',
    strategy: 'luoluo-victoria',
    source: { author: '白樱iridescent', title: '洛洛维多利亚公式化运营一图流！莫菲丝带来的输出质变！', url: 'https://www.bilibili.com/video/BV1pFCLz6EXM/', date: '2026-12-10' },
    carry: '莫菲丝',
    team: ['哈洛德', 'Miss.Christine', '水灯心', '涤火杰西卡', '白铁', '维娜·维多利亚', '塞雷娅', '莫菲丝'],
    bench: [],
    focus: ['维多利亚', '灵巧', '坚守'],
    policy: { minUp: up(2, 7, 7, 9, 99), eager: false, order: 'spread' },
    pickTier: { 莫菲丝: 5 },
    rhythm: '1 回合买战力卡；2 回合 2 本；7/8 回合直升 4 本；四本三合一找莫菲丝 / 维娜；9/10 回合 5 本',
    notes: [
      '后期阵容按一图流：哈洛德、Miss.Christine、水灯心、涤火杰西卡、白铁、维娜·维多利亚、莫菲丝（自选，放 Ⅴ 阶栏位）、塞雷娅',
      '洛洛策略每买 3 名维多利亚送 1 件装备，计入携带装备人数',
      '前期的云迹 / 灵巧奇迹过渡卡不在最终阵容里，模拟不算',
    ],
  },
  {
    id: 'linglan-xiexu',
    title: '铃兰谢叙（谢拉格倒转）',
    band: 'band_gain',
    strategy: 'linglan-xiexu',
    source: { author: '白樱iridescent', title: '二本叙拉古运营焚决！新版本最强轮椅！常规叙拉古/铃兰倒转谢叙！', url: 'https://www.bilibili.com/video/BV1sTkmzwEgA/', date: '2026-12-03' },
    carry: '荒芜拉普兰德',
    team: ['伺夜', '忍冬', '安洁莉娜', '霍尔海雅', '贝洛内', '铃兰', '荒芜拉普兰德', '蕾缪安'],
    bench: ['锡人', '山', '可露希尔'],
    focus: ['叙拉古', '谢拉格', '迅捷'],
    policy: { minUp: up(2, 7, 8, 10, 12), eager: false, order: 'spread' },
    convert: { 荒芜拉普兰德: ['谢拉格'], 蕾缪安: ['谢拉格'], 贝洛内: ['谢拉格'] },
    rhythm: '2 回合 2 本，停到 6/7 回合；7 回合 3 本；8/9 回合 4 本；三合一出铃兰就 5 本；主力全精锐可以 6 本找高阶装备 / 转职球',
    notes: [
      '按「铃兰策略谢叙倒转款」：6 叙拉古 / 3 谢拉格 / 2 迅捷 / 2 奥术，3 投资人放整备区',
      '3 谢拉格靠转职（转职球 + 耶拉给的冰块），模拟里直接把荒芜拉普兰德、蕾缪安、贝洛内算作谢拉格',
      '没找到 12.2 之后专门讲纯谢拉格的攻略，谢拉格先用这套谢叙',
    ],
  },
];
