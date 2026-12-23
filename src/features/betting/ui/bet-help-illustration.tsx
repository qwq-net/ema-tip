import { BET_TYPE_LABELS, BET_TYPES, type BetType, type Finisher, getWinningCombinations } from '@/entities/bet';
import { type PurchaseType, SUPPORT_PURCHASE, toBetTypes } from '@/features/betting/model/purchase-types';
import { BetHelpHorse, type HorsePlacement } from '@/features/betting/ui/bet-help-horse';
import { getBracketColor } from '@/shared/utils/bracket';
import { cn } from '@/shared/utils/cn';
import { Fragment } from 'react';

// 全部の買い方で同じレース結果を使い、当たりの違いだけが変わって見えるようにする。
// 16 頭立ての馬番と枠番の組で、枠連を枠番で当てることが伝わるように両者が違う番号の馬を選んでいる
const FINISHERS = [
  { horseNumber: 5, bracketNumber: 3 },
  { horseNumber: 10, bracketNumber: 5 },
  { horseNumber: 15, bracketNumber: 8 },
] as const satisfies readonly Finisher[];

interface Scene {
  /** 当たりに関わる馬の位置。1着から順に並べる。 */
  runners: HorsePlacement[];
  /** 影絵にする、ほかの馬の位置。奥の馬から順に並べる。 */
  others: HorsePlacement[];
  goalX: number;
}

const SINGLE_SCENE: Scene = {
  runners: [{ x: 20, y: 51, scale: 1.04 }],
  others: [
    { x: 178, y: 39, scale: 0.7 },
    { x: 276, y: 45, scale: 0.74 },
    { x: 212, y: 74, scale: 0.8 },
  ],
  goalX: 166,
};

const PAIR_SCENE: Scene = {
  runners: [
    { x: 6, y: 61, scale: 0.92 },
    { x: 112, y: 49, scale: 0.9 },
  ],
  others: [
    { x: 254, y: 39, scale: 0.7 },
    { x: 238, y: 75, scale: 0.78 },
  ],
  goalX: 232,
};

const TRIO_SCENE: Scene = {
  runners: [
    { x: 4, y: 66, scale: 0.8 },
    { x: 94, y: 51, scale: 0.8 },
    { x: 212, y: 68, scale: 0.8 },
  ],
  others: [{ x: 280, y: 38, scale: 0.66 }],
  goalX: 200,
};

// 応援は複勝と同じ並びで見せる。3着の札が長いため、ゴールの柱と奥の馬に重ならないよう右へ寄せる
const SUPPORT_SCENE: Scene = {
  runners: [
    { x: 4, y: 66, scale: 0.8 },
    { x: 94, y: 51, scale: 0.8 },
    { x: 217, y: 68, scale: 0.8 },
  ],
  others: [{ x: 294, y: 38, scale: 0.66 }],
  goalX: 200,
};

const SCENES = {
  [BET_TYPES.WIN]: SINGLE_SCENE,
  [BET_TYPES.PLACE]: TRIO_SCENE,
  [SUPPORT_PURCHASE]: SUPPORT_SCENE,
  [BET_TYPES.BRACKET_QUINELLA]: PAIR_SCENE,
  [BET_TYPES.QUINELLA]: PAIR_SCENE,
  [BET_TYPES.WIDE]: TRIO_SCENE,
  [BET_TYPES.EXACTA]: PAIR_SCENE,
  [BET_TYPES.TRIO]: TRIO_SCENE,
  [BET_TYPES.TRIFECTA]: TRIO_SCENE,
} satisfies Record<PurchaseType, Scene>;

/** 馬の上に出す着順の札。x は札の中心、y は札の上端。 */
function PlaceFlag({ x, y, label }: { x: number; y: number; label: string }) {
  // 半角の数字と空白は全角の半分の幅として数える
  const digitCount = label.replace(/[^\d ]/g, '').length;
  const letterCount = label.replace(/[^A-Z]/g, '').length;
  const width = digitCount * 8 + letterCount * 11 + (label.length - digitCount - letterCount) * 14 + 12;
  return (
    <g className="fill-turf-800">
      <path d={`M${x - 4} ${y + 20.5} L${x} ${y + 27} L${x + 4} ${y + 20.5} Z`} />
      <rect x={x - width / 2} y={y} width={width} height="21" rx="4" />
      <text x={x} y={y + 15.6} textAnchor="middle" fontSize="14" fontWeight="700" className="fill-white">
        {label}
      </text>
    </g>
  );
}

/** コースの背景。空、木立、芝の縞、柵を奥から順に描く。 */
function Course() {
  return (
    <>
      <rect width="320" height="134" className="fill-turf-50" />
      <g className="fill-turf-100">
        <circle cx="-6" cy="58" r="26" />
        <circle cx="30" cy="58" r="20" />
        <circle cx="70" cy="58" r="25" />
        <circle cx="112" cy="58" r="19" />
        <circle cx="150" cy="58" r="24" />
        <circle cx="196" cy="58" r="20" />
        <circle cx="236" cy="58" r="26" />
        <circle cx="280" cy="58" r="21" />
        <circle cx="318" cy="58" r="25" />
      </g>
      <rect y="62" width="320" height="72" className="fill-turf-200" />
      <path d="M0 62 H320 V80 H0 Z M0 98 H320 V116 H0 Z" className="fill-turf-300" />
      <path
        d="M0 50 H320 V54 H0 Z M12 54 h3 v9 h-3 Z M60 54 h3 v9 h-3 Z M108 54 h3 v9 h-3 Z M156 54 h3 v9 h-3 Z M204 54 h3 v9 h-3 Z M252 54 h3 v9 h-3 Z M300 54 h3 v9 h-3 Z"
        className="fill-white"
      />
    </>
  );
}

function Goal({ x }: { x: number }) {
  return (
    <>
      <path d={`M${x - 3} 62 h7 L${x - 9} 134 h-10 Z`} className="fill-white" />
      <rect x={x - 2} y="26" width="4" height="38" className="fill-gray-500" />
      <rect x={x - 25} y="8" width="50" height="21" rx="3" strokeWidth="2" className="stroke-turf-700 fill-white" />
      <text x={x} y="23.2" textAnchor="middle" fontSize="13" fontWeight="700" className="fill-turf-800">
        ゴール
      </text>
    </>
  );
}

/** 当たりの番号を枠の色で示すチップ。枠連は馬番と取り違えないように「枠」まで書く。 */
function NumberChip({ number, isBracket }: { number: number; isBracket: boolean }) {
  const bracketNumber = isBracket
    ? number
    : (FINISHERS.find((finisher) => finisher.horseNumber === number)?.bracketNumber ?? null);
  return (
    <span
      className={cn(
        'rounded-chip inline-flex h-6 min-w-7 items-center justify-center px-1 text-sm font-semibold ring-1 ring-black/5',
        getBracketColor(bracketNumber)
      )}
    >
      {number}
      {isBracket && '枠'}
    </span>
  );
}

/** 1 つの券種の当たりを並べる。当たりが複数あるときは「か」でつなぎ、着順どおりに当てる券種は矢印でつなぐ。 */
function WinningCombinations({ betType }: { betType: BetType }) {
  const isOrdered = betType === BET_TYPES.EXACTA || betType === BET_TYPES.TRIFECTA;
  return (
    <span className="flex items-center gap-1">
      {getWinningCombinations(betType, [...FINISHERS]).map((combination, index) => (
        <Fragment key={combination.join('-')}>
          {index > 0 && <span className="text-text-sub">か</span>}
          <span className="flex items-center gap-0.5">
            {combination.map((number, position) => (
              <Fragment key={number}>
                {position > 0 && <span className="text-text-sub">{isOrdered ? '→' : '-'}</span>}
                <NumberChip number={number} isBracket={betType === BET_TYPES.BRACKET_QUINELLA} />
              </Fragment>
            ))}
          </span>
        </Fragment>
      ))}
    </span>
  );
}

/** 応援の当たり。1着なら単勝と複勝の両方、2着と3着なら複勝だけが当たることを、券種ごとに分けて示す。 */
function SupportWinnings() {
  return (
    <span className="flex items-center gap-3">
      {toBetTypes(SUPPORT_PURCHASE).map((betType) => (
        <span key={betType} className="flex items-center gap-1">
          <span className="text-text-main font-semibold">{BET_TYPE_LABELS[betType]}</span>
          <WinningCombinations betType={betType} />
        </span>
      ))}
    </span>
  );
}

/** 着順の札に書く文言。枠連は当てる対象の枠番を添え、応援は1着でなくても複勝が当たることを伝える。 */
function placeFlagLabel(purchaseType: PurchaseType, place: number, bracketNumber: number): string {
  if (purchaseType === BET_TYPES.BRACKET_QUINELLA) return `${place}着 ${bracketNumber}枠`;
  if (purchaseType === SUPPORT_PURCHASE && place > 1) return `${place}着でもOK`;
  return `${place}着`;
}

/**
 * 買い方ごとの当て方を、同じレースのゴール場面で見せるイラスト。
 * 当たりに関わる馬だけを白い馬で描き、下にその場合の当たりを番号で添える。
 * 当たりは払戻と同じ getWinningCombinations から出すため、判定の仕様とイラストの説明がずれない。
 */
export function BetHelpIllustration({ purchaseType }: { purchaseType: PurchaseType }) {
  const { runners, others, goalX } = SCENES[purchaseType];

  const placed = runners.flatMap((placement, index) => {
    const finisher = FINISHERS[index];
    return finisher ? [{ placement, finisher, place: index + 1 }] : [];
  });
  const results = placed.map(({ finisher, place }) => `${finisher.horseNumber}番が${place}着`).join('、');

  return (
    <figure className="rounded-control overflow-hidden ring-1 ring-gray-200">
      <svg viewBox="0 0 320 134" role="img" aria-label={`${results}でゴールする場面`} className="block w-full">
        <Course />
        <Goal x={goalX} />
        {others.map((placement) => (
          <BetHelpHorse key={placement.x} {...placement} />
        ))}
        {placed.map(({ placement, finisher, place }) => (
          <BetHelpHorse key={place} {...placement} runner={finisher} />
        ))}
        {placed.map(({ placement, finisher, place }) => (
          <PlaceFlag
            key={place}
            x={placement.x + 40.5 * placement.scale}
            y={placement.y - 28}
            label={placeFlagLabel(purchaseType, place, finisher.bracketNumber)}
          />
        ))}
      </svg>
      <figcaption className="flex flex-wrap items-center justify-center gap-x-2 gap-y-1 bg-gray-50 px-2 py-2.5 text-sm">
        <span className="text-text-sub">この場合の当たり</span>
        {purchaseType === SUPPORT_PURCHASE ? <SupportWinnings /> : <WinningCombinations betType={purchaseType} />}
      </figcaption>
    </figure>
  );
}
