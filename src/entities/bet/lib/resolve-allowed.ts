import { BET_TYPE_ORDER, type BetType } from '../constants';
import { canSellSupport, PURCHASE_TYPE_ORDER, type PurchaseType, SUPPORT_PURCHASE } from './purchase-types';

/**
 * 種別配列を購入可能リストへ正規化する。
 * BET_TYPE_ORDER の表示順に整列し、重複を除去する。空配列は未設定とみなし null を返す。
 */
export function toAllowedBetTypes(types: BetType[]): BetType[] | null {
  if (types.length === 0) return null;
  const set = new Set(types);
  return BET_TYPE_ORDER.filter((type) => set.has(type));
}

/** レースまたはイベントに保存した購入制限。betTypes が空なら未設定で、そのとき supportBetEnabled は使わない。 */
export interface BetRestriction {
  betTypes: BetType[];
  /** 応援を売るかどうか。単勝と複勝のどちらかを売らない間は、true でも応援は買えない。 */
  supportBetEnabled: boolean;
}

/**
 * 保存した購入制限を、利用者が選べる種類の一覧へ変換する。
 * PURCHASE_TYPE_ORDER の表示順に整列する。未設定なら null を返す。
 */
export function toAllowedPurchaseTypes({ betTypes, supportBetEnabled }: BetRestriction): PurchaseType[] | null {
  if (betTypes.length === 0) return null;
  const allowedBetTypes = new Set(betTypes);
  const allowed = new Set<PurchaseType>(betTypes);
  if (supportBetEnabled && canSellSupport(allowedBetTypes)) allowed.add(SUPPORT_PURCHASE);
  return PURCHASE_TYPE_ORDER.filter((type) => allowed.has(type));
}

/**
 * 利用者が選べる種類を優先順位に従って解決する。
 * レース設定 → イベントのデフォルト設定の順に採用し、どちらも未設定なら null を返す。
 * null は全種類購入可を意味する。応援の可否も、採用した側の設定だけで決まる。
 */
export function resolveAllowedPurchaseTypes(race: BetRestriction, event: BetRestriction): PurchaseType[] | null {
  return toAllowedPurchaseTypes(race) ?? toAllowedPurchaseTypes(event);
}
