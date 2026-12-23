'use client';

import { BET_TYPES } from '@/entities/bet';
import { getBetTypeColumnLabels } from '@/features/betting/model/bet-types';
import { PURCHASE_TYPE_DESCRIPTIONS, type PurchaseType } from '@/features/betting/model/purchase-types';
import { BetHelpIllustration } from '@/features/betting/ui/bet-help-illustration';
import { BetTypeSelector } from '@/features/betting/ui/bet-type-selector';
import { Button, Dialog, DialogContent, DialogDescription, DialogTitle, DialogTrigger } from '@/shared/ui';
import { CircleHelp } from 'lucide-react';
import { useState } from 'react';

/** 通常とボックスの説明。購入画面の見出しと同じ欄名を使い、枠連では選ぶ対象を枠と書く。 */
function getSelectionModes(purchaseType: PurchaseType) {
  const target = purchaseType === BET_TYPES.BRACKET_QUINELLA ? '枠' : '馬';
  const columns = getBetTypeColumnLabels(purchaseType).join('・');
  return [
    { label: '通常', description: `${columns}の欄ごとに${target}を選んで買います` },
    { label: 'ボックス', description: `選んだ${target}の組み合わせをすべて買います` },
  ];
}

function BetHelpContent({ initialType }: { initialType: PurchaseType }) {
  const [purchaseType, setPurchaseType] = useState(initialType);
  // 選択列が 1 本の買い方では、通常とボックスの切り替えが使えない
  const hasSelectionModes = getBetTypeColumnLabels(purchaseType).length > 1;

  return (
    <>
      <BetTypeSelector betType={purchaseType} onBetTypeChange={setPurchaseType} fixedColumns />
      <div className="space-y-2">
        <p className="text-text-main text-sm font-semibold">{PURCHASE_TYPE_DESCRIPTIONS[purchaseType]}</p>
        {purchaseType === BET_TYPES.BRACKET_QUINELLA && (
          <p className="text-text-sub text-sm">同じ枠の馬ならどれでも当たりです</p>
        )}
        <BetHelpIllustration purchaseType={purchaseType} />
      </div>
      {hasSelectionModes && (
        <dl className="space-y-2.5 border-t border-gray-200 pt-4 text-sm">
          {getSelectionModes(purchaseType).map(({ label, description }) => (
            <div key={label} className="flex gap-2">
              <dt className="text-text-main w-16 shrink-0 font-semibold whitespace-nowrap">{label}</dt>
              <dd className="text-text-sub">{description}</dd>
            </div>
          ))}
        </dl>
      )}
    </>
  );
}

/**
 * 買い方ごとの当て方をイラストで見せるボタンとモーダル。投票画面には説明文を直接置かず、ここへ集める。
 * 開くたびに purchaseType の説明から始まり、モーダルの中で切り替えても投票画面の選択は変わらない。
 * 買い方で高さが変わってもボタンの位置が動かないように、面を中央ではなく上端で留める。
 */
export function BetHelpDialog({ purchaseType }: { purchaseType: PurchaseType }) {
  return (
    <Dialog>
      <DialogTrigger asChild>
        <Button variant="outline" size="sm" className="gap-1.5 whitespace-nowrap">
          <CircleHelp className="text-turf-600 h-4 w-4" />
          買い方ヘルプ
        </Button>
      </DialogTrigger>
      <DialogContent className="top-[5dvh] translate-y-0 sm:top-[10dvh] sm:max-h-[80dvh]">
        <DialogTitle className="flex items-center gap-2">
          <CircleHelp className="text-turf-600 h-5 w-5" />
          買い方ヘルプ
        </DialogTitle>
        <DialogDescription className="sr-only">選んだ買い方の当て方</DialogDescription>
        <BetHelpContent initialType={purchaseType} />
      </DialogContent>
    </Dialog>
  );
}
