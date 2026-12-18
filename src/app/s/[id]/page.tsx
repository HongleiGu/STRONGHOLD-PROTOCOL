import Link from 'next/link';
import { notFound } from 'next/navigation';
import type { Metadata } from 'next';
import { loadStrategies, loadStrategy } from '@/lib/content';
import { SECTIONS, StrategyView } from '@/components/StrategyView';

export function generateStaticParams() {
  return loadStrategies({ drafts: process.env.NODE_ENV === 'development' }).map((s) => ({ id: s.id }));
}

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }): Promise<Metadata> {
  const s = loadStrategy((await params).id);
  return { title: s?.title ?? '找不到攻略' };
}

export default async function StrategyPage({ params }: { params: Promise<{ id: string }> }) {
  const s = loadStrategy((await params).id);
  if (!s) notFound();
  return (
    <main className="wrap">
      <div className="detail">
        <aside className="toc">
          <Link className="back" href="/">← 返回广场</Link>
          {SECTIONS.map(([key, title]) => <a key={key} href={`#${key}`}>{title}</a>)}
          <Link className="back" style={{ marginTop: 16 }} href={`/editor?id=${s.id}`}>✎ 编辑这篇</Link>
        </aside>
        <article><StrategyView s={s} /></article>
      </div>
    </main>
  );
}
