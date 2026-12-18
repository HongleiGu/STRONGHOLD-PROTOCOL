import type { Metadata } from 'next';
import { Suspense } from 'react';
import { loadStrategies } from '@/lib/content';
import { Editor } from '@/components/editor/Editor';

export const metadata: Metadata = { title: '写攻略' };

/* 页面本身是静态的：攻略列表在构建时读入，?id= 在浏览器里读取 */
export default function EditorPage() {
  return (
    <main className="wrap">
      <Suspense>
        <Editor strategies={loadStrategies({ drafts: true })} canSaveToProject={process.env.NODE_ENV === 'development'} />
      </Suspense>
    </main>
  );
}
