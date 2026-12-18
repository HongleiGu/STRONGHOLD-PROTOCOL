import 'server-only';
import fs from 'node:fs';
import path from 'node:path';
import type { Strategy } from './types';
import { normalizeStrategy } from './strategy';

export const STRATEGY_DIR = path.join(process.cwd(), 'content', 'strategies');

export function loadStrategies({ drafts = false } = {}): Strategy[] {
  if (!fs.existsSync(STRATEGY_DIR)) return [];
  return fs
    .readdirSync(STRATEGY_DIR)
    .filter((f) => f.endsWith('.json'))
    .map((f) => normalizeStrategy(JSON.parse(fs.readFileSync(path.join(STRATEGY_DIR, f), 'utf8'))))
    .filter((s) => drafts || !s.draft)
    .sort((a, b) => (b.updated ?? '').localeCompare(a.updated ?? ''));
}

export function loadStrategy(id: string): Strategy | undefined {
  return loadStrategies({ drafts: true }).find((s) => s.id === id);
}
