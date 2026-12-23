import { LogoutButton, ROLES } from '@/entities/user';
import { EditableUserProfile } from '@/features/user/ui/editable-user-profile';
import { TIPSTER_DEFAULT_ROUTE } from '@/shared/config/admin-permissions';
import { Button, Card, CardContent, CardTitle } from '@/shared/ui';
import { PageHeader } from '@/shared/ui/layout/page-header';
import type { AuthedSession } from '@/shared/utils/admin';
import { lookup } from '@/shared/utils/lookup';
import type { LucideIcon } from 'lucide-react';
import { Coins, History, Wallet, Zap } from 'lucide-react';
import Link from 'next/link';

// 管理画面の入口。役割ごとに入れる範囲が違うため、遷移先と文言をここで分ける。
// ここに載らない役割は管理画面へ入れないのでボタンも出さない
const ADMIN_ENTRIES = {
  [ROLES.ADMIN]: { href: '/admin', label: '管理者パネル' },
  [ROLES.TIPSTER]: { href: TIPSTER_DEFAULT_ROUTE, label: '予想入力パネル' },
} satisfies Record<string, { href: string; label: string }>;

/** マイページの入口タイル。href ごとに 1 枚のカードを描き、並び順はこの配列が持つ。 */
const NAV_ITEMS: { href: string; title: string; description: string; icon: LucideIcon }[] = [
  {
    href: '/mypage/sokubet',
    title: '即BET',
    description: '開催中のレースへ投票して馬券を購入',
    icon: Zap,
  },
  {
    href: '/mypage/stats',
    title: '過去の戦績確認',
    description: 'これまでの的中実績や回収率',
    icon: History,
  },
  {
    href: '/mypage/wallet',
    title: 'ウォレット確認',
    description: '所持金と取引履歴の確認',
    icon: Wallet,
  },
  {
    href: '/mypage/claim',
    title: 'お小遣いを貰う',
    description: 'イベントに参加して資金をチャージ',
    icon: Coins,
  },
];

/**
 * マイページの本体。プロフィールの編集とログアウト、各機能への入口タイルを並べる。
 * 管理者と予想屋にだけ管理画面へのリンクを足す。オンボーディング未完了の振り分けはページ側が済ませている前提。
 */
export function MypageHome({ user }: { user: AuthedSession['user'] }) {
  const adminEntry = lookup(ADMIN_ENTRIES, user.role);

  return (
    <>
      <PageHeader title="マイページ" />

      <Card>
        <CardContent className="flex flex-col items-center justify-between gap-4 p-6 md:flex-row">
          <EditableUserProfile user={user} />
          <div className="flex shrink-0 items-center gap-4">
            {adminEntry && (
              <Button asChild variant="outline" className="border-primary text-primary hover:bg-primary/5">
                <Link href={adminEntry.href}>{adminEntry.label}</Link>
              </Button>
            )}
            <LogoutButton />
          </div>
        </CardContent>
      </Card>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 sm:gap-6">
        {NAV_ITEMS.map(({ href, title, description, icon: Icon }) => (
          <Link key={href} href={href} className="group h-full">
            <Card className="hover:border-turf-400 h-full transition active:scale-[0.98]">
              <CardContent className="flex items-center gap-4 p-4 sm:flex-col sm:justify-center sm:gap-0 sm:p-10 sm:text-center">
                <div className="bg-turf-100 text-turf-800 rounded-surface flex h-14 w-14 shrink-0 items-center justify-center sm:mb-6 sm:h-20 sm:w-20">
                  <Icon size={32} />
                </div>
                <div>
                  <CardTitle as="h2" className="leading-tight sm:text-2xl">
                    {title}
                  </CardTitle>
                  <p className="text-text-sub mt-1 text-sm sm:mt-3">{description}</p>
                </div>
              </CardContent>
            </Card>
          </Link>
        ))}
      </div>
    </>
  );
}
