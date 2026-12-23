import { useRef } from 'react';

/**
 * 購入 1 回ごとに振る番号を管理する。サーバーは同じ番号の購入を 1 回しか処理しない。
 * 応答が届かず成否が分からないまま同じ内容を送り直すと同じ番号を返すため、二重の購入にならない。
 * 内容を変えたときと、settle で成否の確定を伝えた後は新しい番号になる。
 */
export function usePurchaseRequestId() {
  const unsettledRef = useRef<{ content: string; requestId: string } | null>(null);

  /** 送信する内容に対応する番号を返す。content には購入の中身を JSON にした文字列を渡す。 */
  const requestIdFor = (content: string): string => {
    if (unsettledRef.current?.content !== content) {
      unsettledRef.current = { content, requestId: crypto.randomUUID() };
    }
    return unsettledRef.current.requestId;
  };

  /** サーバーから成否の応答を受け取ったときに呼ぶ。応答がないまま失敗したときは呼ばない。 */
  const settle = () => {
    unsettledRef.current = null;
  };

  return { requestIdFor, settle };
}
