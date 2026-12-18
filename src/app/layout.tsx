import type { Metadata } from 'next';
import Link from 'next/link';
import './globals.css';

export const metadata: Metadata = {
  title: { default: '卫戍协议·攻略广场', template: '%s · 卫戍协议攻略广场' },
  description: '明日方舟「卫戍协议·规程」玩法与攻略合集',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="zh-CN">
      <body>
        <header className="topbar">
          <div className="topbar-inner">
            <Link className="brand" href="/">卫戍协议<span>·</span>攻略广场</Link>
            <nav className="nav">
              <Link href="/">攻略广场</Link>
              <Link href="/covenants">盟约速查</Link>
              <Link href="/items">装备速查</Link>
              <Link href="/calc">伤害计算</Link>
              <Link href="/sim">理想模拟</Link>
              <Link href="/editor">写攻略</Link>
              <span className="version">规程版本</span>
            </nav>
          </div>
        </header>
        {children}
        <footer className="site-footer">
          游戏数据与图片素材整理自 <a href="https://prts.wiki/" target="_blank" rel="noopener noreferrer">PRTS</a>，版权归上海鹰角网络所有。本站为玩家自制攻略站。
        </footer>
      </body>
    </html>
  );
}
