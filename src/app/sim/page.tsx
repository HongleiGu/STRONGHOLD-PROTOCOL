import type { Metadata } from 'next';
import { Simulator } from '@/components/sim/Simulator';

export const metadata: Metadata = { title: '理想模拟' };

/* 静态页面：在浏览器里读取 /data/calc-ops.json，搜索理想阵容、站位和每回合层数 */
export default function SimPage() {
  return (
    <main className="wrap">
      <Simulator />
    </main>
  );
}
