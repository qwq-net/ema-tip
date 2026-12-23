import { BET_TYPE_DESCRIPTIONS, BET_TYPE_LABELS, BET_TYPES, type BetType } from '../constants';

/**
 * 応援馬券。同じ馬の単勝と複勝を、同じ金額でまとめて買う買い方。
 * 券種ではないので BET_TYPES には入れない。記録・オッズ・払戻はどれも単勝と複勝として扱い、
 * 利用者が選ぶとき、購入した馬券を見るとき、管理者が販売の可否を決めるときだけ 1 つの種類として見せる。
 */
export const SUPPORT_PURCHASE = 'support';

/** 利用者が購入時に選ぶ種類。券種に応援を加えたもの。 */
export type PurchaseType = BetType | typeof SUPPORT_PURCHASE;

// 1 頭を選ぶ買い方を先頭へ集めるため、応援は複勝の次に置く
export const PURCHASE_TYPE_ORDER = [
  BET_TYPES.WIN,
  BET_TYPES.PLACE,
  SUPPORT_PURCHASE,
  BET_TYPES.BRACKET_QUINELLA,
  BET_TYPES.QUINELLA,
  BET_TYPES.WIDE,
  BET_TYPES.EXACTA,
  BET_TYPES.TRIO,
  BET_TYPES.TRIFECTA,
] as const satisfies readonly PurchaseType[];

export const PURCHASE_TYPE_LABELS = {
  ...BET_TYPE_LABELS,
  [SUPPORT_PURCHASE]: '応援',
} satisfies Record<PurchaseType, string>;

export const PURCHASE_TYPE_DESCRIPTIONS = {
  ...BET_TYPE_DESCRIPTIONS,
  [SUPPORT_PURCHASE]: '単勝と複勝を同じ金額でまとめて買います',
} satisfies Record<PurchaseType, string>;

/** 購入時に選んだ種類を、記録する券種へ展開する。応援は単勝と複勝の 2 つになり、ほかはその券種だけになる。 */
export function toBetTypes(purchaseType: PurchaseType): [BetType, ...BetType[]] {
  return purchaseType === SUPPORT_PURCHASE ? [BET_TYPES.WIN, BET_TYPES.PLACE] : [purchaseType];
}

/** 応援を販売できる状態かどうか。単勝と複勝の両方を売っているときだけ成り立つ。 */
export function canSellSupport(betTypes: ReadonlySet<BetType>): boolean {
  return toBetTypes(SUPPORT_PURCHASE).every((type) => betTypes.has(type));
}

/** 購入制限のもとで、その種類を買えるかどうか。allowedPurchaseTypes の null は制限なし。 */
export function isPurchaseTypeAllowed(
  purchaseType: PurchaseType,
  allowedPurchaseTypes: PurchaseType[] | null
): boolean {
  return allowedPurchaseTypes === null || allowedPurchaseTypes.includes(purchaseType);
}
