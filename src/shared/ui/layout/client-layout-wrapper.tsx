'use client';

import { toast } from '@/shared/lib/toast';
import { usePathname } from 'next/navigation';
import { useEffect } from 'react';

import { Footer } from './footer';
import { Header } from './header';
import { SkipLink } from './skip-link';

/**
 * 全ページ共通の外殻。利用者側は Header と Footer と main を描き、
 * 管理側は admin/layout が自前の main を持つため div だけを描いてランドマークの二重化を避ける。
 * 失敗のトーストは自動で消えないため、画面を移動したらここで消す。
 */
export function ClientLayoutWrapper({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const showLayout = !pathname.startsWith('/admin');
  const Body = showLayout ? 'main' : 'div';

  useEffect(() => {
    toast.clearError();
  }, [pathname]);

  return (
    <div className="flex min-h-screen flex-col">
      <SkipLink />
      {showLayout && <Header />}
      <Body id={showLayout ? 'main' : undefined} className="flex flex-1 flex-col">
        {children}
      </Body>
      {showLayout && <Footer />}
    </div>
  );
}
