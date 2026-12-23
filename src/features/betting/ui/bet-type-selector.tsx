import type { BetType } from '@/entities/bet';
import {
  isPurchaseTypeAllowed,
  PURCHASE_TYPE_LABELS,
  PURCHASE_TYPE_ORDER,
  type PurchaseType,
} from '@/features/betting/model/purchase-types';
import { Button } from '@/shared/ui';

interface BetTypeSelectorProps {
  betType: PurchaseType;
  onBetTypeChange: (type: PurchaseType) => void;
  // null は全種別購入可。配列のときは含まれない種別を無効化する
  allowedBetTypes?: BetType[] | null;
}

// 未選択ボタンの追加クラス。選択中は variant 側で色が付くため空にし、購入できない券種は取り消し線で示す
function betTypeButtonClass(isSelected: boolean, isAllowed: boolean): string {
  if (isSelected) return '';
  return isAllowed ? 'bg-white text-gray-700 hover:bg-gray-50' : 'text-text-sub bg-gray-100 line-through';
}

export function BetTypeSelector({ betType, onBetTypeChange, allowedBetTypes }: BetTypeSelectorProps) {
  return (
    <div className="rounded-surface grid grid-cols-5 gap-2 bg-gray-100 p-2 sm:flex sm:flex-wrap">
      {PURCHASE_TYPE_ORDER.map((type) => {
        const isAllowed = isPurchaseTypeAllowed(type, allowedBetTypes ?? null);
        return (
          <Button
            key={type}
            type="button"
            onClick={() => onBetTypeChange(type)}
            aria-pressed={betType === type}
            disabled={!isAllowed}
            variant={betType === type ? 'primary' : 'ghost'}
            className={`rounded-control px-0 py-2 text-sm font-semibold transition sm:px-4 ${betTypeButtonClass(betType === type, isAllowed)}`}
          >
            {PURCHASE_TYPE_LABELS[type]}
          </Button>
        );
      })}
    </div>
  );
}
