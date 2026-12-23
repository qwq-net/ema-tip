'use client';

import type { BetType } from '@/entities/bet';
import { BET_TYPE_LABELS, BET_TYPES, getValidBetCombinations } from '@/entities/bet';
import { useRaceOdds as useRaceOddsData } from '@/features/betting';
import { placeBets } from '@/features/betting/actions';
import { useBetSelections } from '@/features/betting/hooks/use-bet-selections';
import { usePurchaseRequestId } from '@/features/betting/hooks/use-purchase-request-id';
import { formatRemainingTime, useRaceTimer } from '@/features/betting/hooks/use-race-timer';
import type { getRaceOdds } from '@/features/betting/logic/odds';
import { getBetTypeColumnLabels } from '@/features/betting/model/bet-types';
import {
  isPurchaseTypeAllowed,
  PURCHASE_TYPE_LABELS,
  PURCHASE_TYPE_ORDER,
  type PurchaseType,
  toBetTypes,
} from '@/features/betting/model/purchase-types';
import { BetHelpDialog } from '@/features/betting/ui/bet-help-dialog';
import { BetSummaryFooter } from '@/features/betting/ui/bet-summary-footer';
import { BetTypeSelector } from '@/features/betting/ui/bet-type-selector';
import { GuaranteedOddsDialog } from '@/features/betting/ui/guaranteed-odds-dialog';
import { medalRankClass } from '@/shared/constants/rank-medal';
import { toast } from '@/shared/lib/toast';
import { Alert, Badge, Checkbox, ConfirmDialog, EmptyState, LiveStatusPill, TableShell } from '@/shared/ui';
import { BracketBadge } from '@/shared/ui/bracket-badge';
import { FormattedDate } from '@/shared/ui/formatted-date';
import { cn } from '@/shared/utils/cn';
import { getGenderAge } from '@/shared/utils/gender';
import { AlertCircle, CircleHelp, Clock, Info, Lock } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useRef, useState, useTransition } from 'react';

interface Entry {
  id: string;
  bracketNumber: number | null;
  horseNumber: number | null;
  horseName: string;
  horseGender: string;
  horseAge: number | null;
  status: string;
}

// 出馬表の行。馬番が確定していない出走馬は行にしないため horseNumber が必ず入る
type NumberedEntry = Entry & { horseNumber: number };

type OddsDelta = 'up' | 'down';

// 単勝オッズの1セル。文字色は通常のまま、SSE 更新で値が変化したときだけ
// 上昇は緑、下降は赤から本来の文字色へ減衰点灯する。
// version を key にして更新イベントごとにアニメーションを最初から再生する
function OddsValue({ value, delta, version }: { value: string; delta?: OddsDelta | undefined; version: number }) {
  return (
    <span key={version} className={cn(delta === 'up' && 'animate-odds-up', delta === 'down' && 'animate-odds-down')}>
      {value}
    </span>
  );
}

// 人気順の表示。賭け金額由来の順位で、未購入の馬と取消馬は「-」を表示する。
// 1〜3人気はランキングと共通の金銀銅チップで強調し、4人気以下は素のテキストで出す
function Popularity({ rank, isScratched }: { rank?: number | undefined; isScratched: boolean }) {
  if (isScratched || rank === undefined) return <span>-</span>;
  const medalClass = medalRankClass(rank);
  if (!medalClass) return <span>{rank}人気</span>;
  return <span className={cn('rounded-chip px-1.5 py-0.5 text-xs font-semibold', medalClass)}>{rank}人気</span>;
}

// 複勝オッズの表示文字列。値は「最小-最大」の幅表示で、幅がなければ単一値を出す。
// 未購入の馬と取消馬は単勝オッズと同じ「-.-」「-」の表記に合わせる
function formatPlaceOdds(range: { min: number; max: number } | undefined, isScratched: boolean): string {
  if (isScratched) return '-';
  if (!range) return '-.-';
  return range.min === range.max ? range.min.toFixed(1) : `${range.min.toFixed(1)}-${range.max.toFixed(1)}`;
}

function isScratchedEntry(entry: Entry): boolean {
  return entry.status === 'SCRATCHED' || entry.status === 'EXCLUDED';
}

/**
 * 出馬表の行の見た目。取消と除外の馬は打ち消し線と赤い地で沈める。
 * 狭い画面では見出しを画面上端へ留めるため、枠線を共有する表だと Safari で行の線が描かれない。
 * 表の側で枠線の共有をやめ、線はセルごとに引く。
 */
function entryRowClass(entry: Entry): string {
  return cn(
    'border-b border-gray-300 last:border-0 max-sm:*:border-b max-sm:*:border-gray-300 max-sm:last:*:border-0',
    isScratchedEntry(entry) ? 'text-text-sub bg-red-50/50 line-through' : 'transition-colors hover:bg-gray-50'
  );
}

/**
 * 狭い画面で馬名の下に置く 2 段目。性齢・オッズ・人気を「牡5 単5.0 複1.5-1.6 3人気」の形で並べる。
 * 列見出しを持たないので、オッズの値に「単」「複」を付けて単独で読めるようにする。
 * まだ買われていない馬の値は出さず、行をまたいで見比べられるように幅だけ残す。
 * 高さも固定し、オッズが付いた瞬間に下の行が動かないようにする。
 */
function HorseSummaryLine({
  horseNumber,
  genderAge,
  odds,
  delta,
  version,
  showPlaceOdds,
}: {
  horseNumber: number;
  genderAge: string;
  odds: ReturnType<typeof useRaceOddsData>['odds'];
  delta: OddsDelta | undefined;
  version: number;
  showPlaceOdds: boolean;
}) {
  const key = String(horseNumber);
  const winOdds = odds?.winOdds?.[key];
  const placeOdds = odds?.placeOdds?.[key];
  const popularity = odds?.winPopularity?.[key];

  return (
    <span className="mt-0.5 flex min-h-6 flex-wrap items-center gap-x-1.5 whitespace-nowrap tabular-nums sm:hidden">
      <Badge variant="gender" label={genderAge} className="min-w-7 justify-center px-0.5 py-0 text-xs font-semibold" />
      <span className="min-w-13">
        {winOdds !== undefined && (
          <>
            <span className="text-text-sub font-normal">単</span>
            <OddsValue value={winOdds.toFixed(1)} delta={delta} version={version} />
          </>
        )}
      </span>
      {showPlaceOdds && (
        <span className="min-w-20">
          {placeOdds && (
            <>
              <span className="text-text-sub font-normal">複</span>
              {formatPlaceOdds(placeOdds, false)}
            </>
          )}
        </span>
      )}
      {popularity !== undefined && (
        <span className="font-normal">
          <Popularity rank={popularity} isScratched={false} />
        </span>
      )}
    </span>
  );
}

/**
 * 馬番・馬名・性齢・オッズ・人気のセル。枠連とそれ以外の出馬表で共有する。
 * 狭い画面では性齢から人気までの列を畳み、馬名の下の 2 段目へ並べる。横スクロールなしで選択列まで見せるため。
 * showPlaceOdds は 2 段目に複勝オッズも出すかどうかで、列の側には影響しない。
 */
function HorseCells({
  entry,
  odds,
  delta,
  version,
  showPlaceOdds,
}: {
  entry: NumberedEntry;
  odds: ReturnType<typeof useRaceOddsData>['odds'];
  delta: OddsDelta | undefined;
  version: number;
  showPlaceOdds: boolean;
}) {
  const key = String(entry.horseNumber);
  const isScratched = isScratchedEntry(entry);
  const genderAge = getGenderAge(entry.horseGender, entry.horseAge);
  const winOdds = isScratched ? (
    '-'
  ) : (
    <OddsValue value={odds?.winOdds?.[key]?.toFixed(1) ?? '-.-'} delta={delta} version={version} />
  );
  const placeOdds = formatPlaceOdds(odds?.placeOdds?.[key], isScratched);
  const popularity = <Popularity rank={odds?.winPopularity?.[key]} isScratched={isScratched} />;

  return (
    <>
      <td className="px-1 py-2 text-center text-sm font-semibold sm:px-2">{entry.horseNumber}</td>
      <td className="w-full px-1 py-2 text-sm font-semibold sm:w-auto sm:px-2">
        {entry.horseName}
        {isScratched && (
          <span className="rounded-chip ml-1.5 inline-flex items-center bg-red-100 px-1.5 py-0.5 text-sm font-semibold text-red-600 no-underline">
            取消
          </span>
        )}
        {!isScratched && (
          <HorseSummaryLine
            horseNumber={entry.horseNumber}
            genderAge={genderAge}
            odds={odds}
            delta={delta}
            version={version}
            showPlaceOdds={showPlaceOdds}
          />
        )}
      </td>
      <td className="hidden px-2 py-2 text-center sm:table-cell">
        <Badge variant="gender" label={genderAge} />
      </td>
      <td className="hidden px-2 py-2 text-center text-sm font-semibold tabular-nums sm:table-cell">{winOdds}</td>
      <td className="hidden px-2 py-2 text-center text-sm font-semibold whitespace-nowrap tabular-nums sm:table-cell">
        {placeOdds}
      </td>
      <td className="hidden px-2 py-2 text-center text-sm font-semibold whitespace-nowrap tabular-nums sm:table-cell">
        {popularity}
      </td>
    </>
  );
}

/** 選択列の見出し。狭い画面では列幅を抑えるため末尾の「候補」を省く。 */
function SelectionHeading({ label }: { label: string }) {
  const shortLabel = label.replace(/候補$/, '');
  return (
    <>
      {shortLabel}
      {shortLabel !== label && <span className="hidden sm:inline">候補</span>}
    </>
  );
}

/**
 * 出馬表の 1 行ぶんの選択欄を、見出しの数だけ並べる。
 * 狭い画面では指で押しやすいように、セル全体を押せる範囲にする。
 * value は選ぶ番号で、枠連では枠番、それ以外では馬番。枠連では同じ枠の行をまとめた 1 セルになるため rowSpan を渡す。
 * チェックの状態は列ごとの選択集合が持ち、切り替えは onToggle へ委ねる。
 */
function SelectionCells({
  columnLabels,
  selections,
  value,
  targetLabel,
  disabled,
  rowSpan,
  onToggle,
}: {
  columnLabels: string[];
  selections: Set<number>[];
  value: number;
  /** 読み上げに使う選択対象の名前。 */
  targetLabel: string;
  disabled: boolean;
  rowSpan?: number;
  onToggle: (columnIndex: number, value: number) => void;
}) {
  return (
    <>
      {columnLabels.map((label, colIdx) => (
        <td key={colIdx} className="p-0 text-center align-middle sm:px-2 sm:py-2" rowSpan={rowSpan}>
          <label className="flex min-h-14 min-w-10 items-center justify-center sm:contents">
            <Checkbox
              checked={selections[colIdx]?.has(value) ?? false}
              onCheckedChange={() => onToggle(colIdx, value)}
              disabled={disabled}
              aria-label={`${label} に${targetLabel}を選択`}
              className="data-[state=checked]:border-primary data-[state=checked]:bg-primary h-6 w-6 sm:h-5 sm:w-5"
            />
          </label>
        </td>
      ))}
    </>
  );
}

// 人気列ヘッダの説明ツールチップ。ホバーとフォーカスで開き、離れるか Escape で閉じる。
// タッチ端末はホバーもフォーカス外れも起きないため、タップだけは開閉の切り替えにする。
// ヘッダは横スクロールコンテナの最上段にあり、絶対配置で上へ出すと上端で切れるため、
// 開いた時点のボタン位置を基準に fixed でアイコンの上へ表示する
function PopularityHelp() {
  const [position, setPosition] = useState<{ top: number; left: number } | null>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);

  const open = () => {
    const rect = buttonRef.current?.getBoundingClientRect();
    if (rect) setPosition({ top: rect.top - 6, left: rect.left + rect.width / 2 });
  };
  const close = () => setPosition(null);

  return (
    <span className="inline-flex">
      <button
        ref={buttonRef}
        type="button"
        aria-label="人気の説明"
        aria-expanded={position !== null}
        onPointerDown={(e) => {
          if (e.pointerType === 'touch' && position) close();
        }}
        onClick={open}
        onMouseEnter={open}
        onMouseLeave={close}
        onFocus={open}
        onBlur={close}
        onKeyDown={(e) => e.key === 'Escape' && close()}
        className="text-text-sub hover:text-text-main -my-1 inline-flex items-center justify-center p-1"
      >
        <CircleHelp className="h-5 w-5" />
      </button>
      {position && (
        <span
          role="tooltip"
          style={{ top: position.top, left: position.left }}
          className="rounded-control fixed z-50 w-56 -translate-x-1/2 -translate-y-full bg-gray-900 px-3 py-2 text-left text-sm font-normal whitespace-normal text-white shadow-lg"
        >
          人気は単勝の賭け金額が多い順です。同額のときは購入件数が多い馬が上位になります。それも同じなら馬番が小さい馬が上位です。
        </span>
      )}
    </span>
  );
}

interface OddsStatusProps {
  fixedOddsMode: boolean;
  updatedAt: Date | string | null | undefined;
  oddsVersion: number;
}

/**
 * 出馬表のすぐ上に置くオッズの状態表示。固定オッズのレースでは Netkeiba 由来である旨を、
 * 変動オッズでは最終更新時刻を出す。まだ 1 件も購入がなければ何も出さない。
 */
function OddsStatus({ fixedOddsMode, updatedAt, oddsVersion }: OddsStatusProps) {
  if (fixedOddsMode) {
    return (
      <span className="text-primary flex items-center gap-1 text-sm font-semibold">
        <Lock className="h-3.5 w-3.5" />
        Netkeibaオッズ（固定）
      </span>
    );
  }

  if (!updatedAt) return null;

  return (
    // key と点灯クラスで SSE 更新のたびにブランド緑からグレーへ減衰再生する。初期表示では点灯しない
    <span key={oddsVersion} className={cn('text-text-sub text-sm', oddsVersion > 0 && 'animate-stamp-flash')}>
      オッズ最終更新:{' '}
      <FormattedDate date={updatedAt} options={{ hour: '2-digit', minute: '2-digit', second: '2-digit' }} />
    </span>
  );
}

/**
 * まだ 1 件も購入がなく、変動オッズが立っていないことの案内。
 * 固定オッズのレースでは Netkeiba の値が最初から入るため何も出さない。
 */
function OddsPendingAlert({
  fixedOddsMode,
  odds,
}: {
  fixedOddsMode: boolean;
  odds: { updatedAt?: Date | string | null } | null | undefined;
}) {
  if (fixedOddsMode || odds?.updatedAt) return null;
  return (
    <Alert variant="info" icon={Info}>
      まだ購入がないため、オッズは確定していません。的中したときの倍率は保証オッズが下限になります。
    </Alert>
  );
}

// 購入確定前のバリデーション。エラーメッセージを返し、問題なければ null を返す。
function validateBetSubmission(betCount: number, amount: number, totalAmount: number, balance: number): string | null {
  if (betCount === 0) {
    return '馬を選択してください';
  }

  if (amount < 100) {
    return '100円以上で入力してください';
  }

  if (totalAmount > balance) {
    return '残高が不足しています';
  }

  return null;
}

/** 確認画面に出す点数。応援は何を買うのかが伝わるように、単勝と複勝の点数を分けて書く。 */
function describeBetCount(betType: PurchaseType, betCount: number): string {
  const recordedBetTypes = toBetTypes(betType);
  if (recordedBetTypes.length === 1) return `${betCount}点`;
  return recordedBetTypes.map((type) => `${BET_TYPE_LABELS[type]}${betCount / recordedBetTypes.length}点`).join('・');
}

interface BetTableProps {
  raceId: string;
  walletId: string;
  balance: number;
  entries: Entry[];
  initialStatus: string;
  closingAt: string | null;
  initialOdds: Awaited<ReturnType<typeof getRaceOdds>>;
  fixedOddsMode?: boolean;
  guaranteedOdds?: Record<string, number> | null;
  // null は全種別購入可
  allowedBetTypes: BetType[] | null;
}

export function BetTable({
  raceId,
  walletId,
  balance,
  entries,
  initialStatus,
  closingAt,
  initialOdds,
  fixedOddsMode = false,
  guaranteedOdds,
  allowedBetTypes,
}: BetTableProps) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [showBetConfirm, setShowBetConfirm] = useState(false);
  const { requestIdFor, settle } = usePurchaseRequestId();

  const { isClosed, setIsClosed, remainingMs, setClosingAt } = useRaceTimer({
    initialStatus,
    closingAt,
  });

  const { odds, oddsDeltas, oddsVersion, connectionStatus } = useRaceOddsData(raceId, initialOdds, fixedOddsMode, {
    onRaceBroadcast: () => router.push(`/races/${raceId}/standby`),
    onRaceClosed: () => setIsClosed(true),
    onRaceReopened: (newClosingAt) => {
      setIsClosed(false);
      setClosingAt(newClosingAt);
    },
    onRaceTimerSet: (newClosingAt) => setClosingAt(newClosingAt),
  });

  const {
    betType,
    selections,
    amount,
    setAmount,
    betCount,
    totalAmount,
    columnCount,
    bracketHorseCount,
    selectionsArray,
    boxMode,
    handleBoxModeChange,
    handleBetTypeChange,
    handleCheckboxChange,
    resetSelections,
  } = useBetSelections({ entries, allowedBetTypes });

  const columnLabels = getBetTypeColumnLabels(betType);

  // ボックス中は選択列を1本へ畳む。全列が同期するため複数列を見せる意味がなく、
  // 「着順候補の列に同じチェック」という順不同のボックスとズレた見た目も避ける
  const isBoxView = boxMode && columnCount > 1;
  const displayColumnLabels = isBoxView ? ['ボックス'] : columnLabels;

  // 締切後と送信中は選択列を触れなくする
  const isSelectionLocked = isClosed || isPending;

  const handleSubmitRequest = () => {
    const error = validateBetSubmission(betCount, amount, totalAmount, balance);
    if (error) {
      toast.error(error);
      return;
    }
    setShowBetConfirm(true);
  };

  const handleSubmit = async () => {
    const purchase = {
      raceId,
      walletId,
      betType,
      combinations: getValidBetCombinations(selectionsArray, toBetTypes(betType)[0], bracketHorseCount),
      amountPerBet: amount,
    };

    try {
      const result = await placeBets({ requestId: requestIdFor(JSON.stringify(purchase)), ...purchase });
      settle();
      if (!result.success) {
        toast.error(result.error);
        return;
      }
      toast.success(
        result.data.isDuplicate
          ? '先ほどの購入は完了していました'
          : `${totalAmount.toLocaleString('ja-JP')}円分の馬券を購入しました`
      );
      resetSelections();
      // 画面反映が終わるまで isPending でフォームを無効化したいので、refresh のみ transition に載せる
      startTransition(() => {
        router.refresh();
      });
    } catch {
      // サーバーで購入が済んだ後に応答だけが途切れた場合もここへ来る
      toast.error('購入の結果を確認できませんでした。もう一度押しても二重には購入されません');
    }
  };

  const isBracketType = betType === BET_TYPES.BRACKET_QUINELLA;

  // 狭い画面の 2 段目に複勝オッズまで並べられるのは、選択列が 1 本の単勝・複勝・応援だけ
  const showPlaceOdds = columnCount === 1;

  // 馬番の無い出走馬は選択も購入もできないため行にしない。
  // 枠連は枠番で選ぶので、useBetSelections 側の選択候補の条件とは一致しない
  const rows = entries.filter((entry): entry is NumberedEntry => entry.horseNumber !== null);

  const bracketGroups = isBracketType
    ? rows.reduce<Record<number, NumberedEntry[]>>((acc, entry) => {
        const bracket = entry.bracketNumber;
        // 枠番未設定の馬は枠連の対象外
        if (bracket === null) {
          return acc;
        }
        const group = (acc[bracket] ??= []);
        group.push(entry);
        return acc;
      }, {})
    : {};

  if (rows.length === 0) {
    return (
      <div className="space-y-6">
        <LiveStatusPill status={connectionStatus} fixed />
        <EmptyState
          icon={AlertCircle}
          title="出走馬が登録されていません"
          description="出走馬のデータが登録されるまでお待ちください。"
        />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <LiveStatusPill status={connectionStatus} fixed />
      {isClosed && (
        <Alert variant="error" icon={AlertCircle}>
          このレースは受付を終了しました
        </Alert>
      )}
      {!isClosed && remainingMs !== null && (
        <Alert variant="warning" icon={Clock} role="timer" className="tabular-nums">
          {/* 残り秒はサーバーの描画時と端末の表示時でずれる。不一致のまま扱うと画面全体が作り直されるため、
              ここだけ許容する。表示は次の 1 秒で端末の時刻に合う */}
          <span suppressHydrationWarning>締切まで残り {formatRemainingTime(remainingMs)}</span>
        </Alert>
      )}
      <OddsPendingAlert fixedOddsMode={fixedOddsMode} odds={odds} />
      {allowedBetTypes && (
        <div className="rounded-control bg-primary/5 text-primary ring-primary/10 flex items-center gap-2 p-3 text-sm font-semibold ring-1">
          <Info className="h-4 w-4 shrink-0" />
          このレースで購入できるのは{' '}
          {PURCHASE_TYPE_ORDER.filter((t) => isPurchaseTypeAllowed(t, allowedBetTypes))
            .map((t) => PURCHASE_TYPE_LABELS[t])
            .join('・')}{' '}
          です
        </div>
      )}
      <div className="space-y-4">
        <div className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
          <BetTypeSelector betType={betType} onBetTypeChange={handleBetTypeChange} allowedBetTypes={allowedBetTypes} />
          <div className="flex shrink-0 items-center justify-end gap-2">
            <BetHelpDialog purchaseType={betType} />
            {!fixedOddsMode && <GuaranteedOddsDialog guaranteedOdds={guaranteedOdds} />}
          </div>
        </div>
        <div className="space-y-2">
          <div className="flex items-center justify-between gap-2">
            <OddsStatus fixedOddsMode={fixedOddsMode} updatedAt={odds?.updatedAt} oddsVersion={oddsVersion} />
            {/* 単勝・複勝・応援では無効化して見せたままにする。券種切替のたびに消すと行の高さが変わり
            レイアウトシフトが起きるため、券種セレクタの許可外表示と同じく非表示にはしない */}
            <div
              role="group"
              aria-label="買い方"
              className="ml-auto flex shrink-0 gap-0.5 rounded-full bg-gray-100 p-0.5"
            >
              {(
                [
                  { label: '通常', value: false },
                  { label: 'ボックス', value: true },
                ] as const
              ).map(({ label, value }) => (
                <button
                  key={label}
                  type="button"
                  aria-pressed={isBoxView === value}
                  disabled={isClosed || isPending || columnCount < 2}
                  onClick={() => handleBoxModeChange(value)}
                  className={cn(
                    // 見た目を低く保ったまま指で押せるように、狭い画面では押せる範囲だけを上下へ広げる
                    'relative rounded-full px-2.5 py-1 text-sm font-semibold transition-colors disabled:opacity-50 max-sm:after:absolute max-sm:after:inset-x-0 max-sm:after:-inset-y-2 sm:py-0.5',
                    isBoxView === value ? 'bg-primary text-white' : 'text-text-sub enabled:hover:text-text-main'
                  )}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>
          {/* 騎手は意図的に表示しない。ゲーム内の予想への影響が薄く、レース登録の運用負担を増やさないため */}
          <TableShell
            className="text-left text-sm max-sm:border-separate max-sm:border-spacing-0 sm:min-w-max"
            fitsNarrowScreen
          >
            <thead className="bg-gray-50 max-sm:sticky max-sm:top-16 max-sm:z-10">
              <tr className="border-b border-gray-200 max-sm:*:border-b max-sm:*:border-gray-200">
                <th className="px-1 py-2 text-center text-sm font-semibold whitespace-nowrap sm:px-2">
                  枠<span className="hidden sm:inline">番</span>
                </th>
                <th className="px-1 py-2 text-center text-sm font-semibold whitespace-nowrap sm:px-2">
                  <span className="hidden sm:inline">馬</span>番
                </th>
                <th className="px-1 py-2 text-sm font-semibold whitespace-nowrap sm:px-2">馬名</th>
                <th className="hidden px-2 py-2 text-center text-sm font-semibold whitespace-nowrap sm:table-cell">
                  性齢
                </th>
                <th className="hidden px-2 py-2 text-center text-sm font-semibold whitespace-nowrap sm:table-cell">
                  単勝オッズ
                </th>
                <th className="hidden px-2 py-2 text-center text-sm font-semibold whitespace-nowrap sm:table-cell">
                  複勝オッズ
                </th>
                <th className="hidden px-2 py-2 text-center text-sm font-semibold whitespace-nowrap sm:table-cell">
                  <span className="inline-flex items-center gap-0.5">
                    人気
                    <PopularityHelp />
                  </span>
                </th>
                {displayColumnLabels.map((label, i) => (
                  <th key={i} className="px-0.5 py-2 text-center text-sm font-semibold whitespace-nowrap sm:px-2">
                    <SelectionHeading label={label} />
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {isBracketType
                ? Object.entries(bracketGroups).map(([bracket, bracketEntries]) =>
                    bracketEntries.map((entry, idx) => (
                      <tr key={entry.id} className={entryRowClass(entry)}>
                        {idx === 0 && (
                          <td className="px-1 text-center align-middle sm:px-2" rowSpan={bracketEntries.length}>
                            <BracketBadge bracketNumber={Number(bracket)} />
                          </td>
                        )}
                        <HorseCells
                          entry={entry}
                          odds={odds}
                          delta={oddsDeltas[String(entry.horseNumber)]}
                          version={oddsVersion}
                          showPlaceOdds={showPlaceOdds}
                        />
                        {idx === 0 && (
                          <SelectionCells
                            columnLabels={displayColumnLabels}
                            selections={selections}
                            value={Number(bracket)}
                            targetLabel={`枠${bracket}`}
                            disabled={isSelectionLocked}
                            rowSpan={bracketEntries.length}
                            onToggle={handleCheckboxChange}
                          />
                        )}
                      </tr>
                    ))
                  )
                : rows.map((entry) => (
                    <tr key={entry.id} className={entryRowClass(entry)}>
                      <td className="px-1 py-2 text-center sm:px-2">
                        <BracketBadge bracketNumber={entry.bracketNumber} />
                      </td>
                      <HorseCells
                        entry={entry}
                        odds={odds}
                        delta={oddsDeltas[String(entry.horseNumber)]}
                        version={oddsVersion}
                        showPlaceOdds={showPlaceOdds}
                      />
                      <SelectionCells
                        columnLabels={displayColumnLabels}
                        selections={selections}
                        value={entry.horseNumber}
                        targetLabel={`${entry.horseName}(${entry.horseNumber}番)`}
                        disabled={isSelectionLocked || isScratchedEntry(entry)}
                        onToggle={handleCheckboxChange}
                      />
                    </tr>
                  ))}
            </tbody>
          </TableShell>
        </div>
      </div>
      <BetSummaryFooter
        betCount={betCount}
        totalAmount={totalAmount}
        amount={amount}
        balance={balance}
        isClosed={isClosed}
        isPending={isPending}
        onAmountChange={setAmount}
        onSubmit={handleSubmitRequest}
      />

      <ConfirmDialog
        open={showBetConfirm}
        onOpenChange={setShowBetConfirm}
        title="馬券を購入しますか？"
        description={
          <>
            {describeBetCount(betType, betCount)}・合計{' '}
            <span className="text-text-main font-semibold">{totalAmount.toLocaleString('ja-JP')}円</span> を購入します。
          </>
        }
        confirmLabel="購入する"
        confirmVariant="primary"
        onConfirm={handleSubmit}
      />
    </div>
  );
}
