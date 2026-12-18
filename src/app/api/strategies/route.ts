import fs from 'node:fs';
import path from 'node:path';
import { NextResponse } from 'next/server';
import { STRATEGY_DIR } from '@/lib/content';
import { isValidId, normalizeStrategy } from '@/lib/strategy';

/** 本地开发时把攻略写进 content/strategies/<id>.json；线上部署不开放 */
export async function POST(req: Request) {
  if (process.env.NODE_ENV !== 'development') {
    return NextResponse.json({ error: '线上版本不支持直接保存，请导出 JSON' }, { status: 403 });
  }
  const body = await req.json().catch(() => null);
  if (!body || typeof body !== 'object') return NextResponse.json({ error: '数据格式不对' }, { status: 400 });
  const s = normalizeStrategy(body);
  if (!isValidId(s.id)) return NextResponse.json({ error: 'ID 只能用小写字母、数字和连字符' }, { status: 400 });
  if (!s.title.trim()) return NextResponse.json({ error: '标题不能为空' }, { status: 400 });

  fs.mkdirSync(STRATEGY_DIR, { recursive: true });
  const file = path.join(STRATEGY_DIR, `${s.id}.json`);
  const existed = fs.existsSync(file);
  fs.writeFileSync(file, JSON.stringify(s, null, 2) + '\n', 'utf8');
  return NextResponse.json({ ok: true, file: `content/strategies/${s.id}.json`, created: !existed });
}
