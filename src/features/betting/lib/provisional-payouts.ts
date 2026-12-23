import type { BetType } from '@/entities/bet';
import { BET_TYPES } from '@/entities/bet';
import { type PurchaseType, SUPPORT_PURCHASE } from '@/features/betting/model/purchase-types';

interface TicketBet {
  type: BetType;
  selections: { horseNumber: number }[];
  amount: number;
  status: string;
  odds?: string | undefined;
}

/** 同じ買い目かどうかを比べるための文字列。応援の単勝と複勝は、同じ馬なら同じ値になる。 */
export function selectionKey(bet: Pick<TicketBet, 'selections'>): string {
  return bet.selections.map((selection) => selection.horseNumber).join('-');
}

/**
 * 当たったときに受け取る額の候補を返す。未確定でオッズのある馬券だけを数える。
 * 応援は 1 頭ごとに、2着か3着で複勝だけが当たる場合と、1着で単勝も当たる場合の 2 通りになる。
 */
export function listProvisionalPayouts(purchaseType: PurchaseType, bets: TicketBet[]): number[] {
  const payouts = bets.flatMap((bet) =>
    bet.status === 'PENDING' && bet.odds ? [{ bet, amount: Math.floor(bet.amount * parseFloat(bet.odds)) }] : []
  );
  if (purchaseType !== SUPPORT_PURCHASE) return payouts.map(({ amount }) => amount);

  const placeAmounts = new Map<string, number>();
  for (const { bet, amount } of payouts) {
    if (bet.type === BET_TYPES.PLACE) placeAmounts.set(selectionKey(bet), amount);
  }
  return payouts.map(({ bet, amount }) =>
    bet.type === BET_TYPES.PLACE ? amount : amount + (placeAmounts.get(selectionKey(bet)) ?? 0)
  );
}
