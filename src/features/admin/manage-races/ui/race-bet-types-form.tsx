'use client';

import type { BetType, PurchaseType } from '@/entities/bet';
import { BET_TYPE_ORDER, PURCHASE_TYPE_LABELS } from '@/entities/bet';
import { BetTypeCheckboxes } from '@/features/admin/shared/ui/bet-type-checkboxes';
import { toast } from '@/shared/lib/toast';
import { Button, Card, Checkbox, SectionTitle } from '@/shared/ui';
import { Ticket } from 'lucide-react';
import { useState, useTransition } from 'react';
import { updateRaceAllowedBetTypes } from '../actions/update-bet-types';

interface RaceBetTypesFormProps {
  raceId: string;
  // このレース自身の設定。null はイベント設定に従う状態
  initialTypes: BetType[] | null;
  initialSupportBetEnabled: boolean;
  // 参考表示用のイベント側デフォルト。null は制限なし
  eventDefaultTypes: PurchaseType[] | null;
}

export function RaceBetTypesForm({
  raceId,
  initialTypes,
  initialSupportBetEnabled,
  eventDefaultTypes,
}: RaceBetTypesFormProps) {
  const [isCustom, setIsCustom] = useState(initialTypes !== null);
  const [selected, setSelected] = useState<Set<BetType>>(new Set(initialTypes ?? BET_TYPE_ORDER));
  const [supportBetEnabled, setSupportBetEnabled] = useState(initialSupportBetEnabled);
  const [isPending, startTransition] = useTransition();

  const toggleType = (type: BetType) => {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(type)) {
        next.delete(type);
      } else {
        next.add(type);
      }
      return next;
    });
  };

  const handleSave = () => {
    const types = isCustom ? BET_TYPE_ORDER.filter((t) => selected.has(t)) : null;
    if (types?.length === 0) {
      toast.invalid('1種類以上選択してください');
      return;
    }
    startTransition(async () => {
      try {
        await updateRaceAllowedBetTypes(raceId, types, supportBetEnabled);
        toast.success('購入可能な馬券種別を更新しました');
      } catch (error) {
        console.error(error);
        toast.error('更新に失敗しました');
      }
    });
  };

  const eventDefaultLabel = eventDefaultTypes
    ? eventDefaultTypes.map((t) => PURCHASE_TYPE_LABELS[t]).join('・')
    : '制限なし';

  return (
    <Card className="p-6">
      <div className="mb-4">
        <SectionTitle icon={Ticket}>購入可能な馬券種別</SectionTitle>
      </div>

      <div className="space-y-4">
        <label className="text-text-main flex items-center gap-2 text-sm">
          <Checkbox checked={isCustom} onCheckedChange={(checked) => setIsCustom(checked)} disabled={isPending} />
          このレースで個別に指定する
        </label>

        {isCustom ? (
          <BetTypeCheckboxes
            selected={selected}
            onToggle={toggleType}
            supportBetEnabled={supportBetEnabled}
            onSupportBetEnabledChange={setSupportBetEnabled}
            disabled={isPending}
          />
        ) : (
          <p className="text-text-sub text-sm">
            イベントの設定に従います。現在のイベント設定: <span className="font-semibold">{eventDefaultLabel}</span>
          </p>
        )}

        <Button onClick={handleSave} disabled={isPending} className="w-full">
          {isPending ? '更新中...' : '保存する'}
        </Button>
      </div>
    </Card>
  );
}
