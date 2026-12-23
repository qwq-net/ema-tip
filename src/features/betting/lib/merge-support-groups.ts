import type { BetType } from '@/entities/bet';
import { type PurchaseType, SUPPORT_PURCHASE } from '@/features/betting/model/purchase-types';

interface PurchaseGroup {
  type: BetType;
  supportId: string | null;
  totalAmount: number;
  bets: unknown[];
}

/**
 * 応援で買った単勝と複勝の 2 件を、応援 1 件へまとめる。
 * 記録は券種ごとに分かれているが、利用者には買ったときの種類のまま見せるため。
 * 金額と馬券は 2 件ぶんを合わせ、並び順と id などは先に現れた方を引き継ぐ。応援以外はそのまま返す。
 */
export function mergeSupportGroups<Group extends PurchaseGroup>(
  groups: Group[]
): (Omit<Group, 'type'> & { type: PurchaseType })[] {
  const merged: (Omit<Group, 'type'> & { type: PurchaseType })[] = [];
  const indexBySupportId = new Map<string, number>();

  for (const group of groups) {
    if (group.supportId === null) {
      merged.push(group);
      continue;
    }
    const index = indexBySupportId.get(group.supportId);
    const first = index === undefined ? undefined : merged[index];
    if (index === undefined || first === undefined) {
      indexBySupportId.set(group.supportId, merged.length);
      merged.push({ ...group, type: SUPPORT_PURCHASE });
      continue;
    }
    merged[index] = {
      ...first,
      totalAmount: first.totalAmount + group.totalAmount,
      bets: [...first.bets, ...group.bets],
    };
  }

  return merged;
}
