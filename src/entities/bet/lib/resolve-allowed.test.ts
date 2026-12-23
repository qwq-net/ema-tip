import { describe, expect, it } from 'vitest';
import type { BetType } from '../constants';
import { resolveAllowedPurchaseTypes, toAllowedBetTypes, toAllowedPurchaseTypes } from './resolve-allowed';

const restriction = (betTypes: BetType[], supportBetEnabled = true) => ({ betTypes, supportBetEnabled });

describe('toAllowedBetTypes', () => {
  it('空配列は null に正規化する', () => {
    expect(toAllowedBetTypes([])).toBeNull();
  });

  it('BET_TYPE_ORDER の表示順に整列し重複を除去する', () => {
    expect(toAllowedBetTypes(['trifecta', 'win', 'win'])).toEqual(['win', 'trifecta']);
  });
});

describe('toAllowedPurchaseTypes', () => {
  it('単勝と複勝を売っていれば、応援の設定に従って応援を加える', () => {
    expect(toAllowedPurchaseTypes(restriction(['trio', 'place', 'win']))).toEqual(['win', 'place', 'support', 'trio']);
    expect(toAllowedPurchaseTypes(restriction(['win', 'place'], false))).toEqual(['win', 'place']);
  });

  it('単勝か複勝を売っていなければ、応援が有効でも加えない', () => {
    expect(toAllowedPurchaseTypes(restriction(['win', 'trio']))).toEqual(['win', 'trio']);
  });
});

describe('resolveAllowedPurchaseTypes', () => {
  it('レース設定があればレース設定を返す', () => {
    expect(resolveAllowedPurchaseTypes(restriction(['win']), restriction(['trifecta']))).toEqual(['win']);
  });

  it('レース設定が空ならイベント設定を返す', () => {
    expect(resolveAllowedPurchaseTypes(restriction([]), restriction(['trifecta']))).toEqual(['trifecta']);
  });

  it('応援の可否は採用した側の設定だけで決まる', () => {
    const types: BetType[] = ['win', 'place'];
    expect(resolveAllowedPurchaseTypes(restriction(types, false), restriction(types))).toEqual(['win', 'place']);
    expect(resolveAllowedPurchaseTypes(restriction([], false), restriction(types))).toEqual([
      'win',
      'place',
      'support',
    ]);
  });

  it('どちらも空なら null を返す', () => {
    expect(resolveAllowedPurchaseTypes(restriction([]), restriction([]))).toBeNull();
  });
});
