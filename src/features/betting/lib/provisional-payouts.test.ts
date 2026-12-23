import { describe, expect, it } from 'vitest';
import { listProvisionalPayouts } from './provisional-payouts';

const bet = (type: 'win' | 'place' | 'quinella', horseNumbers: number[], odds?: string, status = 'PENDING') => ({
  type,
  selections: horseNumbers.map((horseNumber) => ({ horseNumber })),
  amount: 100,
  status,
  odds,
});

describe('listProvisionalPayouts', () => {
  it('応援以外は馬券ごとの想定払戻をそのまま返す', () => {
    expect(
      listProvisionalPayouts('quinella', [bet('quinella', [1, 2], '15.0'), bet('quinella', [1, 3], '8.5')])
    ).toEqual([1500, 850]);
  });

  it('応援は複勝だけの額と、同じ馬の単勝と複勝を合わせた額を返す', () => {
    const bets = [bet('win', [1], '5.0'), bet('win', [3], '12.4'), bet('place', [1], '1.5'), bet('place', [3], '2.8')];
    expect(listProvisionalPayouts('support', bets)).toEqual([650, 1520, 150, 280]);
  });

  it('確定済みの馬券とオッズの無い馬券は数えない', () => {
    const bets = [bet('win', [1], '5.0', 'LOST'), bet('place', [1], '1.5', 'HIT'), bet('win', [2]), bet('place', [2])];
    expect(listProvisionalPayouts('support', bets)).toEqual([]);
  });
});
