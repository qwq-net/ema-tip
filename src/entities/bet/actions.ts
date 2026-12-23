'use server';

import { db } from '@/shared/db';
import { eventDefaultAllowedBetTypes, events, raceAllowedBetTypes, raceInstances } from '@/shared/db/schema';
import { requireUser } from '@/shared/utils/admin';
import { eq } from 'drizzle-orm';
import type { PurchaseType } from './lib/purchase-types';
import { resolveAllowedPurchaseTypes } from './lib/resolve-allowed';

/**
 * レースで利用者が選べる種類を解決して返す。応援は単勝と複勝の両方を売り、応援の設定も有効なときだけ含む。
 * レース設定 → イベントのデフォルト設定の順に採用し、どちらも未設定なら null を返す。
 * null は全種類購入可を意味する。
 */
export async function getAllowedPurchaseTypesForRace(raceId: string, eventId: string): Promise<PurchaseType[] | null> {
  await requireUser();

  const [raceRows, eventRows, [support]] = await Promise.all([
    db
      .select({ betType: raceAllowedBetTypes.betType })
      .from(raceAllowedBetTypes)
      .where(eq(raceAllowedBetTypes.raceId, raceId)),
    db
      .select({ betType: eventDefaultAllowedBetTypes.betType })
      .from(eventDefaultAllowedBetTypes)
      .where(eq(eventDefaultAllowedBetTypes.eventId, eventId)),
    db
      .select({ race: raceInstances.supportBetEnabled, event: events.supportBetEnabled })
      .from(raceInstances)
      .innerJoin(events, eq(events.id, raceInstances.eventId))
      .where(eq(raceInstances.id, raceId)),
  ]);

  return resolveAllowedPurchaseTypes(
    { betTypes: raceRows.map((r) => r.betType), supportBetEnabled: support?.race ?? true },
    { betTypes: eventRows.map((r) => r.betType), supportBetEnabled: support?.event ?? true }
  );
}
