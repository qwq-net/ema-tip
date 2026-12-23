import type { PurchaseType } from '@/entities/bet';
import { PURCHASE_TYPE_LABELS, PURCHASE_TYPE_ORDER, isPurchaseTypeAllowed } from '@/entities/bet';
import { Button } from '@/shared/ui';
import { cn } from '@/shared/utils/cn';

interface BetTypeSelectorProps {
  betType: PurchaseType;
  onBetTypeChange: (type: PurchaseType) => void;
  // null は全種別購入可。配列のときは含まれない種別を無効化する
  allowedPurchaseTypes?: PurchaseType[] | null;
  /** 広い画面でも 5 列 2 段のまま並べる。モーダルのように幅が狭い面の中で使う。 */
  fixedColumns?: boolean;
}

// 未選択ボタンの追加クラス。選択中は variant 側で色が付くため空にし、購入できない券種は取り消し線で示す
function betTypeButtonClass(isSelected: boolean, isAllowed: boolean): string {
  if (isSelected) return '';
  return isAllowed ? 'bg-white text-gray-700 hover:bg-gray-50' : 'text-text-sub bg-gray-100 line-through';
}

export function BetTypeSelector({
  betType,
  onBetTypeChange,
  allowedPurchaseTypes,
  fixedColumns = false,
}: BetTypeSelectorProps) {
  return (
    <div
      className={cn('rounded-surface grid grid-cols-5 gap-2 bg-gray-100 p-2', !fixedColumns && 'sm:flex sm:flex-wrap')}
    >
      {PURCHASE_TYPE_ORDER.map((type) => {
        const isAllowed = isPurchaseTypeAllowed(type, allowedPurchaseTypes ?? null);
        return (
          <Button
            key={type}
            type="button"
            onClick={() => onBetTypeChange(type)}
            aria-pressed={betType === type}
            disabled={!isAllowed}
            variant={betType === type ? 'primary' : 'ghost'}
            className={cn(
              'rounded-control px-0 py-2 text-sm font-semibold transition',
              !fixedColumns && 'sm:px-4',
              betTypeButtonClass(betType === type, isAllowed)
            )}
          >
            {PURCHASE_TYPE_LABELS[type]}
          </Button>
        );
      })}
    </div>
  );
}
