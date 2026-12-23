import { BET_TYPE_LABELS, BET_TYPES, type BetType, type Finisher, getWinningCombinations } from '@/entities/bet';
import { type PurchaseType, SUPPORT_PURCHASE, toBetTypes } from '@/features/betting/model/purchase-types';
import { BetHelpHorse, type HorsePlacement } from '@/features/betting/ui/bet-help-horse';
import { getBracketColor } from '@/shared/utils/bracket';
import { cn } from '@/shared/utils/cn';
import { Fragment } from 'react';

// 全部の買い方で同じレース結果を使い、当たりの違いだけが変わって見えるようにする。
// 16 頭立ての馬番と枠番の組。1着より2着の番号を小さくして、順不同なら 4-5、着順どおりなら 5→4 と並びが変わるようにする。
// 枠連で使う1着と2着は、馬番と枠番に同じ数字が出ない馬を選んでいる
const FINISHERS = [
  { horseNumber: 5, bracketNumber: 3 },
  { horseNumber: 4, bracketNumber: 2 },
  { horseNumber: 10, bracketNumber: 5 },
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
    { x: 172, y: 39, scale: 0.7 },
    { x: 288, y: 41, scale: 0.72 },
    { x: 241, y: 74, scale: 0.8 },
  ],
  goalX: 166,
};

const PAIR_SCENE: Scene = {
  runners: [
    { x: 6, y: 61, scale: 0.92 },
    { x: 112, y: 49, scale: 0.9 },
  ],
  others: [
    { x: 288, y: 39, scale: 0.7 },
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
  others: [{ x: 286, y: 38, scale: 0.66 }],
  goalX: 200,
};

const SCENES = {
  [BET_TYPES.WIN]: SINGLE_SCENE,
  [BET_TYPES.PLACE]: TRIO_SCENE,
  [SUPPORT_PURCHASE]: SINGLE_SCENE,
  [BET_TYPES.BRACKET_QUINELLA]: PAIR_SCENE,
  [BET_TYPES.QUINELLA]: PAIR_SCENE,
  [BET_TYPES.WIDE]: TRIO_SCENE,
  [BET_TYPES.EXACTA]: PAIR_SCENE,
  [BET_TYPES.TRIO]: TRIO_SCENE,
  [BET_TYPES.TRIFECTA]: TRIO_SCENE,
} satisfies Record<PurchaseType, Scene>;

/** 札の文字が占める幅。数字と空白は全角の半分ほど、英大文字はその中間の幅として数える。 */
function flagTextWidth(line: string): number {
  const digitCount = line.replace(/[^\d ]/g, '').length;
  const letterCount = line.replace(/[^A-Z]/g, '').length;
  return digitCount * 8 + letterCount * 11 + (line.length - digitCount - letterCount) * 14;
}

/** 馬の上に出す着順の札。x と y は下向きの先端の位置で、行が増えると上へ伸びる。 */
function PlaceFlag({ x, y, lines }: { x: number; y: number; lines: string[] }) {
  const width = Math.max(...lines.map(flagTextWidth)) + 12;
  const height = 4 + lines.length * 17;
  const top = y - 6 - height;
  return (
    <g className="fill-turf-800">
      <path d={`M${x - 4} ${y - 6.5} L${x} ${y} L${x + 4} ${y - 6.5} Z`} />
      <rect x={x - width / 2} y={top} width={width} height={height} rx="4" />
      {lines.map((line, index) => (
        <text
          key={line}
          x={x}
          y={top + 15.6 + index * 17}
          textAnchor="middle"
          fontSize="14"
          fontWeight="700"
          className="fill-white"
        >
          {line}
        </text>
      ))}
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

/** 応援の当たり。1着なら単勝と複勝の両方、2着と3着なら複勝だけが当たることを、着順ごとの行に分けて示す。 */
function SupportWinnings() {
  const [winner] = FINISHERS;
  const rows = [
    { condition: '1着なら', betTypes: toBetTypes(SUPPORT_PURCHASE) },
    { condition: '2・3着なら', betTypes: [BET_TYPES.PLACE] },
  ];
  return (
    <span className="grid grid-cols-[auto_auto] items-center gap-x-3 gap-y-1.5">
      {rows.map(({ condition, betTypes }) => (
        <Fragment key={condition}>
          <span className="text-text-sub text-right">{condition}</span>
          <span className="flex items-center gap-1">
            {betTypes.map((betType, index) => (
              <Fragment key={betType}>
                {index > 0 && <span className="text-text-sub">と</span>}
                <span className="text-text-main font-semibold">{BET_TYPE_LABELS[betType]}</span>
                <NumberChip number={winner.horseNumber} isBracket={false} />
              </Fragment>
            ))}
          </span>
        </Fragment>
      ))}
    </span>
  );
}

/** 着順の札に書く文言を行ごとに返す。枠連は当てる対象の枠番を添え、応援は同じ馬が2着や3着でも複勝が当たることを添える。 */
function placeFlagLines(purchaseType: PurchaseType, place: number, bracketNumber: number): string[] {
  if (purchaseType === BET_TYPES.BRACKET_QUINELLA) return [`${place}着 ${bracketNumber}枠`];
  if (purchaseType === SUPPORT_PURCHASE) return [`${place}着`, '2・3着でもOK'];
  return [`${place}着`];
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
            y={placement.y - 1}
            lines={placeFlagLines(purchaseType, place, finisher.bracketNumber)}
          />
        ))}
      </svg>
      <figcaption className="flex flex-wrap items-center justify-center gap-x-2 gap-y-1 bg-gray-50 px-2 py-2.5 text-sm">
        {purchaseType !== SUPPORT_PURCHASE && <span className="text-text-sub">この場合の当たり</span>}
        {purchaseType === SUPPORT_PURCHASE ? <SupportWinnings /> : <WinningCombinations betType={purchaseType} />}
      </figcaption>
    </figure>
  );
}
