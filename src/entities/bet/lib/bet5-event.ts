import { db } from '@/shared/db';
import { bet5Events, bet5Tickets, events, raceInstances, transactions, wallets } from '@/shared/db/schema';
import { ActionError } from '@/shared/utils/action-result';
import { firstRow } from '@/shared/utils/first-row';
import { and, asc, eq, inArray, sql } from 'drizzle-orm';
import { z } from 'zod';
import { calculateBet5Count, calculateBet5Dividend, isBet5Winner } from './bet5';

// 1 レース分の選択。同じ馬の重複は点数と支払いだけを増やして的中単位を増やさないため拒否する
const horseIdListSchema = z
  .array(z.uuid())
  .refine((ids) => new Set(ids).size === ids.length, { message: '同じ馬を重複して選択できません' });

export const Bet5SelectionSchema = z.object({
  race1: horseIdListSchema,
  race2: horseIdListSchema,
  race3: horseIdListSchema,
  race4: horseIdListSchema,
  race5: horseIdListSchema,
});

export type Bet5Selection = z.infer<typeof Bet5SelectionSchema>;

interface Bet5WinnerRow {
  raceId: string;
  horseId: string;
}

export function resolveBet5Winners(races: string[], winnerRows: Bet5WinnerRow[]): string[] | null {
  const winnerSetByRace = new Map<string, Set<string>>();

  for (const row of winnerRows) {
    let winners = winnerSetByRace.get(row.raceId);
    if (!winners) {
      winners = new Set<string>();
      winnerSetByRace.set(row.raceId, winners);
    }
    winners.add(row.horseId);
  }

  const winners: string[] = [];
  for (const raceId of races) {
    const [winner, ...rest] = winnerSetByRace.get(raceId) ?? [];
    if (winner === undefined || rest.length > 0) {
      return null;
    }
    winners.push(winner);
  }

  return winners;
}

/**
 * BET5イベントを作成する。対象は同一イベント内の締め切られていないレース5件に限る。
 * 重複レース選択・イベント跨ぎ・締切済みレース・既存BET5がある場合は ActionError を投げる。
 */
export async function createBet5Event({
  eventId,
  raceIds,
  initialPot,
}: {
  eventId: string;
  raceIds: [string, string, string, string, string];
  initialPot: number;
}) {
  if (new Set(raceIds).size !== 5) {
    throw new ActionError('同じレースを複数回選択することはできません');
  }

  const existing = await db.query.bet5Events.findFirst({
    where: eq(bet5Events.eventId, eventId),
    columns: { id: true },
  });
  if (existing) {
    throw new ActionError('このイベントには既にBET5が設定されています');
  }

  const targetRaces = await db.query.raceInstances.findMany({
    where: inArray(raceInstances.id, [...raceIds]),
    columns: { id: true, eventId: true, status: true },
  });
  if (targetRaces.length !== 5 || targetRaces.some((race) => race.eventId !== eventId)) {
    throw new ActionError('対象レースが不正です');
  }
  if (targetRaces.some((race) => race.status !== 'SCHEDULED')) {
    throw new ActionError('締め切られていないレースのみBET5に設定できます');
  }

  const [bet5Event] = await db
    .insert(bet5Events)
    .values({
      eventId,
      race1Id: raceIds[0],
      race2Id: raceIds[1],
      race3Id: raceIds[2],
      race4Id: raceIds[3],
      race5Id: raceIds[4],
      initialPot,
      status: 'SCHEDULED',
    })
    .returning();
  return bet5Event;
}

export async function closeBet5Event(bet5EventId: string) {
  const current = await db.query.bet5Events.findFirst({
    where: eq(bet5Events.id, bet5EventId),
    columns: { id: true, status: true },
  });

  if (!current) {
    throw new ActionError('BET5 event not found');
  }

  if (current.status !== 'SCHEDULED') {
    throw new ActionError('SCHEDULED 状態の BET5 イベントのみ締切できます');
  }

  const [updated] = await db
    .update(bet5Events)
    .set({ status: 'CLOSED' })
    .where(eq(bet5Events.id, bet5EventId))
    .returning();
  return updated;
}

export async function updateBet5InitialPot(bet5EventId: string, initialPot: number) {
  const normalizedPot = Math.max(0, Math.floor(initialPot));

  const current = await db.query.bet5Events.findFirst({
    where: eq(bet5Events.id, bet5EventId),
    columns: {
      id: true,
      status: true,
    },
  });

  if (!current) {
    throw new ActionError('BET5 event not found');
  }

  if (current.status === 'FINALIZED') {
    throw new ActionError('BET5 event already finalized');
  }

  const [updated] = await db
    .update(bet5Events)
    .set({ initialPot: normalizedPot })
    .where(eq(bet5Events.id, bet5EventId))
    .returning();

  return updated;
}

/**
 * 選択された馬 ID が全て対象レースの出走中の馬かを確かめる。
 * 取消馬や別レースの馬 ID が混ざった選択は絶対に的中しないため、ActionError で購入を止める。
 */
async function assertSelectionsAreEntrants(
  tx: Pick<typeof db, 'query'>,
  selectionsByRace: [string, string[]][],
  targetRaceIds: string[]
) {
  const allEntries = await tx.query.raceEntries.findMany({
    where: (raceEntries, { and, inArray, eq }) =>
      and(inArray(raceEntries.raceId, targetRaceIds), eq(raceEntries.status, 'ENTRANT')),
    columns: { raceId: true, horseId: true },
  });
  const entrantsByRace = new Map<string, Set<string>>();
  for (const entry of allEntries) {
    let raceEntrants = entrantsByRace.get(entry.raceId);
    if (!raceEntrants) {
      raceEntrants = new Set<string>();
      entrantsByRace.set(entry.raceId, raceEntrants);
    }
    raceEntrants.add(entry.horseId);
  }
  for (const [raceId, horseIds] of selectionsByRace) {
    const entrants = entrantsByRace.get(raceId);
    if (!entrants || !horseIds.every((horseId) => entrants.has(horseId))) {
      throw new ActionError('出走取消となった馬が含まれています。選択し直してください');
    }
  }
}

/** 本人の投票のうち、この番号で記録済みのものを返す。 */
async function findTicketByRequest(tx: Pick<typeof db, 'query'>, userId: string, requestId: string) {
  return tx.query.bet5Tickets.findFirst({
    where: and(eq(bet5Tickets.userId, userId), eq(bet5Tickets.requestId, requestId)),
  });
}

/**
 * BET5 の投票を記録し、残高から支払う。受付終了・残高不足などは ActionError を投げる。
 * 同じ requestId の投票が記録済みなら何も書き込まず、その投票を isDuplicate を付けて返す。
 */
export async function placeBet5Bet({
  requestId,
  userId,
  bet5EventId,
  unitAmount,
  selections,
}: {
  /** 投票 1 回ごとの番号。応答が届かず同じ投票を送り直すときは、前回と同じ番号を渡す。 */
  requestId: string;
  userId: string;
  bet5EventId: string;
  unitAmount: number;
  selections: Bet5Selection;
}) {
  return db.transaction(async (tx) => {
    // 締切の判定より先に見る。投票が済んだ後に締め切られた BET5 への再送を、締切のエラーにしない
    const placedTicket = await findTicketByRequest(tx, userId, requestId);
    if (placedTicket) return { ticket: placedTicket, isDuplicate: true };

    const event = await tx.query.bet5Events.findFirst({
      where: eq(bet5Events.id, bet5EventId),
    });

    if (!event) throw new ActionError('BET5が見つかりません');

    if (event.status !== 'SCHEDULED') {
      throw new ActionError('BET5の投票受付は終了しています');
    }

    // イベント終了後に bet5Event が SCHEDULED のまま残っていても、順位確定後に残高が動かないよう通常馬券と同じ条件で止める
    const parentEvent = await tx.query.events.findFirst({
      where: eq(events.id, event.eventId),
      columns: { status: true },
    });
    if (parentEvent?.status !== 'ACTIVE') {
      throw new ActionError('イベントが開催中ではないため購入できません');
    }

    // 後出し購入防止: 対象レースのいずれかが締切・確定済みなら、BET5イベントの締切忘れがあっても購入不可
    const selectionsByRace: [string, string[]][] = [
      [event.race1Id, selections.race1],
      [event.race2Id, selections.race2],
      [event.race3Id, selections.race3],
      [event.race4Id, selections.race4],
      [event.race5Id, selections.race5],
    ];
    const targetRaceIds = selectionsByRace.map(([raceId]) => raceId);
    const closedRaces = await tx.query.raceInstances.findMany({
      where: (raceInstances, { and, inArray, ne }) =>
        and(inArray(raceInstances.id, targetRaceIds), ne(raceInstances.status, 'SCHEDULED')),
      columns: { id: true },
    });
    if (closedRaces.length > 0) {
      throw new ActionError('対象レースが既に締め切られているため購入できません');
    }

    await assertSelectionsAreEntrants(tx, selectionsByRace, targetRaceIds);

    const count = calculateBet5Count(selections);

    if (count === 0) throw new ActionError('選択内容が正しくありません');
    const normalizedUnitAmount = Math.max(100, Math.floor(unitAmount / 100) * 100);
    const cost = count * normalizedUnitAmount;

    const wallet = await tx.query.wallets.findFirst({
      where: and(eq(wallets.userId, userId), eq(wallets.eventId, event.eventId)),
    });

    if (!wallet) throw new ActionError('ウォレットが見つかりません');

    const walletLockKey = `bet:${wallet.id}`;
    await tx.execute(sql`SELECT pg_advisory_xact_lock(hashtext(${walletLockKey}))`);

    // 前回の送信がまだ処理中のうちに再送が届くと、上の確認では見つからない。ロックで前回の完了を待ってから見直す
    const concurrentTicket = await findTicketByRequest(tx, userId, requestId);
    if (concurrentTicket) return { ticket: concurrentTicket, isDuplicate: true };

    // 締切の UPDATE と直列化する共有ロック。状態チェック通過後の締切コミットによる購入混入を防ぐ
    await tx.execute(sql`SELECT 1 FROM bet5_event WHERE id = ${bet5EventId} FOR SHARE`);

    const lockedEvent = await tx.query.bet5Events.findFirst({
      where: eq(bet5Events.id, bet5EventId),
    });

    if (lockedEvent?.status !== 'SCHEDULED') {
      throw new ActionError('BET5の投票受付は終了しています');
    }

    const lockedWallet = await tx.query.wallets.findFirst({
      where: eq(wallets.id, wallet.id),
    });

    if (!lockedWallet || lockedWallet.balance < cost) throw new ActionError('残高が不足しています');

    const insertedTickets = await tx
      .insert(bet5Tickets)
      .values({
        bet5EventId,
        userId,
        walletId: wallet.id,
        race1HorseIds: selections.race1,
        race2HorseIds: selections.race2,
        race3HorseIds: selections.race3,
        race4HorseIds: selections.race4,
        race5HorseIds: selections.race5,
        amount: cost,
        requestId,
      })
      .returning();
    const ticket = firstRow(insertedTickets, 'BET5の投票');

    await tx
      .update(wallets)
      .set({ balance: sql`${wallets.balance} - ${cost}` })
      .where(eq(wallets.id, wallet.id));

    await tx.insert(transactions).values({
      walletId: wallet.id,
      type: 'BET',
      amount: -cost,
      referenceId: ticket.id,
    });

    return { ticket, isDuplicate: false };
  });
}

export async function calculateBet5Payout(bet5EventId: string) {
  return db.transaction(async (tx) => {
    const payoutLockKey = `bet5payout:${bet5EventId}`;
    await tx.execute(sql`SELECT pg_advisory_xact_lock(hashtext(${payoutLockKey}))`);

    const bet5Event = await tx.query.bet5Events.findFirst({
      where: eq(bet5Events.id, bet5EventId),
      with: {
        event: true,
      },
    });

    if (!bet5Event) throw new ActionError('Event not found');
    if (bet5Event.status === 'FINALIZED') return { success: false, message: '既に払戻確定済みです' };
    // 精算中の購入混入を防ぐため、締切済みのイベントのみ精算できる
    if (bet5Event.status !== 'CLOSED') {
      return { success: false, message: 'BET5イベントが締切状態ではありません' };
    }

    const event = bet5Event.event;
    const races = [bet5Event.race1Id, bet5Event.race2Id, bet5Event.race3Id, bet5Event.race4Id, bet5Event.race5Id];
    const allWinners = await tx.query.raceEntries.findMany({
      where: (raceEntries, { and, inArray, eq }) =>
        and(inArray(raceEntries.raceId, races), eq(raceEntries.finishPosition, 1)),
    });

    const sortedWinners = resolveBet5Winners(races, allWinners);
    if (!sortedWinners) {
      return {
        success: false,
        winCount: 0,
        dividend: 0,
        totalPot: 0,
        message: 'Not all races have exactly one winner',
      };
    }

    const tickets = await tx.query.bet5Tickets.findMany({
      where: eq(bet5Tickets.bet5EventId, bet5EventId),
    });

    const totalSales = tickets.reduce((sum, t) => sum + t.amount, 0);
    const totalPot = bet5Event.initialPot + totalSales + (event.carryoverAmount || 0);

    const winningTickets = tickets.filter((t) => {
      const ticketSelections = {
        race1: t.race1HorseIds,
        race2: t.race2HorseIds,
        race3: t.race3HorseIds,
        race4: t.race4HorseIds,
        race5: t.race5HorseIds,
      };
      return isBet5Winner(ticketSelections, sortedWinners);
    });

    const winCount = winningTickets.length;
    const winningTicketUnits = winningTickets.map((ticket) => {
      const ticketSelections = {
        race1: ticket.race1HorseIds,
        race2: ticket.race2HorseIds,
        race3: ticket.race3HorseIds,
        race4: ticket.race4HorseIds,
        race5: ticket.race5HorseIds,
      };
      const combinationCount = calculateBet5Count(ticketSelections);
      if (combinationCount <= 0) {
        return {
          ticket,
          winningUnits: 0,
        };
      }

      const unitAmountPerCombination = Math.floor(ticket.amount / combinationCount);
      const winningUnits = Math.floor(unitAmountPerCombination / 100);

      return {
        ticket,
        winningUnits,
      };
    });

    const totalWinningUnits = winningTicketUnits.reduce((sum, row) => sum + row.winningUnits, 0);
    const dividend = calculateBet5Dividend(totalPot, totalWinningUnits);

    if (winCount > 0) {
      const ticketUpdates = winningTicketUnits.map(({ ticket, winningUnits }) => ({
        id: ticket.id,
        walletId: ticket.walletId,
        payout: dividend * winningUnits,
      }));

      const ticketIds = ticketUpdates.map((t) => t.id);
      const payoutCase = sql<number>`CASE ${sql.join(
        ticketUpdates.map((t) => sql`WHEN ${bet5Tickets.id} = ${t.id} THEN ${t.payout}`),
        sql` `
      )} ELSE ${bet5Tickets.payout} END::bigint`;

      await tx.update(bet5Tickets).set({ isWin: true, payout: payoutCase }).where(inArray(bet5Tickets.id, ticketIds));

      const walletPayouts = new Map<string, number>();
      for (const t of ticketUpdates) {
        walletPayouts.set(t.walletId, (walletPayouts.get(t.walletId) ?? 0) + t.payout);
      }

      const walletEntries = [...walletPayouts.entries()];
      const walletIds = walletEntries.map(([id]) => id);

      // 払戻確定と同時に走った場合のデッドロックを防ぐため、一括更新前に id 昇順で行ロックを取る
      await tx
        .select({ id: wallets.id })
        .from(wallets)
        .where(inArray(wallets.id, walletIds))
        .orderBy(asc(wallets.id))
        .for('update');
      const walletPayoutCase = sql<number>`CASE ${sql.join(
        walletEntries.map(([id, amount]) => sql`WHEN ${wallets.id} = ${id} THEN ${amount}`),
        sql` `
      )} ELSE 0 END::bigint`;

      await tx
        .update(wallets)
        .set({ balance: sql`${wallets.balance} + ${walletPayoutCase}` })
        .where(inArray(wallets.id, walletIds));

      const transactionValues = ticketUpdates.map((t) => ({
        walletId: t.walletId,
        type: 'PAYOUT' as const,
        amount: t.payout,
        referenceId: t.id,
      }));

      await tx.insert(transactions).values(transactionValues);

      // 並行する払戻確定の加算を消さないよう、絶対値SETではなく増減分の演算で更新する
      if (event.carryoverAmount > 0) {
        await tx
          .update(events)
          .set({ carryoverAmount: sql`${events.carryoverAmount} - ${event.carryoverAmount}` })
          .where(eq(events.id, event.id));
      }
    } else {
      await tx
        .update(events)
        .set({ carryoverAmount: sql`${events.carryoverAmount} + ${bet5Event.initialPot + totalSales}` })
        .where(eq(events.id, event.id));
    }

    await tx.update(bet5Events).set({ status: 'FINALIZED' }).where(eq(bet5Events.id, bet5EventId));

    return { success: true, winCount, dividend, totalPot };
  });
}
