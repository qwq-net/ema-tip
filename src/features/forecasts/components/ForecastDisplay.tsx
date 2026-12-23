import { FORECAST_SYMBOLS, FORECAST_SYMBOL_MEANINGS } from '@/features/forecasts/constants';
import type { ForecastWithUser } from '@/features/forecasts/types';
import { CardTitle, Table } from '@/shared/ui';
import { BracketBadge } from '@/shared/ui/bracket-badge';
import { cn } from '@/shared/utils/cn';
import { User } from 'lucide-react';
import Image from 'next/image';

/** 予想者のアイコン画像を丸抜きで表示する。画像がない場合は人型アイコンで代替する。 */
function UserAvatar({
  src,
  alt,
  className,
  iconClassName,
}: {
  src: string | null;
  alt: string;
  className: string;
  iconClassName: string;
}) {
  return (
    <div
      className={cn(
        'relative flex shrink-0 items-center justify-center overflow-hidden rounded-full bg-gray-100',
        className
      )}
    >
      {src ? (
        <Image src={src} alt={alt} fill sizes="32px" className="object-cover" />
      ) : (
        <User className={iconClassName} />
      )}
    </div>
  );
}

interface ForecastDisplayProps {
  forecasts: ForecastWithUser[];
  entries: {
    horseId: string;
    horseNumber: number | null;
    horseName: string;
    bracketNumber: number | null;
  }[];
}

export function ForecastDisplay({ forecasts, entries }: ForecastDisplayProps) {
  if (forecasts.length === 0) {
    return null;
  }

  return (
    <div className="rounded-control mt-8 space-y-4 border border-gray-200 bg-white p-4 sm:p-6">
      <CardTitle as="h3" className="border-b border-gray-200 pb-2">
        予想・見解
      </CardTitle>

      <p className="text-text-sub flex flex-wrap gap-x-4 gap-y-1 text-sm">
        <span className="font-semibold">印の見方</span>
        {FORECAST_SYMBOLS.map((symbol) => (
          <span key={symbol}>
            <span className="text-text-main font-semibold">{symbol}</span> {FORECAST_SYMBOL_MEANINGS[symbol]}
          </span>
        ))}
      </p>

      <div className="overflow-x-auto">
        <Table className="min-w-full divide-y divide-gray-200">
          <thead>
            <tr>
              <th className="text-text-sub px-1 py-2 text-center text-sm sm:w-12 sm:px-3">枠</th>
              <th className="text-text-sub px-1 py-2 text-center text-sm sm:w-12 sm:px-3">番</th>
              <th className="text-text-sub px-1 py-2 text-left text-sm whitespace-nowrap max-sm:sticky max-sm:left-0 max-sm:bg-white sm:min-w-[150px] sm:px-3">
                馬名
              </th>
              {forecasts.map((forecast) => (
                <th
                  key={forecast.id}
                  className="min-w-16 px-1 py-2 text-center align-top sm:min-w-[80px] sm:px-3 sm:align-middle"
                >
                  <div className="flex flex-col items-center gap-1">
                    <UserAvatar
                      src={forecast.user.image}
                      alt={forecast.user.name || ''}
                      className="h-8 w-8"
                      iconClassName="h-4 w-4"
                    />
                    <span className="max-w-16 text-sm font-semibold text-gray-700 sm:max-w-[80px] sm:truncate">
                      {forecast.user.name}
                    </span>
                  </div>
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-200">
            {entries.map((entry) => (
              <tr key={entry.horseId} className="transition-colors hover:bg-gray-50">
                <td className="text-text-sub px-1 py-2 text-center text-sm sm:px-3">
                  <BracketBadge bracketNumber={entry.bracketNumber} />
                </td>
                <td className="text-text-main px-1 py-2 text-center text-sm font-semibold sm:px-3">
                  {entry.horseNumber}
                </td>
                {/* 狭い画面で予想者を横へ送っても、どの馬の印か分かるように馬名を左端へ留める */}
                <td className="text-text-main px-1 py-2 text-sm font-semibold max-sm:sticky max-sm:left-0 max-sm:bg-white max-sm:whitespace-nowrap sm:px-3">
                  {entry.horseName}
                </td>
                {forecasts.map((forecast) => {
                  const selections = forecast.selections;
                  const symbol = selections[entry.horseId];
                  return (
                    <td key={forecast.id} className="text-text-main px-3 py-2 text-center text-base font-semibold">
                      <span
                        className={cn(
                          symbol === '◎' && 'text-red-600',
                          symbol === '◯' && 'text-blue-600',
                          symbol === '▲' && 'text-green-600',
                          (symbol === '△' || symbol === '☆') && 'text-gray-700'
                        )}
                      >
                        {symbol}
                      </span>
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </Table>
      </div>

      <div className="mt-6 grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-3">
        {forecasts.map(
          (forecast) =>
            forecast.comment && (
              <div key={forecast.id} className="rounded-control bg-gray-50 p-4">
                <div className="mb-2 flex items-center gap-2">
                  <UserAvatar
                    src={forecast.user.image}
                    alt={forecast.user.name || ''}
                    className="h-6 w-6"
                    iconClassName="h-3 w-3"
                  />
                  <span className="text-text-main text-sm font-semibold">{forecast.user.name}</span>
                </div>
                <p className="text-sm whitespace-pre-wrap text-gray-700">{forecast.comment}</p>
              </div>
            )
        )}
      </div>
    </div>
  );
}
