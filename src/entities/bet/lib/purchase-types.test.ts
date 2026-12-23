import { describe, expect, it } from 'vitest';
import { BET_TYPE_ORDER } from '../constants';
import { canSellSupport, isPurchaseTypeAllowed, PURCHASE_TYPE_ORDER, toBetTypes } from './purchase-types';

describe('purchase-types', () => {
  it('並び順は応援を除くと券種の並び順と一致し、券種の抜けがない', () => {
    expect(PURCHASE_TYPE_ORDER.filter((type) => type !== 'support')).toEqual([...BET_TYPE_ORDER]);
  });

  it('応援だけを単勝と複勝の 2 つへ展開する', () => {
    expect(toBetTypes('support')).toEqual(['win', 'place']);
    expect(toBetTypes('trio')).toEqual(['trio']);
  });

  it('応援は単勝と複勝の両方を売っているときだけ販売できる', () => {
    expect(canSellSupport(new Set(['win', 'place']))).toBe(true);
    expect(canSellSupport(new Set(['win', 'trio']))).toBe(false);
  });

  it('制限があれば一覧にある種類だけを買える', () => {
    expect(isPurchaseTypeAllowed('support', null)).toBe(true);
    expect(isPurchaseTypeAllowed('support', ['win', 'place'])).toBe(false);
    expect(isPurchaseTypeAllowed('support', ['win', 'place', 'support'])).toBe(true);
  });
});
