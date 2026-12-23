import type { BetType } from '@/entities/bet';
import { canSellSupport, PURCHASE_TYPE_LABELS, PURCHASE_TYPE_ORDER, SUPPORT_PURCHASE } from '@/entities/bet';
import { Checkbox } from '@/shared/ui';
import { cn } from '@/shared/utils/cn';

interface BetTypeCheckboxesProps {
  selected: ReadonlySet<BetType>;
  onToggle: (type: BetType) => void;
  supportBetEnabled: boolean;
  onSupportBetEnabledChange: (enabled: boolean) => void;
  disabled?: boolean;
}

/**
 * 販売する馬券種別を選ぶチェックボックスの一式。イベントの既定とレースの個別指定で共有する。
 * 応援は単勝と複勝の両方を選んでいる間だけ切り替えられる。片方を外すと未選択に見せるが、
 * supportBetEnabled は変えないため、両方を選び直すと元の設定に戻る。
 */
export function BetTypeCheckboxes({
  selected,
  onToggle,
  supportBetEnabled,
  onSupportBetEnabledChange,
  disabled = false,
}: BetTypeCheckboxesProps) {
  const isSupportAvailable = canSellSupport(selected);

  return (
    // 置き場所の幅で列数を変える。3 列に足りないときは、応援を単勝と複勝の下に 1 行で置く
    <div className="@container">
      <div className="grid grid-cols-2 gap-2 @xs:grid-cols-3">
        {PURCHASE_TYPE_ORDER.map((type) => {
          const isUnavailable = type === SUPPORT_PURCHASE && !isSupportAvailable;
          return (
            <label
              key={type}
              className={cn(
                'rounded-control flex items-center gap-2 border border-gray-300 bg-white px-3 py-2 text-sm',
                type === SUPPORT_PURCHASE && 'col-span-2 @xs:col-span-1',
                isUnavailable ? 'text-text-sub bg-gray-50' : 'text-text-main'
              )}
            >
              {type === SUPPORT_PURCHASE ? (
                <Checkbox
                  checked={isSupportAvailable && supportBetEnabled}
                  onCheckedChange={onSupportBetEnabledChange}
                  disabled={disabled || isUnavailable}
                />
              ) : (
                <Checkbox checked={selected.has(type)} onCheckedChange={() => onToggle(type)} disabled={disabled} />
              )}
              {PURCHASE_TYPE_LABELS[type]}
            </label>
          );
        })}
      </div>
    </div>
  );
}
