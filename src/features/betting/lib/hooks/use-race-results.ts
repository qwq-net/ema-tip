import type { BetType } from '@/entities/bet';
import { getPayoutResults } from '@/entities/race/actions';
import { useCallback, useEffect, useRef, useState } from 'react';

export interface PayoutResult {
  type: BetType;
  combinations: {
    numbers: number[];
    payout: number;
    popularity?: number;
    guaranteed?: boolean;
  }[];
}

export function useRaceResults(raceId: string, initialResults: PayoutResult[], isFinalized: boolean) {
  const [results, setResults] = useState<PayoutResult[]>(initialResults);
  // 結果発表の通知を受け取れなかったときは、画面の取り直しで渡された結果を使う
  const [syncedResults, setSyncedResults] = useState(initialResults);
  if (syncedResults !== initialResults) {
    setSyncedResults(initialResults);
    if (initialResults.length > 0) setResults(initialResults);
  }
  const hasFetched = useRef(initialResults.length > 0);

  const fetchResults = useCallback(async () => {
    try {
      const data = await getPayoutResults(raceId);
      setResults(data);
    } catch (e) {
      console.error('Failed to fetch payout results:', e);
    }
  }, [raceId]);

  useEffect(() => {
    if (isFinalized && !hasFetched.current) {
      hasFetched.current = true;
      const timer = setTimeout(() => {
        void fetchResults();
      }, 0);
      return () => clearTimeout(timer);
    }
  }, [isFinalized, fetchResults]);

  return { results, fetchResults };
}
