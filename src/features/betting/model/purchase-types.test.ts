import { BET_TYPE_ORDER } from '@/entities/bet';
import { describe, expect, it } from 'vitest';
import { isPurchaseTypeAllowed, PURCHASE_TYPE_ORDER, toBetTypes } from './purchase-types';

describe('purchase-types', () => {
  it('並び順は応援を除くと券種の並び順と一致し、券種の抜けがない', () => {
    expect(PURCHASE_TYPE_ORDER.filter((type) => type !== 'support')).toEqual([...BET_TYPE_ORDER]);
  });

  it('応援だけを単勝と複勝の 2 つへ展開する', () => {
    expect(toBetTypes('support')).toEqual(['win', 'place']);
    expect(toBetTypes('trio')).toEqual(['trio']);
  });

  it('応援は単勝と複勝の両方が許可されているときだけ買える', () => {
    expect(isPurchaseTypeAllowed('support', null)).toBe(true);
    expect(isPurchaseTypeAllowed('support', ['win', 'place'])).toBe(true);
    expect(isPurchaseTypeAllowed('support', ['win', 'trio'])).toBe(false);
    expect(isPurchaseTypeAllowed('win', ['win', 'trio'])).toBe(true);
  });
});
