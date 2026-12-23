'use server';

import type { BetType, PurchaseType } from '@/entities/bet';
import {
  BET_TYPES,
  BET_TYPE_SELECTION_COUNTS,
  PURCHASE_TYPE_ORDER,
  SUPPORT_PURCHASE,
  isPurchaseTypeAllowed,
  resolveAllowedPurchaseTypes,
  toBetTypes,
} from '@/entities/bet';
import { normalizeSelections } from '@/entities/bet/lib/payout';
import { db } from '@/shared/db';
import {
  betGroups,
  bets,
  eventDefaultAllowedBetTypes,
  events,
  raceAllowedBetTypes,
  raceEntries,
  raceInstances,
  transactions,
  wallets,
} from '@/shared/db/schema';
import { notifyError } from '@/shared/lib/notify';
import { ADMIN_ERRORS, ActionError, requireUser, runAction } from '@/shared/utils/admin';
import { firstRow } from '@/shared/utils/first-row';
import { and, eq, sql } from 'drizzle-orm';
import { z } from 'zod';
import { calculateOdds, getProvisionalOddsCached } from './logic/odds';

const BATCH_SIZE = 100;
// 18頭フルゲートの三連単全点 18×17×16 に相当する理論最大。
// UI のフォーメーションで組める最大点数なので、これを超えるのは不正リクエストだけ
const MAX_COMBINATIONS = 4896;

interface PlaceBetsArgs {
  /** 購入 1 回ごとの番号。応答が届かず同じ購入を送り直すときは、前回と同じ番号を渡す。 */
  requestId: string;
  raceId: string;
  walletId: string;
  /** 応援を渡すと、同じ組み合わせの単勝と複勝を amountPerBet ずつ買う。 */
  betType: PurchaseType;
  combinations: number[][];
  amountPerBet: number;
}

// 引数の形だけを先に検証する。Server Action の引数はクライアントが自由に作れるため、
// 文字列の金額が算術で数値に化けたり、UUID でない ID が DB エラーになる経路をここで閉じる。
// 点数・金額・馬番の中身は後続の個別チェックが担い、エラー文言もそちらで出し分ける
const placeBetsArgsSchema = z.object({
  requestId: z.uuid(),
  raceId: z.uuid(),
  walletId: z.uuid(),
  betType: z.enum(PURCHASE_TYPE_ORDER),
  combinations: z.array(z.array(z.number())),
  amountPerBet: z.number(),
});

// 馬券を購入する。本番では throw のメッセージがマスクされるため、
// 締切・残高不足などの想定内エラーは throw せず { success: false, error } で返す。
// 同じ requestId の購入が記録済みなら何も書き込まず、isDuplicate を true にして成功を返す。
export async function placeBets(args: PlaceBetsArgs) {
  return runAction(() => placeBetsInner(args));
}

/** 引数の形と金額・点数の範囲を検証し、通った値だけを返す。違反は ActionError を投げる。 */
function parsePlaceBetsArgs(args: PlaceBetsArgs): PlaceBetsArgs {
  // 金額は先に単独で判定し、型違いも金額エラーとして返す
  if (!Number.isInteger(args.amountPerBet) || args.amountPerBet <= 0 || args.amountPerBet % 100 !== 0) {
    throw new ActionError(ADMIN_ERRORS.INVALID_AMOUNT);
  }

  const parsed = placeBetsArgsSchema.safeParse(args);
  if (!parsed.success) {
    throw new ActionError(ADMIN_ERRORS.INVALID_INPUT);
  }

  const { combinations } = parsed.data;
  if (combinations.length === 0) {
    throw new ActionError(ADMIN_ERRORS.INVALID_INPUT);
  }

  if (combinations.length > MAX_COMBINATIONS) {
    throw new ActionError(`購入は${MAX_COMBINATIONS.toLocaleString('ja-JP')}点までです`);
  }
  return parsed.data;
}

async function placeBetsInner(args: PlaceBetsArgs): Promise<{ isDuplicate: boolean }> {
  const session = await requireUser();
  const { requestId, raceId, walletId, betType, combinations, amountPerBet } = parsePlaceBetsArgs(args);

  // 締切の判定より先に見る。購入が済んだ後に締め切られたレースへの再送を、締切のエラーにしない
  if (await isPurchaseRecorded(db, session.user.id, requestId)) {
    return { isDuplicate: true };
  }

  const recordedBetTypes = toBetTypes(betType);
  const totalAmount = amountPerBet * combinations.length * recordedBetTypes.length;

  const race = await db.query.raceInstances.findFirst({
    where: eq(raceInstances.id, raceId),
  });

  if (!race) {
    throw new ActionError(ADMIN_ERRORS.NOT_FOUND);
  }

  if (race.status !== 'SCHEDULED') {
    throw new ActionError(ADMIN_ERRORS.RACE_CLOSED);
  }

  if (race.closingAt && new Date() > new Date(race.closingAt)) {
    throw new ActionError(ADMIN_ERRORS.DEADLINE_EXCEEDED);
  }

  // 事前検証用の照会は互いに依存しないため並列で取得する。整合性はロック後の再検証で担保する
  const [event, entries, wallet, raceTypeRows, eventTypeRows] = await Promise.all([
    db.query.events.findFirst({
      where: eq(events.id, race.eventId),
      columns: { id: true, status: true, supportBetEnabled: true },
    }),
    db.query.raceEntries.findMany({
      where: eq(raceEntries.raceId, raceId),
      columns: { horseNumber: true, bracketNumber: true, status: true },
    }),
    db.query.wallets.findFirst({
      where: eq(wallets.id, walletId),
    }),
    db.query.raceAllowedBetTypes.findMany({
      where: eq(raceAllowedBetTypes.raceId, raceId),
      columns: { betType: true },
    }),
    db.query.eventDefaultAllowedBetTypes.findMany({
      where: eq(eventDefaultAllowedBetTypes.eventId, race.eventId),
      columns: { betType: true },
    }),
  ]);

  // イベント終了後に SCHEDULED のまま残ったレースへのベットで順位確定後の残高が動くのを防ぐ
  if (event?.status !== 'ACTIVE') {
    throw new ActionError(ADMIN_ERRORS.RACE_CLOSED);
  }

  // 購入可能種別の制限。レース設定 → イベント設定の順に解決し、null は制限なし
  const allowedPurchaseTypes = resolveAllowedPurchaseTypes(
    { betTypes: raceTypeRows.map((r) => r.betType), supportBetEnabled: race.supportBetEnabled },
    { betTypes: eventTypeRows.map((r) => r.betType), supportBetEnabled: event.supportBetEnabled }
  );
  if (!isPurchaseTypeAllowed(betType, allowedPurchaseTypes)) {
    throw new ActionError(ADMIN_ERRORS.BET_TYPE_NOT_ALLOWED);
  }

  for (const type of recordedBetTypes) {
    validateCombinations(combinations, type, entries);
  }
  validateWallet(wallet, session.user.id, race.eventId, totalAmount);

  const isDuplicate = await db.transaction(async (tx) => {
    const lockKey = `bet:${walletId}`;
    await tx.execute(sql`SELECT pg_advisory_xact_lock(hashtext(${lockKey}))`);

    // 前回の送信がまだ処理中のうちに再送が届くと、上の確認では見つからない。ロックで前回の完了を待ってから見直す
    if (await isPurchaseRecorded(tx, session.user.id, requestId)) return true;

    // 締切・再開の UPDATE と直列化する共有ロック。これがないと、
    // 下の状態チェック通過後に締切がコミットされ、締切済みレースへのベットが混入しうる
    await tx.execute(sql`SELECT 1 FROM race_instance WHERE id = ${raceId} FOR SHARE`);

    const lockedRace = await tx.query.raceInstances.findFirst({
      where: eq(raceInstances.id, raceId),
    });

    if (lockedRace?.status !== 'SCHEDULED') {
      throw new ActionError(ADMIN_ERRORS.RACE_CLOSED);
    }

    if (lockedRace.closingAt && new Date() > new Date(lockedRace.closingAt)) {
      throw new ActionError(ADMIN_ERRORS.DEADLINE_EXCEEDED);
    }

    const lockedWallet = await tx.query.wallets.findFirst({
      where: eq(wallets.id, walletId),
    });

    if (!lockedWallet || lockedWallet.balance < totalAmount) {
      throw new ActionError(ADMIN_ERRORS.INSUFFICIENT_BALANCE);
    }

    // 応援の単勝と複勝は同じトランザクションで記録し、片方だけが買われた状態を作らない
    const supportId = betType === SUPPORT_PURCHASE ? crypto.randomUUID() : null;
    for (const type of recordedBetTypes) {
      await insertBetGroup(tx, {
        userId: session.user.id,
        raceId,
        walletId,
        type,
        supportId,
        requestId,
        combinations,
        amountPerBet,
      });
    }

    await tx
      .update(wallets)
      .set({
        balance: sql`${wallets.balance} - ${totalAmount}`,
      })
      .where(eq(wallets.id, walletId));
    return false;
  });
  if (isDuplicate) return { isDuplicate };

  // revalidatePath は呼ばない。呼ぶとアクション応答にページの再レンダリングが同梱されて
  // 購入の待ち時間が倍近く伸びる。対象ページは全て認証付きの動的レンダリングで、
  // 購入後は呼び手が router.refresh で取り直し、オッズは SSE が配信するため鮮度は保たれる

  // オッズ再計算は応答を待たないファイア・アンド・フォーゲット
  void calculateOdds(raceId).catch((cause: unknown) => {
    console.error('Failed to calculate odds:', cause);
    // 購入は成立済みでオッズだけが古いまま残る。利用者は誤ったオッズを見て次を買うため、
    // 台帳の突合でも検出できない。運営が手で再計算を促す必要があるので通知する
    void notifyError({
      kind: 'money',
      title: '購入後のオッズ再計算に失敗しました',
      detail: cause instanceof Error ? cause.message : String(cause),
      context: { raceId },
      cause,
    });
  });
  return { isDuplicate };
}

type Transaction = Parameters<Parameters<typeof db.transaction>[0]>[0];

/** 本人の購入のうち、この番号のものが記録済みかを返す。 */
async function isPurchaseRecorded(
  executor: Pick<typeof db, 'query'>,
  userId: string,
  requestId: string
): Promise<boolean> {
  const recorded = await executor.query.betGroups.findFirst({
    where: and(eq(betGroups.userId, userId), eq(betGroups.requestId, requestId)),
    columns: { id: true },
  });
  return recorded !== undefined;
}

/**
 * 1 つの券種の購入を、購入グループ・馬券・取引台帳へ書き込む。
 * 残高の減算と購入可否の検証は呼び手が同じトランザクションの中で行う前提。
 */
async function insertBetGroup(
  tx: Transaction,
  {
    combinations,
    amountPerBet,
    ...group
  }: Pick<typeof betGroups.$inferInsert, 'userId' | 'raceId' | 'walletId' | 'type' | 'supportId' | 'requestId'> & {
    combinations: number[][];
    amountPerBet: number;
  }
): Promise<void> {
  const { userId, raceId, walletId, type } = group;
  const insertedGroups = await tx
    .insert(betGroups)
    .values({ ...group, totalAmount: amountPerBet * combinations.length })
    .returning();
  const betGroup = firstRow(insertedGroups, '購入グループ');

  for (let i = 0; i < combinations.length; i += BATCH_SIZE) {
    const batch = combinations.slice(i, i + BATCH_SIZE);

    const insertedBets = await tx
      .insert(bets)
      .values(
        batch.map((combo) => ({
          userId,
          raceId,
          walletId,
          betGroupId: betGroup.id,
          details: { type, selections: combo },
          amount: amountPerBet,
          status: 'PENDING' as const,
        }))
      )
      .returning({ id: bets.id });

    await tx.insert(transactions).values(
      insertedBets.map((bet) => ({
        walletId,
        type: 'BET' as const,
        amount: -amountPerBet,
        referenceId: bet.id,
      }))
    );
  }
}

/** 組合せ検証で参照する出走馬の最小情報 */
type EntryForValidation = Pick<typeof raceEntries.$inferSelect, 'horseNumber' | 'bracketNumber' | 'status'>;

/**
 * 組合せの中身が券種の要素数・整数性・実在番号・重複の規則を満たすかを検証する。
 * 枠連のゾロ目は同枠の出走中頭数が足りるときだけ許容し、他の券種は同一番号の重複を認めない。
 * 違反が1件でもあれば ActionError を投げ、全て満たせば何も返さない。
 * 組み合わせの中身はクライアント任せにできないため、購入前に必ず通す前提の検証。
 */
function validateCombinations(combinations: number[][], betType: BetType, entries: EntryForValidation[]): void {
  const isBracket = betType === BET_TYPES.BRACKET_QUINELLA;
  const validNumbers = new Set(
    entries
      .filter((e) => e.status === 'ENTRANT')
      .map((e) => (isBracket ? e.bracketNumber : e.horseNumber))
      .filter((n): n is number => n !== null)
  );
  const bracketEntrantCount = new Map<number, number>();
  if (isBracket) {
    for (const e of entries) {
      if (e.status === 'ENTRANT' && e.bracketNumber !== null) {
        bracketEntrantCount.set(e.bracketNumber, (bracketEntrantCount.get(e.bracketNumber) ?? 0) + 1);
      }
    }
  }
  // 枠連のゾロ目は同枠に出走中の馬が組合せ数以上いる場合のみ成立しうる
  const isZoromeFeasible = (combo: number[]) => {
    const counts = new Map<number, number>();
    for (const n of combo) counts.set(n, (counts.get(n) ?? 0) + 1);
    return [...counts].every(([bracket, needed]) => needed === 1 || (bracketEntrantCount.get(bracket) ?? 0) >= needed);
  };
  const selectionCount = BET_TYPE_SELECTION_COUNTS[betType];
  for (const combo of combinations) {
    const isValid =
      Array.isArray(combo) &&
      combo.length === selectionCount &&
      combo.every((n) => Number.isInteger(n) && validNumbers.has(n)) &&
      (isBracket ? isZoromeFeasible(combo) : new Set(combo).size === combo.length);
    if (!isValid) {
      throw new ActionError(ADMIN_ERRORS.INVALID_INPUT);
    }
  }
}

/**
 * ウォレットが存在し、購入者本人のもので、対象イベントに属し、購入総額を賄えるかを検証する。
 * いずれかを満たさなければ ActionError を投げる。
 * ここでの残高判定は締切前の早期エラー用で、確定判定はトランザクション内の再読み込みが担う前提。
 */
function validateWallet(
  wallet: typeof wallets.$inferSelect | undefined,
  userId: string,
  eventId: string,
  totalAmount: number
): void {
  if (!wallet) {
    throw new ActionError(ADMIN_ERRORS.NOT_FOUND);
  }

  if (wallet.userId !== userId) {
    throw new ActionError(ADMIN_ERRORS.INVALID_WALLET);
  }

  if (wallet.eventId !== eventId) {
    throw new ActionError(ADMIN_ERRORS.INVALID_WALLET);
  }

  if (wallet.balance < totalAmount) {
    throw new ActionError(ADMIN_ERRORS.INSUFFICIENT_BALANCE);
  }
}

export async function getUserBetGroupsForRace(raceId: string) {
  const session = await requireUser();

  const race = await db.query.raceInstances.findFirst({
    where: eq(raceInstances.id, raceId),
    columns: { status: true },
  });

  const groups = await db.query.betGroups.findMany({
    where: (bg, { and, eq }) => and(eq(bg.userId, session.user.id), eq(bg.raceId, raceId)),
    orderBy: (bg, { desc }) => [desc(bg.createdAt)],
    with: {
      bets: true,
    },
  });

  if (race?.status === 'CLOSED') {
    const provisionalOdds = await getProvisionalOddsCached(raceId);

    return groups.map((group) => ({
      ...group,
      bets: group.bets.map((bet) => {
        const details = bet.details;
        const betType = details.type;
        const selectionKey = normalizeSelections(betType, details.selections);

        const oddsValue = provisionalOdds[betType]?.[selectionKey];
        return {
          ...bet,
          odds: oddsValue ? oddsValue.toString() : bet.odds,
        };
      }),
    }));
  }

  return groups;
}
