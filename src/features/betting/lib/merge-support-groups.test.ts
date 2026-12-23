import { describe, expect, it } from 'vitest';
import { mergeSupportGroups } from './merge-support-groups';

const group = (id: string, type: 'win' | 'place' | 'trio', supportId: string | null) => ({
  id,
  type,
  supportId,
  totalAmount: 200,
  bets: [`${id}-1`, `${id}-2`],
});

describe('mergeSupportGroups', () => {
  it('同じ応援の単勝と複勝を、金額と馬券を合わせた 1 件にする', () => {
    expect(mergeSupportGroups([group('b', 'place', 's1'), group('a', 'win', 's1')])).toEqual([
      { id: 'b', type: 'support', supportId: 's1', totalAmount: 400, bets: ['b-1', 'b-2', 'a-1', 'a-2'] },
    ]);
  });

  it('別々に買った単勝と複勝はまとめず、並び順も変えない', () => {
    const groups = [group('c', 'trio', null), group('b', 'place', null), group('a', 'win', null)];
    expect(mergeSupportGroups(groups)).toEqual(groups);
  });

  it('応援を 2 回買ったときは、購入ごとに 1 件ずつにする', () => {
    const merged = mergeSupportGroups([
      group('d', 'win', 's2'),
      group('c', 'place', 's2'),
      group('b', 'win', 's1'),
      group('a', 'place', 's1'),
    ]);
    expect(merged.map(({ id, type }) => [id, type])).toEqual([
      ['d', 'support'],
      ['b', 'support'],
    ]);
  });
});
