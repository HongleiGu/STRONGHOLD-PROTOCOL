import type { Metadata } from 'next';
import { Suspense } from 'react';
import { Calculator } from '@/components/calc/Calculator';

export const metadata: Metadata = { title: '伤害计算器' };

/* 静态页面：干员数据在浏览器里从 /data/calc-ops.json 读取，?op= 指定干员 */
export default function CalcPage() {
  return (
    <main className="wrap">
      <Suspense>
        <Calculator />
      </Suspense>
    </main>
  );
}
