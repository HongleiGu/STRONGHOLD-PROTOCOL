import { loadStrategies } from '@/lib/content';
import { Plaza } from '@/components/Plaza';

export default function Home() {
  const strategies = loadStrategies({ drafts: process.env.NODE_ENV === 'development' });
  return (
    <main className="wrap">
      <h1 className="page-title">攻略广场</h1>
      <p className="page-sub">明日方舟「卫戍协议·规程」（国服）玩法与攻略合集</p>
      <Plaza strategies={strategies} />
    </main>
  );
}
