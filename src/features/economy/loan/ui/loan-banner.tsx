'use client';

import { isEligibleForLoan } from '@/entities/wallet';
import { toast } from '@/shared/lib/toast';
import { ConfirmDialog } from '@/shared/ui';
import { ChevronRight, HandCoins } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { borrowLoan } from '../actions';

interface LoanBannerProps {
  eventId: string;
  balance: number;
  distributeAmount: number;
  loanAmount: number;
  hasLoaned: boolean;
  /** イベント設定の借入機能フラグ。false なら何も描画しない。 */
  loanEnabled: boolean;
  /** 発生条件。残高が配布額のこの割合以下で対象になる。0〜100。 */
  loanThresholdPercent: number;
}

/**
 * 残高が少ないユーザーにだけ現れる特別融資の案内バナー。押すと条件つきの確認モーダルを開き、
 * 確定で借入して残高へ即時反映する。対象外のユーザーと借入済み・借入完了後は何も描画しない。
 */
export function LoanBanner({
  eventId,
  balance,
  distributeAmount,
  loanAmount,
  hasLoaned,
  loanEnabled,
  loanThresholdPercent,
}: LoanBannerProps) {
  const router = useRouter();
  const [completed, setCompleted] = useState(false);

  const shouldShow =
    loanEnabled && isEligibleForLoan(balance, distributeAmount, hasLoaned, loanThresholdPercent) && !completed;

  if (!shouldShow) return null;

  const handleBorrow = async () => {
    try {
      const result = await borrowLoan(eventId);
      if (!result.success) {
        toast.error(result.error);
        return;
      }
    } catch (error) {
      toast.error('融資の処理に失敗しました');
      throw error;
    }
    toast.success(`${loanAmount.toLocaleString('ja-JP')}円を借り入れました`);
    setCompleted(true);
    router.refresh();
  };

  return (
    <ConfirmDialog
      trigger={
        <button
          type="button"
          className="rounded-surface block w-full bg-amber-400 px-3 py-4 text-left text-orange-950 transition-opacity hover:opacity-90 sm:px-4"
        >
          <span className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 sm:flex-nowrap">
            <span className="min-w-0">
              <span className="flex items-center gap-2 text-sm font-semibold sm:text-lg">
                <span className="rounded-chip shrink-0 bg-white px-2 py-0.5 text-sm text-orange-700">特別提案</span>
                資金が少し不足していませんか？
              </span>
              <span className="mt-1 block text-sm">
                <span className="font-semibold tabular-nums">{loanAmount.toLocaleString('ja-JP')}円</span>{' '}
                の特別融資をご用意しています。
              </span>
            </span>
            <span className="ml-auto flex shrink-0 items-center gap-1 rounded-full bg-white px-3 py-1.5 text-sm font-semibold text-orange-700">
              詳しく見る
              <ChevronRight className="h-4 w-4" />
            </span>
          </span>
        </button>
      }
      icon={
        <span className="mb-3 flex h-12 w-12 items-center justify-center rounded-full bg-amber-100 text-amber-700">
          <HandCoins className="h-6 w-6" />
        </span>
      }
      title="大逆転は、最終コーナーの向こう"
      description={
        <>
          直線一気の追い込みは、いつも後方から生まれます。いま最下位でも、ゴール板の前で笑うのはあなたかもしれません。馬たちはまだ、走り終えていません。
          <span className="rounded-control mt-4 block border border-gray-200 bg-gray-50 px-4 py-3 text-left">
            <span className="text-text-main block text-center text-sm font-semibold tracking-[0.35em]">借用証</span>
            <span className="mt-2 flex justify-between border-b border-dashed border-gray-200 pb-1.5 text-sm">
              <span className="text-text-sub">軍資金</span>
              <span className="text-text-main font-semibold tabular-nums">{loanAmount.toLocaleString('ja-JP')}円</span>
            </span>
            <span className="flex justify-between border-b border-dashed border-gray-200 py-1.5 text-sm">
              <span className="text-text-sub">利息</span>
              <span className="text-text-main font-semibold">なし</span>
            </span>
            <span className="flex justify-between border-b border-dashed border-gray-200 py-1.5 text-sm">
              <span className="text-text-sub">借入回数</span>
              <span className="text-text-main font-semibold">イベントにつき1回まで</span>
            </span>
            <span className="flex justify-between pt-1.5 text-sm">
              <span className="text-text-sub">備考</span>
              <span className="text-text-main font-semibold">次の的中で全部返る計算です</span>
            </span>
          </span>
        </>
      }
      confirmLabel={`${loanAmount.toLocaleString('ja-JP')}円で最終直線へ`}
      confirmVariant="primary"
      onConfirm={handleBorrow}
    />
  );
}
