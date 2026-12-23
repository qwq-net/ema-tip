'use client';

import { useRaceTimer } from '@/features/betting/hooks/use-race-timer';
import { Button } from '@/shared/ui';
import { cn } from '@/shared/utils/cn';
import Link from 'next/link';

/**
 * 投票画面から結果待機画面へ進むボタン。
 * 受付が終わってから払戻が確定するまでは、次に開くべき画面がここなので、塗りつぶしと周囲へ広がる輪で誘導する。
 * 締切時刻は画面側でも数えるため、開いたまま締切を迎えたときもその場で切り替わる。
 * 払戻確定後は待つものがないので、受付中と同じ控えめな見た目に戻す。
 */
export function StandbyLinkButton({
  raceId,
  status,
  closingAt,
}: {
  raceId: string;
  status: string;
  closingAt: string | null;
}) {
  const { isClosed } = useRaceTimer({ initialStatus: status, closingAt });
  const isAwaitingResult = isClosed && status !== 'FINALIZED';

  return (
    <Button
      variant={isAwaitingResult ? 'primary' : 'outline'}
      // 枠線の有無で大きさが変わると、締切の瞬間に隣のボタンが動くため、塗りつぶしのときも枠線を持たせる
      className={cn('px-2 whitespace-nowrap sm:px-4', isAwaitingResult && 'animate-heartbeat border-primary border')}
      asChild
    >
      <Link href={`/races/${raceId}/standby`} title="締切後はこのページで結果をお待ちください">
        馬券確認・結果待機
      </Link>
    </Button>
  );
}
