/** 1レースに登録できる出走馬の上限。JRA のフルゲートに合わせる。超えると枠番を正しく割り当てられない */
export const MAX_HORSES_PER_RACE = 18;

const BRACKET_COLORS = [
  'bg-white border-2 border-gray-300 text-black',
  'bg-black text-white',
  'bg-red-600 text-white',
  'bg-blue-600 text-white',
  'bg-yellow-400 text-black',
  'bg-green-600 text-white',
  'bg-orange-500 text-white',
  'bg-pink-400 text-white',
] as const;

/** 枠番に対応する配色クラスを返す。1 から 8 以外の枠番と未設定はグレーになる */
export function getBracketColor(bracketNumber: number | null): string {
  const color = bracketNumber === null ? undefined : BRACKET_COLORS[bracketNumber - 1];
  return color ?? 'bg-gray-100 text-text-sub';
}

const BRACKET_FILLS = [
  { surface: 'fill-white', text: 'fill-black' },
  { surface: 'fill-black', text: 'fill-white' },
  { surface: 'fill-red-600', text: 'fill-white' },
  { surface: 'fill-blue-600', text: 'fill-white' },
  { surface: 'fill-yellow-400', text: 'fill-black' },
  { surface: 'fill-green-600', text: 'fill-white' },
  { surface: 'fill-orange-500', text: 'fill-white' },
  { surface: 'fill-pink-400', text: 'fill-white' },
] as const;

/** SVG の中で枠番を塗るための配色クラスを返す。getBracketColor と同じ色で、面と、その上に載せる文字の組になる */
export function getBracketFill(bracketNumber: number): { surface: string; text: string } {
  return BRACKET_FILLS[bracketNumber - 1] ?? { surface: 'fill-gray-100', text: 'fill-gray-500' };
}

export function calculateBracketNumber(horseNumber: number, totalHorses: number): number {
  if (totalHorses <= 8) return horseNumber;

  if (totalHorses <= 15) {
    const singleBracketsCount = 16 - totalHorses;
    if (horseNumber <= singleBracketsCount) return horseNumber;
    return singleBracketsCount + Math.ceil((horseNumber - singleBracketsCount) / 2);
  }

  if (totalHorses === 16) return Math.ceil(horseNumber / 2);

  if (totalHorses === 17) {
    if (horseNumber <= 14) return Math.ceil(horseNumber / 2);
    return 8;
  }

  if (totalHorses === 18) {
    if (horseNumber <= 12) return Math.ceil(horseNumber / 2);
    if (horseNumber <= 15) return 7;
    return 8;
  }

  return Math.min(horseNumber, 8);
}
