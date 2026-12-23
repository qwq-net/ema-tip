'use client';

import type { BetType } from '@/entities/bet';
import type { CompressedRow } from '@/features/betting/lib/compress-selections';
import { compressBetSelections } from '@/features/betting/lib/compress-selections';
import { listProvisionalPayouts, selectionKey } from '@/features/betting/lib/provisional-payouts';
import { PURCHASE_TYPE_LABELS, type PurchaseType } from '@/features/betting/model/purchase-types';
import { Badge, EmptyState } from '@/shared/ui';
import { getBracketColor } from '@/shared/utils/bracket';
import { cn } from '@/shared/utils/cn';
import { ChevronDown, ChevronUp, Play, Ticket } from 'lucide-react';
import type { ReactNode } from 'react';
import { useState } from 'react';

interface BetTicket {
  id: string;
  type: BetType;
  selections: {
    horseNumber: number;
    bracketNumber?: number | undefined;
    horseName: string;
    horseGender: string;
    horseAge: number;
  }[];
  amount: number;
  status: 'PENDING' | 'HIT' | 'LOST' | 'REFUNDED';
  payout?: number | undefined;
  odds?: string | undefined;
  guaranteed?: boolean;
  createdAt: Date;
}

interface BetGroup {
  id: string;
  /** 応援のときは、bets に同じ馬の単勝と複勝が両方入る。 */
  type: PurchaseType;
  totalAmount: number;
  createdAt: Date;
  bets: BetTicket[];
}

interface PurchasedTicketListProps {
  ticketGroups: BetGroup[];
  fixedOddsMode?: boolean;
  /** 0 件のときに空状態へ添える補足文。空文字なら出さない。 */
  emptyDescription?: string;
  /** 0 件のときに空状態へ添える操作。馬券が 1 件でもあれば描かれない。 */
  emptyAction?: ReactNode;
}

export function PurchasedTicketList({
  ticketGroups,
  fixedOddsMode = false,
  emptyDescription = '',
  emptyAction,
}: PurchasedTicketListProps) {
  if (ticketGroups.length === 0) {
    return (
      <EmptyState
        icon={Ticket}
        title="このレースで購入した馬券はありません"
        description={emptyDescription}
        action={emptyAction}
      />
    );
  }

  const totalAmount = ticketGroups.reduce((sum, group) => sum + group.totalAmount, 0);
  const totalPayout = ticketGroups.reduce(
    (sum, group) => sum + group.bets.reduce((bSum, bet) => bSum + (bet.payout ?? 0), 0),
    0
  );

  return (
    <div className="space-y-4">
      <div className="rounded-surface flex items-center justify-between border border-gray-100 bg-white p-4">
        <div>
          <div className="text-text-sub mb-1 text-sm">購入合計</div>
          <div className="text-text-main text-xl font-semibold">{totalAmount.toLocaleString('ja-JP')}円</div>
        </div>
        {totalPayout > 0 && (
          <div className="text-right">
            <div className="text-text-sub mb-1 text-sm">払戻合計</div>
            <div className="text-xl font-semibold text-red-600">{totalPayout.toLocaleString('ja-JP')}円</div>
          </div>
        )}
      </div>

      <div className="space-y-4">
        {ticketGroups.map((group) => (
          <TicketGroupItem key={group.id} group={group} fixedOddsMode={fixedOddsMode} />
        ))}
      </div>
    </div>
  );
}

interface GroupPayoutSummaryProps {
  groupPayout: number;
  isAllRefunded: boolean;
  fixedOddsMode: boolean;
  hasProvisional: boolean;
  hasGuaranteedProvisional: boolean;
  minProvisional: number;
  maxProvisional: number;
}

/**
 * 買い目グループ 1 件の払戻表示。確定した払戻がある場合は返還か払戻額を出す。
 * 未確定なら固定オッズは確定待ちの案内、変動オッズは想定払戻の幅を出し、
 * 未確定の馬券が 1 点も無ければ何も出さない。
 */
function GroupPayoutSummary({
  groupPayout,
  isAllRefunded,
  fixedOddsMode,
  hasProvisional,
  hasGuaranteedProvisional,
  minProvisional,
  maxProvisional,
}: GroupPayoutSummaryProps) {
  if (groupPayout > 0) {
    if (isAllRefunded) {
      return (
        <span className="text-text-sub block text-sm tabular-nums">返還 {groupPayout.toLocaleString('ja-JP')}円</span>
      );
    }
    return (
      <span className="block text-sm font-semibold text-red-600 tabular-nums">
        +{groupPayout.toLocaleString('ja-JP')}円
      </span>
    );
  }

  if (fixedOddsMode) {
    return <span className="text-text-sub mt-0.5 block text-sm">Netkeibaオッズで払戻</span>;
  }

  if (!hasProvisional) return null;

  return (
    <span className="mt-0.5 flex items-center justify-end gap-1.5 text-sm font-semibold text-amber-600">
      {hasGuaranteedProvisional && (
        <span className="bg-turf-100 text-turf-800 rounded-chip px-1.5 py-0.5 text-sm font-semibold">保証</span>
      )}
      <span className="tabular-nums">
        想定払戻:{' '}
        {minProvisional === maxProvisional
          ? `${minProvisional.toLocaleString('ja-JP')}円`
          : `${minProvisional.toLocaleString('ja-JP')}〜${maxProvisional.toLocaleString('ja-JP')}円`}
      </span>
    </span>
  );
}

function TicketGroupItem({ group, fixedOddsMode }: { group: BetGroup; fixedOddsMode: boolean }) {
  const [isOpen, setIsOpen] = useState(true);

  const groupPayout = group.bets.reduce((sum, bet) => sum + (bet.payout ?? 0), 0);
  const provisionalPayouts = listProvisionalPayouts(group.type, group.bets);

  const hasProvisional = provisionalPayouts.length > 0;
  const minProvisional = Math.min(...provisionalPayouts);
  const maxProvisional = Math.max(...provisionalPayouts);

  const isHit = group.bets.some((bet) => bet.status === 'HIT');
  const hasGuaranteedHit = group.bets.some((bet) => bet.status === 'HIT' && bet.guaranteed);
  const hasGuaranteedProvisional = group.bets.some((bet) => bet.status === 'PENDING' && bet.guaranteed);
  const isAllRefunded = group.bets.every((bet) => bet.status === 'REFUNDED');
  const isSettledWithoutHit = group.bets.every((bet) => bet.status === 'LOST' || bet.status === 'REFUNDED');
  const isPending = group.bets.some((bet) => bet.status === 'PENDING');

  const getGroupStatusBadge = () => {
    if (isHit) return <Badge variant="status" label="的中" className="bg-red-100 text-red-800" />;
    if (isAllRefunded) return <Badge variant="status" label="返還" className="bg-blue-50 text-blue-700" />;
    if (isSettledWithoutHit && !isPending)
      return <Badge variant="status" label="不的中" className="text-text-sub bg-gray-100" />;
    return null;
  };

  const unitAmount = group.bets[0]?.amount ?? 0;
  const betCount = group.bets.length;

  const horseToBracket = new Map<number, number>();
  group.bets.forEach((bet) => {
    bet.selections.forEach((sel) => {
      if (sel.bracketNumber) {
        horseToBracket.set(sel.horseNumber, sel.bracketNumber);
      }
    });
  });

  // 応援では同じ馬の複勝だけが当たることがある。馬が的中と不的中の両方の行に並ばないよう、買い目の単位で分ける
  const winningSelections = new Set(group.bets.filter((bet) => bet.status === 'HIT').map(selectionKey));
  const winningBets = group.bets.filter((bet) => winningSelections.has(selectionKey(bet)));
  const otherBets = group.bets.filter((bet) => !winningSelections.has(selectionKey(bet)));

  let compressedRows: CompressedRow[];

  if (winningBets.length > 0) {
    const winningRows = compressBetSelections(
      winningBets.map((b) => ({
        selections: b.selections.map((s) => s.horseNumber || (s.bracketNumber ?? 0)),
        status: b.status,
      }))
    );

    const otherRows = compressBetSelections(
      otherBets.map((b) => ({
        selections: b.selections.map((s) => s.horseNumber || (s.bracketNumber ?? 0)),
        status: b.status,
      }))
    );

    compressedRows = [...winningRows, ...otherRows];
  } else {
    compressedRows = compressBetSelections(
      group.bets.map((b) => ({
        selections: b.selections.map((s) => s.horseNumber || (s.bracketNumber ?? 0)),
        status: b.status,
      }))
    );
  }

  return (
    <div className="rounded-surface overflow-hidden border border-gray-100 bg-white transition">
      <button
        type="button"
        aria-expanded={isOpen}
        className="flex w-full flex-wrap items-center justify-between gap-x-3 gap-y-1 bg-gray-50/50 p-4 text-left sm:flex-nowrap"
        onClick={() => setIsOpen(!isOpen)}
      >
        <span className="flex items-center gap-3">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-white ring-1 ring-gray-200">
            {isOpen ? (
              <ChevronUp size={20} className="text-text-sub" />
            ) : (
              <ChevronDown size={20} className="text-text-sub" />
            )}
          </span>
          <span className="flex items-center gap-2">
            <span className="text-text-main font-semibold whitespace-nowrap">{PURCHASE_TYPE_LABELS[group.type]}</span>
            {getGroupStatusBadge()}
            {hasGuaranteedHit && (
              <Badge variant="status" label="保証オッズ適用" className="bg-turf-100 text-turf-800" />
            )}
          </span>
        </span>
        <span className="ml-auto text-right">
          <span className="text-text-main block text-sm font-semibold tabular-nums">
            {unitAmount.toLocaleString('ja-JP')}円 × {betCount}点 = {group.totalAmount.toLocaleString('ja-JP')}円
          </span>
          <GroupPayoutSummary
            groupPayout={groupPayout}
            isAllRefunded={isAllRefunded}
            fixedOddsMode={fixedOddsMode}
            hasProvisional={hasProvisional}
            hasGuaranteedProvisional={hasGuaranteedProvisional}
            minProvisional={minProvisional}
            maxProvisional={maxProvisional}
          />
        </span>
      </button>

      {isOpen && (
        <div className="border-t border-gray-100 p-4">
          <div className="space-y-2">
            {compressedRows.map((row, idx) => (
              <CompressedRowItem key={idx} row={row} horseToBracket={horseToBracket} />
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

/**
 * 選択馬番を並べるグリッドの列数クラスを返す。1 つの着順に選んだ点数が多いほど列を増やす。
 * 着順が 3 つ並ぶ 3連系は、狭い画面で横にはみ出さないよう 2 列までに抑える。
 */
function selectionGridColsClass(count: number, positionCount: number): string {
  if (count > 6) return positionCount > 2 ? 'grid-cols-2 sm:grid-cols-4' : 'grid-cols-3 sm:grid-cols-4';
  if (count > 4) return 'grid-cols-2 sm:grid-cols-3';
  if (count > 2) return 'grid-cols-2';
  return 'grid-cols-1';
}

function CompressedRowItem({ row, horseToBracket }: { row: CompressedRow; horseToBracket: Map<number, number> }) {
  return (
    <div
      className={cn(
        'rounded-control relative flex flex-wrap items-center gap-x-3 gap-y-1 overflow-x-auto px-3 py-3 sm:flex-nowrap',
        row.hasHit ? 'bg-red-50 ring-1 ring-red-200 ring-inset' : 'bg-gray-50 ring-1 ring-gray-100 ring-inset'
      )}
    >
      <div className="flex shrink-0 items-center gap-2">
        {row.positions.map((posGroup, posIdx) => (
          <div key={posIdx} className="flex items-center gap-2">
            {posIdx > 0 && <Play size={10} className="text-text-sub" fill="currentColor" />}
            <div className={cn('grid gap-1', selectionGridColsClass(posGroup.length, row.positions.length))}>
              {posGroup.map((num) => (
                <div
                  key={num}
                  className={cn(
                    'rounded-chip flex h-7 w-8 items-center justify-center font-mono text-sm font-semibold ring-1 ring-black/5',
                    getBracketColor(horseToBracket.get(num) ?? null)
                  )}
                >
                  {num}
                </div>
              ))}
            </div>
          </div>
        ))}
      </div>

      <div className="ml-auto flex shrink-0 items-center gap-2 sm:sticky sm:right-0 sm:flex-col sm:items-end sm:gap-1 sm:pl-4">
        {row.hasHit && <Badge variant="status" label="的中" className="bg-red-100 text-red-800" />}
        <span className="text-text-sub text-sm whitespace-nowrap">{row.betCount}点</span>
      </div>
    </div>
  );
}
