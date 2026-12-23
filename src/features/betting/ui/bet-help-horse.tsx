import { getBracketFill } from '@/shared/utils/bracket';

// 120x80 の枠に左向きで描いた、走る馬の形。前脚は膝で前へ、後ろ脚は飛節で後ろへ曲げてある
const BODY =
  'M22 8 L26 14.5 C34 17 41 24 48.5 27.5 C58 30.5 67 26.5 77 26.5 C88 26.5 94 32.5 93.5 40.5 C93 48.5 86 52 78 50 C70 48.5 63 51.5 54 52.5 C44 53.5 36 50.5 34 43.5 C32.5 38 30 34.5 26 32.5 C22.5 32 19.5 33 16 35.5 L11 37.5 C7 38.3 3.8 35 5.6 31.4 C9 26 12.5 20 16.8 15.6 C18.8 14 20.5 12 22 8 Z';
const NEAR_LEGS =
  'M46.4 50.1 L30.1 55 A3.4 3.4 0 0 1 26.9 49 L39.6 37.9 A7 7 0 0 1 46.4 50.1 Z M30.7 54.6 L19.5 62.7 A2.3 2.3 0 0 1 16.5 59.3 L26.3 49.4 A3.4 3.4 0 0 1 30.7 54.6 Z M19.5 62.7 L15.4 66.2 A2.2 2.2 0 0 1 12.6 62.8 L16.5 59.3 A2.3 2.3 0 0 1 19.5 62.7 Z M92.4 41.2 L88.4 48.8 A6.5 6.5 0 0 1 75.6 47.2 L73.6 38.8 A9.5 9.5 0 0 1 92.4 41.2 Z M84.1 41.9 L99 50.5 A3.2 3.2 0 0 1 97 56.5 L79.9 54.1 A6.5 6.5 0 0 1 84.1 41.9 Z M100.5 51.6 L107.7 62.7 A2.2 2.2 0 0 1 104.3 65.3 L95.5 55.4 A3.2 3.2 0 0 1 100.5 51.6 Z M107.3 62.2 L111.3 65.3 A2.1 2.1 0 0 1 108.7 68.7 L104.7 65.8 A2.2 2.2 0 0 1 107.3 62.2 Z';
const FAR_LEGS =
  'M50.4 49.9 L35.8 56.6 A3.2 3.2 0 0 1 32.2 51.4 L43.6 40.1 A6 6 0 0 1 50.4 49.9 Z M36.1 51.6 L44.5 60.4 A2.2 2.2 0 0 1 41.5 63.6 L31.9 56.4 A3.2 3.2 0 0 1 36.1 51.6 Z M42.6 59.8 L47.6 58.9 A2.1 2.1 0 0 1 48.4 63.1 L43.4 64.2 A2.2 2.2 0 0 1 42.6 59.8 Z M85.3 48 L74.3 53.7 A5 5 0 0 1 67.7 46.3 L74.7 36 A8 8 0 0 1 85.3 48 Z M74.9 46.9 L81.3 58.1 A3 3 0 0 1 76.7 61.9 L67.1 53.1 A5 5 0 0 1 74.9 46.9 Z M81 62.2 L71.4 69.6 A2.1 2.1 0 0 1 68.6 66.4 L77 57.8 A3 3 0 0 1 81 62.2 Z M70.9 69.9 L66.9 71.8 A2 2 0 0 1 65.1 68.2 L69.1 66.1 A2.1 2.1 0 0 1 70.9 69.9 Z';
const HOOFS =
  'M46.8 59.1 L50.2 56.8 A2.4 2.4 0 0 1 52.8 60.8 L49.2 62.9 A2.3 2.3 0 0 1 46.8 59.1 Z M66.7 72.1 L62.8 73.7 A2.4 2.4 0 0 1 61.2 69.1 L65.3 67.9 A2.2 2.2 0 0 1 66.7 72.1 Z M15.3 66.4 L11.6 69.1 A2.5 2.5 0 0 1 8.8 64.9 L12.7 62.6 A2.3 2.3 0 0 1 15.3 66.4 Z M111.3 65.1 L115.1 67.6 A2.5 2.5 0 0 1 112.1 71.6 L108.7 68.9 A2.3 2.3 0 0 1 111.3 65.1 Z';
const TAIL = 'M90 29 C97 25 104 30 115 26 C111 34 103 38.5 93 37 Z';
const MANE = 'M25 13.5 C32 13.5 41 20.5 49 28 C42 27.5 35.5 26 31.5 23.5 C29 20.5 27 17 25 13.5 Z';

export interface HorsePlacement {
  x: number;
  y: number;
  scale: number;
}

interface BetHelpHorseProps extends HorsePlacement {
  /** 当たりに関わる馬の馬番と枠番。渡すと白い馬にゼッケンと枠色の帽子を付け、渡さなければ背景になじむ影絵にする。 */
  runner?: { horseNumber: number; bracketNumber: number } | undefined;
}

/** 買い方ヘルプのイラストに置く、騎手を乗せた馬。SVG の中で使う。 */
export function BetHelpHorse({ x, y, scale, runner }: BetHelpHorseProps) {
  const transform = `translate(${x} ${y}) scale(${scale})`;

  if (!runner) {
    return (
      <g transform={transform} className="fill-turf-500 stroke-turf-500">
        <g className="fill-turf-600" stroke="none">
          <path d={FAR_LEGS} />
          <path d={TAIL} />
        </g>
        <g stroke="none">
          <path d={NEAR_LEGS} />
          <path d={BODY} />
        </g>
        <path d={HOOFS} className="fill-turf-600" stroke="none" />
        <path d={MANE} className="fill-turf-600" stroke="none" />
        <Jockey
          pants="stroke-turf-500"
          boot="stroke-turf-600"
          silk="fill-turf-600 stroke-turf-600"
          sleeve="stroke-turf-600"
          face="fill-turf-500"
          cap="fill-turf-600"
        />
      </g>
    );
  }

  const bracket = getBracketFill(runner.bracketNumber);
  return (
    <g transform={transform}>
      <path d={FAR_LEGS} className="fill-gray-200" />
      <path d={TAIL} className="fill-gray-300" />
      <path d={NEAR_LEGS} className="fill-white" />
      <path d={HOOFS} className="fill-gray-500" />
      <path d={BODY} className="fill-white" />
      <path d={MANE} className="fill-gray-300" />
      <circle cx="16.8" cy="22" r="1.3" className="fill-gray-800" />
      <path d="M61 26.5 L81 25.5 L83 44 L63 45.5 Z" className={bracket.surface} />
      <text x="72" y="40.2" textAnchor="middle" fontSize="13" fontWeight="700" className={bracket.text}>
        {runner.horseNumber}
      </text>
      <Jockey
        pants="stroke-gray-100"
        boot="stroke-gray-800"
        silk="fill-turf-700 stroke-turf-700"
        sleeve="stroke-turf-600"
        face="fill-illust-skin"
        cap={bracket.surface}
      />
    </g>
  );
}

/** 前傾姿勢の騎手。色は部位ごとのクラスで受け取り、線で描く部位には stroke、面で描く部位には fill を渡す。 */
function Jockey({
  pants,
  boot,
  silk,
  sleeve,
  face,
  cap,
}: Record<'pants' | 'boot' | 'silk' | 'sleeve' | 'face' | 'cap', string>) {
  return (
    <g strokeLinecap="round" strokeLinejoin="round">
      <path d="M65 17 L52.5 22.5 L57.5 31" fill="none" strokeWidth="6" className={pants} />
      <path d="M57.5 31.5 L54.5 36.5" fill="none" strokeWidth="4.8" className={boot} />
      <path d="M66 15.5 C60 8 52 6 45.5 9.5 L47.5 16 C53 15 58 18 63 21 Z" strokeWidth="3" className={silk} />
      <path d="M48 13 L43 20.5 L35 21.5" fill="none" strokeWidth="4.4" className={sleeve} />
      <circle cx="40.5" cy="6.5" r="5" stroke="none" className={face} />
      <path d="M34 6.6 C34 0.5 46.5 -1 47 6 L47 7.6 Z" stroke="none" className={cap} />
    </g>
  );
}
