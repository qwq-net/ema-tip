'use client';

import {
  PURCHASE_TYPE_DESCRIPTIONS,
  PURCHASE_TYPE_LABELS,
  PURCHASE_TYPE_ORDER,
} from '@/features/betting/model/purchase-types';
import { Button, Dialog, DialogContent, DialogDescription, DialogTitle, DialogTrigger } from '@/shared/ui';
import { CircleHelp } from 'lucide-react';

interface HelpItem {
  label: string;
  description: string;
}

const PURCHASE_TYPE_ITEMS: HelpItem[] = PURCHASE_TYPE_ORDER.map((type) => ({
  label: PURCHASE_TYPE_LABELS[type],
  description: PURCHASE_TYPE_DESCRIPTIONS[type],
}));

const SELECTION_MODE_ITEMS: HelpItem[] = [
  { label: '通常', description: '1着・2着などの欄ごとに馬を選んで買います' },
  {
    label: 'ボックス',
    description: '選んだ馬の組み合わせをすべて買います',
  },
];

function HelpList({ items }: { items: HelpItem[] }) {
  return (
    <dl className="space-y-2.5 text-sm">
      {items.map(({ label, description }) => (
        <div key={label} className="flex gap-2">
          <dt className="text-text-main w-16 shrink-0 font-semibold whitespace-nowrap">{label}</dt>
          <dd className="text-text-sub">{description}</dd>
        </div>
      ))}
    </dl>
  );
}

/** 券種ごとの当て方と、通常・ボックスの違いをまとめて見せるボタンとモーダル。投票画面には説明文を直接置かず、ここへ集める。 */
export function BetHelpDialog() {
  return (
    <Dialog>
      <DialogTrigger asChild>
        <Button variant="outline" size="sm" className="gap-1.5 whitespace-nowrap">
          <CircleHelp className="text-turf-600 h-4 w-4" />
          買い方ヘルプ
        </Button>
      </DialogTrigger>
      <DialogContent>
        <DialogTitle className="flex items-center gap-2">
          <CircleHelp className="text-turf-600 h-5 w-5" />
          買い方ヘルプ
        </DialogTitle>
        <DialogDescription className="sr-only">券種ごとの当て方と、通常・ボックスの違い</DialogDescription>
        <HelpList items={PURCHASE_TYPE_ITEMS} />
        <div className="border-t border-gray-200 pt-4">
          <HelpList items={SELECTION_MODE_ITEMS} />
        </div>
      </DialogContent>
    </Dialog>
  );
}
