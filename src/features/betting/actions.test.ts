import { db } from '@/shared/db';
import { ActionError, ADMIN_ERRORS } from '@/shared/utils/admin';
import type { SQL } from 'drizzle-orm';
import { PgDialect } from 'drizzle-orm/pg-core';
import type { Mock } from 'vitest';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { getUserBetGroupsForRace, placeBets } from './actions';

vi.mock('@/shared/utils/admin', async () => {
  const actual = await vi.importActual('@/shared/utils/admin');
  return {
    ...actual,
    requireUser: vi.fn(),
  };
});

vi.mock('@/shared/db', () => ({
  db: {
    transaction: vi.fn(),
    query: {
      raceInstances: { findFirst: vi.fn() },
      events: { findFirst: vi.fn() },
      wallets: { findFirst: vi.fn() },
      betGroups: { findFirst: vi.fn(), findMany: vi.fn() },
      bets: { findMany: vi.fn() },
      raceEntries: { findMany: vi.fn() },
      raceOdds: { findFirst: vi.fn() },
      raceAllowedBetTypes: { findMany: vi.fn() },
      eventDefaultAllowedBetTypes: { findMany: vi.fn() },
      guaranteedOddsMaster: { findMany: vi.fn().mockResolvedValue([]) },
    },
    insert: vi.fn(),
  },
}));

vi.mock('@/entities/bet/lib/payout', async () => {
  const actual = await vi.importActual('@/entities/bet/lib/payout');
  return {
    ...actual,
    isRefundedBet: vi.fn().mockReturnValue(false),
  };
});

vi.mock('@/shared/lib/redis', () => ({
  redis: {
    get: vi.fn(),
    set: vi.fn(),
    del: vi.fn(),
    on: vi.fn(),
  },
}));

describe('placeBets', () => {
  const userId = 'user-123';
  const raceId = '11111111-1111-4111-8111-111111111111';
  const walletId = '22222222-2222-4222-8222-222222222222';
  const eventId = '33333333-3333-4333-8333-333333333333';

  const mockRace = {
    id: raceId,
    status: 'SCHEDULED',
    closingAt: null,
    eventId,
    supportBetEnabled: true,
  };

  const mockWallet = {
    id: walletId,
    userId,
    eventId,
    balance: 10000,
  };

  const defaultArgs = {
    requestId: '44444444-4444-4444-8444-444444444444',
    raceId,
    walletId,
    betType: 'win' as const,
    combinations: [[1], [2]],
    amountPerBet: 100,
  };

  const createMockTx = () => {
    const insertReturning = vi.fn().mockResolvedValue([{ id: 'bet-1' }]);
    const insertValues = vi.fn().mockReturnValue({ returning: insertReturning });
    const insertChain = { values: insertValues, returning: insertReturning };

    const updateWhere = vi.fn().mockResolvedValue(undefined);
    const updateSet = vi.fn().mockReturnValue({ where: updateWhere });
    const updateChain = { set: updateSet, where: updateWhere };

    return {
      execute: vi.fn().mockResolvedValue(undefined),
      query: {
        raceInstances: { findFirst: vi.fn().mockResolvedValue(mockRace) },
        wallets: { findFirst: vi.fn().mockResolvedValue(mockWallet) },
        betGroups: { findFirst: vi.fn().mockResolvedValue(undefined) },
      },
      insert: vi.fn().mockReturnValue(insertChain),
      update: vi.fn().mockReturnValue(updateChain),
      _insertChain: insertChain,
      _updateChain: updateChain,
    };
  };
  let mockTx: ReturnType<typeof createMockTx>;

  beforeEach(() => {
    vi.clearAllMocks();

    mockTx = createMockTx();

    (db.transaction as unknown as Mock).mockImplementation(async (cb: (tx: typeof mockTx) => Promise<void>) =>
      cb(mockTx)
    );
    (db.query.raceInstances.findFirst as unknown as Mock).mockResolvedValue(mockRace);
    (db.query.events.findFirst as unknown as Mock).mockResolvedValue({
      id: eventId,
      status: 'ACTIVE',
      supportBetEnabled: true,
    });
    (db.query.wallets.findFirst as unknown as Mock).mockResolvedValue(mockWallet);
    (db.query.raceEntries.findMany as unknown as Mock).mockResolvedValue(
      Array.from({ length: 8 }, (_, i) => ({
        horseNumber: i + 1,
        bracketNumber: i + 1,
        status: 'ENTRANT',
      }))
    );
    (db.query.raceAllowedBetTypes.findMany as unknown as Mock).mockResolvedValue([]);
    (db.query.eventDefaultAllowedBetTypes.findMany as unknown as Mock).mockResolvedValue([]);
  });

  it('ユーザー認証がない場合はエラーをスローする', async () => {
    const { requireUser } = await import('@/shared/utils/admin');
    (requireUser as unknown as Mock).mockRejectedValue(new ActionError(ADMIN_ERRORS.UNAUTHORIZED));

    await expect(placeBets(defaultArgs)).resolves.toEqual({ success: false, error: ADMIN_ERRORS.UNAUTHORIZED });
  });

  it('レース設定で許可されていない馬券種別は BET_TYPE_NOT_ALLOWED エラーを返す', async () => {
    const { requireUser } = await import('@/shared/utils/admin');
    (requireUser as unknown as Mock).mockResolvedValue({ user: { id: userId } });
    (db.query.raceAllowedBetTypes.findMany as unknown as Mock).mockResolvedValue([{ betType: 'trifecta' }]);

    await expect(placeBets(defaultArgs)).resolves.toEqual({
      success: false,
      error: ADMIN_ERRORS.BET_TYPE_NOT_ALLOWED,
    });
  });

  it('レース設定が無い場合はイベントのデフォルト設定で検証する', async () => {
    const { requireUser } = await import('@/shared/utils/admin');
    (requireUser as unknown as Mock).mockResolvedValue({ user: { id: userId } });
    (db.query.eventDefaultAllowedBetTypes.findMany as unknown as Mock).mockResolvedValue([{ betType: 'trifecta' }]);

    await expect(placeBets(defaultArgs)).resolves.toEqual({
      success: false,
      error: ADMIN_ERRORS.BET_TYPE_NOT_ALLOWED,
    });
  });

  it('レース設定がイベント設定より優先される', async () => {
    const { requireUser } = await import('@/shared/utils/admin');
    (requireUser as unknown as Mock).mockResolvedValue({ user: { id: userId } });
    (db.query.raceAllowedBetTypes.findMany as unknown as Mock).mockResolvedValue([{ betType: 'win' }]);
    (db.query.eventDefaultAllowedBetTypes.findMany as unknown as Mock).mockResolvedValue([{ betType: 'trifecta' }]);

    const result = await placeBets(defaultArgs);
    expect(result.success).toBe(true);
  });

  it('単勝と複勝を売っていても、応援を無効にしたレースでは応援だけを拒否する', async () => {
    const { requireUser } = await import('@/shared/utils/admin');
    (requireUser as unknown as Mock).mockResolvedValue({ user: { id: userId } });
    (db.query.raceInstances.findFirst as unknown as Mock).mockResolvedValue({ ...mockRace, supportBetEnabled: false });
    (db.query.raceAllowedBetTypes.findMany as unknown as Mock).mockResolvedValue([
      { betType: 'win' },
      { betType: 'place' },
    ]);

    await expect(placeBets({ ...defaultArgs, betType: 'support' })).resolves.toEqual({
      success: false,
      error: ADMIN_ERRORS.BET_TYPE_NOT_ALLOWED,
    });
    await expect(placeBets(defaultArgs)).resolves.toMatchObject({ success: true });
  });

  it('組み合わせが空の場合は INVALID_INPUT エラーをスローする', async () => {
    const { requireUser } = await import('@/shared/utils/admin');
    (requireUser as unknown as Mock).mockResolvedValue({ user: { id: userId } });

    await expect(placeBets({ ...defaultArgs, combinations: [] })).resolves.toEqual({
      success: false,
      error: ADMIN_ERRORS.INVALID_INPUT,
    });
  });

  it('賭け金額が 0 以下の場合は INVALID_AMOUNT エラーをスローする', async () => {
    const { requireUser } = await import('@/shared/utils/admin');
    (requireUser as unknown as Mock).mockResolvedValue({ user: { id: userId } });

    await expect(placeBets({ ...defaultArgs, amountPerBet: 0 })).resolves.toEqual({
      success: false,
      error: ADMIN_ERRORS.INVALID_AMOUNT,
    });
  });

  it('賭け金額が 100 の倍数でない場合は INVALID_AMOUNT エラーをスローする', async () => {
    const { requireUser } = await import('@/shared/utils/admin');
    (requireUser as unknown as Mock).mockResolvedValue({ user: { id: userId } });

    await expect(placeBets({ ...defaultArgs, amountPerBet: 150 })).resolves.toEqual({
      success: false,
      error: ADMIN_ERRORS.INVALID_AMOUNT,
    });
  });

  it('組み合わせ数が理論最大の4896を超える場合は点数上限エラーを返す', async () => {
    const { requireUser } = await import('@/shared/utils/admin');
    (requireUser as unknown as Mock).mockResolvedValue({ user: { id: userId } });

    const tooManyCombinations = Array.from({ length: 4897 }, (_, i) => [i + 1]);
    await expect(placeBets({ ...defaultArgs, combinations: tooManyCombinations })).resolves.toEqual({
      success: false,
      error: '購入は4,896点までです',
    });
  });

  it('券種と要素数が一致しない組み合わせは INVALID_INPUT エラーをスローする', async () => {
    const { requireUser } = await import('@/shared/utils/admin');
    (requireUser as unknown as Mock).mockResolvedValue({ user: { id: userId } });

    await expect(placeBets({ ...defaultArgs, betType: 'win', combinations: [[1, 2]] })).resolves.toEqual({
      success: false,
      error: ADMIN_ERRORS.INVALID_INPUT,
    });
  });

  it('整数以外を含む組み合わせは INVALID_INPUT エラーをスローする', async () => {
    const { requireUser } = await import('@/shared/utils/admin');
    (requireUser as unknown as Mock).mockResolvedValue({ user: { id: userId } });

    await expect(placeBets({ ...defaultArgs, combinations: [[1.5]] })).resolves.toEqual({
      success: false,
      error: ADMIN_ERRORS.INVALID_INPUT,
    });
  });

  it('出走馬に存在しない馬番を含む組み合わせは INVALID_INPUT エラーをスローする', async () => {
    const { requireUser } = await import('@/shared/utils/admin');
    (requireUser as unknown as Mock).mockResolvedValue({ user: { id: userId } });

    await expect(placeBets({ ...defaultArgs, combinations: [[99]] })).resolves.toEqual({
      success: false,
      error: ADMIN_ERRORS.INVALID_INPUT,
    });
  });

  it('馬連で同一馬番の重複を含む組み合わせは INVALID_INPUT エラーをスローする', async () => {
    const { requireUser } = await import('@/shared/utils/admin');
    (requireUser as unknown as Mock).mockResolvedValue({ user: { id: userId } });

    await expect(placeBets({ ...defaultArgs, betType: 'quinella', combinations: [[1, 1]] })).resolves.toEqual({
      success: false,
      error: ADMIN_ERRORS.INVALID_INPUT,
    });
  });

  it('枠連のゾロ目は同一枠に出走中が2頭以上いる場合のみ許容する', async () => {
    const { requireUser } = await import('@/shared/utils/admin');
    (requireUser as unknown as Mock).mockResolvedValue({ user: { id: userId } });
    (db.query.raceEntries.findMany as unknown as Mock).mockResolvedValue([
      { horseNumber: 1, bracketNumber: 1, status: 'ENTRANT' },
      { horseNumber: 2, bracketNumber: 1, status: 'ENTRANT' },
      ...Array.from({ length: 6 }, (_, i) => ({ horseNumber: i + 3, bracketNumber: i + 2, status: 'ENTRANT' })),
    ]);

    await expect(
      placeBets({ ...defaultArgs, betType: 'bracket_quinella', combinations: [[1, 1]] })
    ).resolves.toMatchObject({ success: true });
  });

  it('枠連のゾロ目は取消の頭数割れで枠内の出走中が1頭なら拒否する', async () => {
    const { requireUser } = await import('@/shared/utils/admin');
    (requireUser as unknown as Mock).mockResolvedValue({ user: { id: userId } });
    (db.query.raceEntries.findMany as unknown as Mock).mockResolvedValue([
      { horseNumber: 1, bracketNumber: 1, status: 'ENTRANT' },
      { horseNumber: 2, bracketNumber: 1, status: 'SCRATCHED' },
      ...Array.from({ length: 6 }, (_, i) => ({ horseNumber: i + 3, bracketNumber: i + 2, status: 'ENTRANT' })),
    ]);

    await expect(placeBets({ ...defaultArgs, betType: 'bracket_quinella', combinations: [[1, 1]] })).resolves.toEqual({
      success: false,
      error: ADMIN_ERRORS.INVALID_INPUT,
    });
  });

  it('イベントが ACTIVE でない場合はエラーをスローする', async () => {
    const { requireUser } = await import('@/shared/utils/admin');
    (requireUser as unknown as Mock).mockResolvedValue({ user: { id: userId } });
    (db.query.events.findFirst as unknown as Mock).mockResolvedValue({ id: eventId, status: 'COMPLETED' });

    await expect(placeBets(defaultArgs)).resolves.toEqual({ success: false, error: ADMIN_ERRORS.RACE_CLOSED });
  });

  it('レースが存在しない場合は NOT_FOUND エラーをスローする', async () => {
    const { requireUser } = await import('@/shared/utils/admin');
    (requireUser as unknown as Mock).mockResolvedValue({ user: { id: userId } });
    (db.query.raceInstances.findFirst as unknown as Mock).mockResolvedValue(null);

    await expect(placeBets(defaultArgs)).resolves.toEqual({ success: false, error: ADMIN_ERRORS.NOT_FOUND });
  });

  it('レースが SCHEDULED 以外の場合は RACE_CLOSED エラーをスローする', async () => {
    const { requireUser } = await import('@/shared/utils/admin');
    (requireUser as unknown as Mock).mockResolvedValue({ user: { id: userId } });
    (db.query.raceInstances.findFirst as unknown as Mock).mockResolvedValue({ ...mockRace, status: 'CLOSED' });

    await expect(placeBets(defaultArgs)).resolves.toEqual({ success: false, error: ADMIN_ERRORS.RACE_CLOSED });
  });

  it('締切時刻を超えている場合は DEADLINE_EXCEEDED エラーをスローする', async () => {
    const { requireUser } = await import('@/shared/utils/admin');
    (requireUser as unknown as Mock).mockResolvedValue({ user: { id: userId } });
    (db.query.raceInstances.findFirst as unknown as Mock).mockResolvedValue({
      ...mockRace,
      closingAt: new Date(Date.now() - 1000),
    });

    await expect(placeBets(defaultArgs)).resolves.toEqual({ success: false, error: ADMIN_ERRORS.DEADLINE_EXCEEDED });
  });

  it('トランザクション内で advisory lock を取得する', async () => {
    const { requireUser } = await import('@/shared/utils/admin');
    (requireUser as unknown as Mock).mockResolvedValue({ user: { id: userId } });

    await placeBets(defaultArgs);

    expect(mockTx.execute).toHaveBeenCalledTimes(2);
    const lockArg = JSON.stringify(mockTx.execute.mock.calls[0]![0]);
    expect(lockArg).toContain('pg_advisory_xact_lock');
    const shareLockArg = JSON.stringify(mockTx.execute.mock.calls[1]![0]);
    expect(shareLockArg).toContain('FOR SHARE');
  });

  it('advisory lock のキーに walletId が含まれる', async () => {
    const { requireUser } = await import('@/shared/utils/admin');
    (requireUser as unknown as Mock).mockResolvedValue({ user: { id: userId } });

    await placeBets(defaultArgs);

    const lockArg = JSON.stringify(mockTx.execute.mock.calls[0]![0]);
    expect(lockArg).toContain(walletId);
  });

  it('競合対策としてロック取得後にトランザクション内でレースとウォレットを再読み込みする', async () => {
    const { requireUser } = await import('@/shared/utils/admin');
    (requireUser as unknown as Mock).mockResolvedValue({ user: { id: userId } });

    const callOrder: string[] = [];
    mockTx.execute.mockImplementation(() => {
      callOrder.push('lock');
    });
    mockTx.query.raceInstances.findFirst.mockImplementation(() => {
      callOrder.push('readRace');
      return mockRace;
    });
    mockTx.query.wallets.findFirst.mockImplementation(() => {
      callOrder.push('readWallet');
      return mockWallet;
    });

    await placeBets(defaultArgs);

    // execute は advisory lock と FOR SHARE の2回。どちらも再読込より先に走ること
    expect(callOrder[0]).toBe('lock');
    expect(callOrder[1]).toBe('lock');
    expect(callOrder[2]).toBe('readRace');
    expect(callOrder[3]).toBe('readWallet');
  });

  it('競合シナリオでロック後にレースが CLOSED になっていた場合は RACE_CLOSED エラーをスローする', async () => {
    const { requireUser } = await import('@/shared/utils/admin');
    (requireUser as unknown as Mock).mockResolvedValue({ user: { id: userId } });
    mockTx.query.raceInstances.findFirst.mockResolvedValue({ ...mockRace, status: 'CLOSED' });

    await expect(placeBets(defaultArgs)).resolves.toEqual({ success: false, error: ADMIN_ERRORS.RACE_CLOSED });
  });

  it('競合シナリオでロック後にレースの締切時刻を超えていた場合は DEADLINE_EXCEEDED エラーをスローする', async () => {
    const { requireUser } = await import('@/shared/utils/admin');
    (requireUser as unknown as Mock).mockResolvedValue({ user: { id: userId } });
    mockTx.query.raceInstances.findFirst.mockResolvedValue({
      ...mockRace,
      closingAt: new Date(Date.now() - 1000),
    });

    await expect(placeBets(defaultArgs)).resolves.toEqual({ success: false, error: ADMIN_ERRORS.DEADLINE_EXCEEDED });
  });

  it('競合シナリオでトランザクション内の残高チェックで不足の場合は INSUFFICIENT_BALANCE エラーをスローする', async () => {
    const { requireUser } = await import('@/shared/utils/admin');
    (requireUser as unknown as Mock).mockResolvedValue({ user: { id: userId } });
    (db.query.wallets.findFirst as unknown as Mock).mockResolvedValue({ ...mockWallet, balance: 10000 });
    mockTx.query.wallets.findFirst.mockResolvedValue({ ...mockWallet, balance: 50 });

    await expect(placeBets(defaultArgs)).resolves.toEqual({ success: false, error: ADMIN_ERRORS.INSUFFICIENT_BALANCE });
  });

  it('残高が十分な場合はウォレットが正しく減算される', async () => {
    const { requireUser } = await import('@/shared/utils/admin');
    (requireUser as unknown as Mock).mockResolvedValue({ user: { id: userId } });

    await placeBets(defaultArgs);

    expect(mockTx.update).toHaveBeenCalled();
    expect(mockTx.insert).toHaveBeenCalled();
  });

  it('lockedWallet が null の場合は INSUFFICIENT_BALANCE エラーをスローする', async () => {
    const { requireUser } = await import('@/shared/utils/admin');
    (requireUser as unknown as Mock).mockResolvedValue({ user: { id: userId } });
    mockTx.query.wallets.findFirst.mockResolvedValue(null);

    await expect(placeBets(defaultArgs)).resolves.toEqual({ success: false, error: ADMIN_ERRORS.INSUFFICIENT_BALANCE });
  });

  it('他人のウォレットを指定すると INVALID_WALLET エラーを返し、トランザクションを開始しない', async () => {
    const { requireUser } = await import('@/shared/utils/admin');
    (requireUser as unknown as Mock).mockResolvedValue({ user: { id: userId } });
    (db.query.wallets.findFirst as unknown as Mock).mockResolvedValue({ ...mockWallet, userId: 'someone-else' });

    await expect(placeBets(defaultArgs)).resolves.toEqual({ success: false, error: ADMIN_ERRORS.INVALID_WALLET });
    expect(db.transaction).not.toHaveBeenCalled();
  });

  it('別イベントのウォレットを指定すると INVALID_WALLET エラーを返す', async () => {
    const { requireUser } = await import('@/shared/utils/admin');
    (requireUser as unknown as Mock).mockResolvedValue({ user: { id: userId } });
    (db.query.wallets.findFirst as unknown as Mock).mockResolvedValue({ ...mockWallet, eventId: 'other-event' });

    await expect(placeBets(defaultArgs)).resolves.toEqual({ success: false, error: ADMIN_ERRORS.INVALID_WALLET });
    expect(db.transaction).not.toHaveBeenCalled();
  });

  it('ウォレットが存在しない場合は NOT_FOUND エラーを返す', async () => {
    const { requireUser } = await import('@/shared/utils/admin');
    (requireUser as unknown as Mock).mockResolvedValue({ user: { id: userId } });
    (db.query.wallets.findFirst as unknown as Mock).mockResolvedValue(undefined);

    await expect(placeBets(defaultArgs)).resolves.toEqual({ success: false, error: ADMIN_ERRORS.NOT_FOUND });
  });

  it('事前チェックで残高不足なら INSUFFICIENT_BALANCE を返し、トランザクションを開始しない', async () => {
    const { requireUser } = await import('@/shared/utils/admin');
    (requireUser as unknown as Mock).mockResolvedValue({ user: { id: userId } });
    (db.query.wallets.findFirst as unknown as Mock).mockResolvedValue({ ...mockWallet, balance: 199 });

    await expect(placeBets(defaultArgs)).resolves.toEqual({ success: false, error: ADMIN_ERRORS.INSUFFICIENT_BALANCE });
    expect(db.transaction).not.toHaveBeenCalled();
  });

  it('残高ちょうどの購入は事前チェックを通過する', async () => {
    const { requireUser } = await import('@/shared/utils/admin');
    (requireUser as unknown as Mock).mockResolvedValue({ user: { id: userId } });
    (db.query.wallets.findFirst as unknown as Mock).mockResolvedValue({ ...mockWallet, balance: 200 });
    mockTx.query.wallets.findFirst.mockResolvedValue({ ...mockWallet, balance: 200 });

    await expect(placeBets(defaultArgs)).resolves.toMatchObject({ success: true });
  });

  it('負の金額・NaN・Infinity は INVALID_AMOUNT エラーを返す', async () => {
    const { requireUser } = await import('@/shared/utils/admin');
    (requireUser as unknown as Mock).mockResolvedValue({ user: { id: userId } });

    for (const amountPerBet of [-100, Number.NaN, Number.POSITIVE_INFINITY]) {
      await expect(placeBets({ ...defaultArgs, amountPerBet })).resolves.toEqual({
        success: false,
        error: ADMIN_ERRORS.INVALID_AMOUNT,
      });
    }
  });

  it('文字列の金額は数値へ強制変換せず INVALID_AMOUNT エラーを返す', async () => {
    const { requireUser } = await import('@/shared/utils/admin');
    (requireUser as unknown as Mock).mockResolvedValue({ user: { id: userId } });

    for (const amountPerBet of ['100', '0x64', [100]]) {
      await expect(placeBets({ ...defaultArgs, amountPerBet: amountPerBet as unknown as number })).resolves.toEqual({
        success: false,
        error: ADMIN_ERRORS.INVALID_AMOUNT,
      });
    }
    expect(db.transaction).not.toHaveBeenCalled();
  });

  it('UUID でないレース ID やウォレット ID は DB を照会せず INVALID_INPUT エラーを返す', async () => {
    const { requireUser } = await import('@/shared/utils/admin');
    (requireUser as unknown as Mock).mockResolvedValue({ user: { id: userId } });

    await expect(placeBets({ ...defaultArgs, raceId: 'race-456' })).resolves.toEqual({
      success: false,
      error: ADMIN_ERRORS.INVALID_INPUT,
    });
    await expect(placeBets({ ...defaultArgs, walletId: "'; drop table bet; --" })).resolves.toEqual({
      success: false,
      error: ADMIN_ERRORS.INVALID_INPUT,
    });
    expect(db.query.raceInstances.findFirst).not.toHaveBeenCalled();
  });

  it('組み合わせが配列でない場合は INVALID_INPUT エラーを返す', async () => {
    const { requireUser } = await import('@/shared/utils/admin');
    (requireUser as unknown as Mock).mockResolvedValue({ user: { id: userId } });

    for (const combinations of ['abc', { length: 1 }, 123]) {
      await expect(placeBets({ ...defaultArgs, combinations: combinations as unknown as number[][] })).resolves.toEqual(
        { success: false, error: ADMIN_ERRORS.INVALID_INPUT }
      );
    }
  });

  it('存在しない券種名は INVALID_INPUT エラーを返す', async () => {
    const { requireUser } = await import('@/shared/utils/admin');
    (requireUser as unknown as Mock).mockResolvedValue({ user: { id: userId } });

    await expect(placeBets({ ...defaultArgs, betType: 'jackpot' as unknown as 'win' })).resolves.toEqual({
      success: false,
      error: ADMIN_ERRORS.INVALID_INPUT,
    });
  });

  it('組み合わせの要素が null や文字列の馬番なら INVALID_INPUT エラーを返す', async () => {
    const { requireUser } = await import('@/shared/utils/admin');
    (requireUser as unknown as Mock).mockResolvedValue({ user: { id: userId } });

    for (const combinations of [[[null]], [['1']], [[{}]], [null], ['1']]) {
      await expect(placeBets({ ...defaultArgs, combinations: combinations as unknown as number[][] })).resolves.toEqual(
        { success: false, error: ADMIN_ERRORS.INVALID_INPUT }
      );
    }
  });

  it('馬単と3連単で同一馬番を含む組み合わせは INVALID_INPUT エラーを返す', async () => {
    const { requireUser } = await import('@/shared/utils/admin');
    (requireUser as unknown as Mock).mockResolvedValue({ user: { id: userId } });

    await expect(placeBets({ ...defaultArgs, betType: 'exacta', combinations: [[3, 3]] })).resolves.toEqual({
      success: false,
      error: ADMIN_ERRORS.INVALID_INPUT,
    });
    await expect(placeBets({ ...defaultArgs, betType: 'trifecta', combinations: [[1, 2, 1]] })).resolves.toEqual({
      success: false,
      error: ADMIN_ERRORS.INVALID_INPUT,
    });
  });

  it('取消馬の馬番を含む組み合わせは INVALID_INPUT エラーを返す', async () => {
    const { requireUser } = await import('@/shared/utils/admin');
    (requireUser as unknown as Mock).mockResolvedValue({ user: { id: userId } });
    (db.query.raceEntries.findMany as unknown as Mock).mockResolvedValue([
      { horseNumber: 1, bracketNumber: 1, status: 'SCRATCHED' },
      { horseNumber: 2, bracketNumber: 2, status: 'ENTRANT' },
    ]);

    await expect(placeBets({ ...defaultArgs, combinations: [[1]] })).resolves.toEqual({
      success: false,
      error: ADMIN_ERRORS.INVALID_INPUT,
    });
    await expect(placeBets({ ...defaultArgs, combinations: [[2]] })).resolves.toMatchObject({ success: true });
  });

  it('18頭立て3連単の全4896点は上限ちょうどとして受け付ける', async () => {
    const { requireUser } = await import('@/shared/utils/admin');
    (requireUser as unknown as Mock).mockResolvedValue({ user: { id: userId } });
    (db.query.raceEntries.findMany as unknown as Mock).mockResolvedValue(
      Array.from({ length: 18 }, (_, i) => ({
        horseNumber: i + 1,
        bracketNumber: Math.ceil((i + 1) / 2),
        status: 'ENTRANT',
      }))
    );
    (db.query.wallets.findFirst as unknown as Mock).mockResolvedValue({ ...mockWallet, balance: 489600 });
    mockTx.query.wallets.findFirst.mockResolvedValue({ ...mockWallet, balance: 489600 });

    const numbers = Array.from({ length: 18 }, (_, i) => i + 1);
    const combinations = numbers
      .flatMap((a) => numbers.flatMap((b) => numbers.map((c) => [a, b, c])))
      .filter(([a, b, c]) => a !== b && b !== c && a !== c);
    expect(combinations).toHaveLength(4896);

    await expect(placeBets({ ...defaultArgs, betType: 'trifecta', combinations })).resolves.toMatchObject({
      success: true,
    });
    // 100 点ずつのバッチで bet と transaction を交互に挿入するため、グループ 1 回 + 49 バッチ × 2 回
    expect(mockTx.insert).toHaveBeenCalledTimes(1 + 49 * 2);
  });

  it('挿入される合計金額・各ベット金額・取引金額が入力と一致する', async () => {
    const { requireUser } = await import('@/shared/utils/admin');
    (requireUser as unknown as Mock).mockResolvedValue({ user: { id: userId } });
    mockTx._insertChain.returning
      .mockResolvedValueOnce([{ id: 'group-1' }])
      .mockResolvedValueOnce([{ id: 'bet-1' }, { id: 'bet-2' }, { id: 'bet-3' }]);

    await placeBets({ ...defaultArgs, combinations: [[1], [2], [3]], amountPerBet: 300 });

    const valuesCalls = mockTx._insertChain.values.mock.calls.map((call) => call[0]);
    expect(valuesCalls[0]).toMatchObject({ userId, raceId, walletId, type: 'win', totalAmount: 900 });
    expect(valuesCalls[1]).toEqual([
      expect.objectContaining({ amount: 300, details: { type: 'win', selections: [1] }, status: 'PENDING' }),
      expect.objectContaining({ amount: 300, details: { type: 'win', selections: [2] }, status: 'PENDING' }),
      expect.objectContaining({ amount: 300, details: { type: 'win', selections: [3] }, status: 'PENDING' }),
    ]);
    expect(valuesCalls[2]).toEqual([
      { walletId, type: 'BET', amount: -300, referenceId: 'bet-1' },
      { walletId, type: 'BET', amount: -300, referenceId: 'bet-2' },
      { walletId, type: 'BET', amount: -300, referenceId: 'bet-3' },
    ]);
    // balance は残高から合計を引く SQL 式。ダイアレクトで文字列化して減算額を確かめる
    const setArg = mockTx._updateChain.set.mock.calls[0]?.[0] as { balance: SQL };
    const query = new PgDialect().sqlToQuery(setArg.balance);
    expect(query.sql).toMatch(/"balance" - \$1$/);
    expect(query.params).toEqual([900]);
  });

  it('応援は同じ番号で結ばれた単勝と複勝を記録し、両方の合計を残高から引く', async () => {
    const { requireUser } = await import('@/shared/utils/admin');
    (requireUser as unknown as Mock).mockResolvedValue({ user: { id: userId } });

    const result = await placeBets({ ...defaultArgs, betType: 'support', combinations: [[1], [3]], amountPerBet: 200 });
    expect(result.success).toBe(true);

    // 1 券種につき、購入グループ・馬券・取引の順に書き込む
    const valuesCalls = mockTx._insertChain.values.mock.calls.map((call) => call[0]);
    expect(valuesCalls).toHaveLength(6);
    expect(valuesCalls[0]).toMatchObject({ type: 'win', totalAmount: 400, supportId: expect.any(String) });
    expect(valuesCalls[3]).toMatchObject({ type: 'place', totalAmount: 400, supportId: valuesCalls[0].supportId });
    const setArg = mockTx._updateChain.set.mock.calls[0]?.[0] as { balance: SQL };
    expect(new PgDialect().sqlToQuery(setArg.balance).params).toEqual([800]);
  });

  it('応援以外の購入には、応援の番号を付けない', async () => {
    const { requireUser } = await import('@/shared/utils/admin');
    (requireUser as unknown as Mock).mockResolvedValue({ user: { id: userId } });

    await placeBets(defaultArgs);
    expect(mockTx._insertChain.values.mock.calls[0]?.[0]).toMatchObject({ type: 'win', supportId: null });
  });

  it.each(['win', 'place'])(
    '%s だけが許可されたレースでは、応援を BET_TYPE_NOT_ALLOWED で拒否する',
    async (betType) => {
      const { requireUser } = await import('@/shared/utils/admin');
      (requireUser as unknown as Mock).mockResolvedValue({ user: { id: userId } });
      (db.query.raceAllowedBetTypes.findMany as unknown as Mock).mockResolvedValue([{ betType }]);

      await expect(placeBets({ ...defaultArgs, betType: 'support' })).resolves.toEqual({
        success: false,
        error: ADMIN_ERRORS.BET_TYPE_NOT_ALLOWED,
      });
      expect(db.transaction).not.toHaveBeenCalled();
    }
  );
});

describe('getUserBetGroupsForRace', () => {
  const userId = 'user-123';
  const raceId = 'race-456';

  const setupAuth = async () => {
    const { requireUser } = await import('@/shared/utils/admin');
    (requireUser as unknown as Mock).mockResolvedValue({ user: { id: userId } });
  };

  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('SCHEDULED レースではオッズ付与なしでグループを返す', async () => {
    await setupAuth();
    (db.query.raceInstances.findFirst as unknown as Mock).mockResolvedValue({ status: 'SCHEDULED' });
    (db.query.betGroups.findMany as unknown as Mock).mockResolvedValue([
      {
        id: 'bg1',
        type: 'win',
        totalAmount: 200,
        createdAt: new Date(),
        bets: [
          {
            id: 'b1',
            details: { type: 'win', selections: [1] },
            amount: 100,
            status: 'PENDING',
            odds: null,
            race: { entries: [{ horseNumber: 1, horse: { name: 'Horse1' } }] },
          },
        ],
      },
    ]);

    const result = await getUserBetGroupsForRace(raceId);

    expect(result).toHaveLength(1);
    expect(result[0]!.bets[0]!.odds).toBeNull();
  });

  it('CLOSED レースでは想定オッズが付与される', async () => {
    await setupAuth();
    (db.query.raceInstances.findFirst as unknown as Mock).mockResolvedValue({
      status: 'CLOSED',
      guaranteedOdds: null,
      fixedOddsMode: false,
    });
    (db.query.betGroups.findMany as unknown as Mock).mockResolvedValue([
      {
        id: 'bg1',
        type: 'win',
        totalAmount: 200,
        createdAt: new Date(),
        bets: [
          {
            id: 'b1',
            details: { type: 'win', selections: [1] },
            amount: 100,
            status: 'PENDING',
            odds: null,
            race: { entries: [{ horseNumber: 1, horse: { name: 'Horse1' } }] },
          },
        ],
      },
    ]);
    (db.query.bets.findMany as unknown as Mock).mockResolvedValue([
      { amount: 100, details: { type: 'win', selections: [1] } },
      { amount: 100, details: { type: 'win', selections: [2] } },
    ]);
    (db.query.raceEntries.findMany as unknown as Mock).mockResolvedValue([]);
    const result = await getUserBetGroupsForRace(raceId);

    expect(result).toHaveLength(1);
    expect(result[0]!.bets[0]!.odds).toBeDefined();
    expect(result[0]!.bets[0]!.odds).toEqual(expect.any(String));
  });

  it('FINALIZED レースではオッズ付与なしでグループを返す', async () => {
    await setupAuth();
    (db.query.raceInstances.findFirst as unknown as Mock).mockResolvedValue({ status: 'FINALIZED' });
    (db.query.betGroups.findMany as unknown as Mock).mockResolvedValue([
      {
        id: 'bg1',
        type: 'win',
        totalAmount: 100,
        createdAt: new Date(),
        bets: [
          {
            id: 'b1',
            details: { type: 'win', selections: [1] },
            amount: 100,
            status: 'HIT',
            odds: '2.5',
            race: { entries: [{ horseNumber: 1, horse: { name: 'Horse1' } }] },
          },
        ],
      },
    ]);

    const result = await getUserBetGroupsForRace(raceId);

    expect(result).toHaveLength(1);
    expect(result[0]!.bets[0]!.odds).toBe('2.5');
  });

  it('ベットグループが空の場合は空配列を返す', async () => {
    await setupAuth();
    (db.query.raceInstances.findFirst as unknown as Mock).mockResolvedValue({ status: 'SCHEDULED' });
    (db.query.betGroups.findMany as unknown as Mock).mockResolvedValue([]);

    const result = await getUserBetGroupsForRace(raceId);
    expect(result).toEqual([]);
  });
});
