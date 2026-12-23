import { StandbyLinkButton } from '@/features/betting/ui/standby-link-button';
import { RankingButton } from '@/features/ranking/components/ranking-button';
import type { ComponentProps } from 'react';

/** 投票画面の見出しに並べる操作。狭い画面では 2 つを同じ幅にし、広い画面では文字に合わせた幅で右へ寄せる。 */
export function RaceDetailActions({
  eventId,
  ...standby
}: { eventId: string } & ComponentProps<typeof StandbyLinkButton>) {
  return (
    <div className="grid w-full grid-cols-2 gap-2 sm:flex sm:w-auto">
      <RankingButton eventId={eventId} size="md" />
      <StandbyLinkButton {...standby} />
    </div>
  );
}
