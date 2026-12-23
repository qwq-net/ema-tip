'use client';

import type { BetType } from '@/entities/bet';
import { BET_TYPES } from '@/entities/bet';
import { BET_TYPE_COLORS } from '@/entities/bet/ui/bet-type-badge';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/shared/ui';

interface ResultItem {
  type: BetType;
  combinations: {
    numbers: number[];
    payout: number;
    popularity?: number;
    guaranteed?: boolean;
  }[];
}

interface PayoutResultModalProps {
  raceName: string;
  raceDate: string;
  results: ResultItem[];
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

const TYPE_LABELS = {
  [BET_TYPES.WIN]: '単 勝',
  [BET_TYPES.PLACE]: '複 勝',
  [BET_TYPES.BRACKET_QUINELLA]: '枠 連',
  [BET_TYPES.QUINELLA]: '馬 連',
  [BET_TYPES.WIDE]: 'ワイド',
  [BET_TYPES.EXACTA]: '馬 単',
  [BET_TYPES.TRIO]: '3連複',
  [BET_TYPES.TRIFECTA]: '3連単',
} satisfies Record<BetType, string>;

/**
 * 払戻金の一覧モーダル。結果発表の直後に自動で開く。
 * 券種が縦に並ぶ狭い画面でも閉じられるように、見出しと閉じるボタンは留めて盤面だけをスクロールする。
 */
export function PayoutResultModal({ raceName, raceDate, results, open, onOpenChange }: PayoutResultModalProps) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        className="flex max-w-4xl flex-col gap-0 overflow-hidden border-gray-700 bg-black p-0 shadow-2xl"
        closeClassName="text-gray-300 hover:bg-white/10 hover:text-white"
      >
        <div className="flex flex-wrap items-end justify-between gap-x-4 gap-y-2 bg-linear-to-b from-blue-900 to-blue-950 py-3 pr-12 pl-4 text-white sm:pl-6">
          <div className="flex items-end gap-4">
            <DialogTitle asChild>
              <div className="flex flex-wrap items-end gap-x-4 gap-y-1">
                <span className="text-sm font-semibold tracking-widest sm:text-xl">{raceDate}</span>
                <span className="text-lg font-semibold sm:text-2xl">{raceName}</span>
              </div>
            </DialogTitle>
            <DialogDescription className="sr-only">{raceName}の払戻金結果を表示しています。</DialogDescription>
          </div>
          <div className="flex items-baseline gap-2 sm:flex-col sm:items-end sm:gap-0">
            <span className="font-semibold tracking-widest sm:text-xl">払戻金</span>
            <span className="text-sm text-gray-300">100円につき</span>
          </div>
        </div>

        <div className="flex min-h-0 flex-col gap-px overflow-y-auto bg-gray-700 p-px">
          <div className="grid grid-cols-1 gap-px md:grid-cols-2">
            {renderResultBlock(results, BET_TYPES.WIN)}
            {renderResultBlock(results, BET_TYPES.BRACKET_QUINELLA)}
          </div>

          <div className="grid grid-cols-1 gap-px md:grid-cols-2">
            {renderResultBlock(results, BET_TYPES.PLACE, 3)}
            {renderResultBlock(results, BET_TYPES.WIDE, 3)}
          </div>

          <div className="flex flex-col gap-px">
            {renderResultBlock(results, BET_TYPES.QUINELLA, 1, true)}
            {renderResultBlock(results, BET_TYPES.EXACTA, 1, true)}
            {renderResultBlock(results, BET_TYPES.TRIO, 1, true)}
            {renderResultBlock(results, BET_TYPES.TRIFECTA, 1, true)}
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}

function renderResultBlock(results: ResultItem[], type: BetType, minRows = 1, fullWidth = false) {
  const item = results.find((r) => r.type === type);
  const data = item?.combinations ?? [];

  const rows: ResultItem['combinations'] = [...data];
  while (rows.length < minRows) {
    rows.push({ numbers: [], payout: 0 });
  }

  return (
    <div className={`flex min-h-10 bg-black text-white sm:min-h-12 ${fullWidth ? 'w-full' : ''}`}>
      {}
      <div
        className={`flex w-18 shrink-0 items-center justify-center font-semibold tracking-widest sm:w-24 sm:text-lg ${BET_TYPE_COLORS[type]} border-r border-gray-700`}
      >
        <span className="text-center leading-tight whitespace-pre-line">{TYPE_LABELS[type]}</span>
      </div>

      {}
      <div className="flex flex-1 flex-col">
        {rows.map((row, idx) => {
          const isPlaceholder = row.numbers.length === 0;
          return (
            <div
              key={idx}
              className="flex min-h-10 flex-1 flex-wrap items-center justify-between gap-x-2 border-b border-gray-800 px-3 py-1 last:border-0 sm:min-h-12 sm:px-4 sm:py-2"
            >
              <div className="font-mono text-lg font-semibold whitespace-nowrap sm:text-2xl sm:tracking-wider">
                {isPlaceholder ? '-' : row.numbers.join(' - ')}
              </div>
              <div className="ml-auto flex items-center justify-end gap-2 whitespace-nowrap sm:min-w-32">
                {row.guaranteed && (
                  <span className="bg-turf-900 text-turf-200 rounded-chip px-1.5 py-0.5 text-sm font-semibold">
                    保証
                  </span>
                )}
                <span className="text-right font-mono text-lg font-semibold sm:text-xl">
                  {row.payout.toLocaleString('ja-JP')}円
                </span>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
