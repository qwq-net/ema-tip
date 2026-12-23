import type { RaceStatusSSEMessage } from '@/shared/lib/sse/types';
import { useEffect, useRef, useState } from 'react';

export type ConnectionStatus = 'CONNECTED' | 'DISCONNECTED' | 'CONNECTING' | 'DISABLED';

export type SSEMessage = RaceStatusSSEMessage;

interface UseSSEProps {
  url: string;
  onMessage?: (data: SSEMessage) => void;
  /** 切断を挟んで接続が戻ったときに呼ぶ。切断中のイベントは再送されないため、ここで最新の状態を取り直す。 */
  onReconnect?: () => void;
  disabled?: boolean;
}

const RECONNECT_DELAY_MS = 5000;
// サーバーの心拍は 30 秒ごと。これだけ届かなければ、エラーが出ていなくても切れているとみなす
const HEARTBEAT_TIMEOUT_MS = 40000;

/**
 * SSE の接続を 1 本張り、切れたら張り直す。
 * iPhone は画面ロックやアプリの切り替えで接続もタイマーも止めるため、
 * 画面が再び表示された時点でも接続を確かめ、切れていれば待たずに張り直す。
 */
export function useSSE({ url, onMessage, onReconnect, disabled = false }: UseSSEProps) {
  const [connectionStatus, setConnectionStatus] = useState<ConnectionStatus>(disabled ? 'DISABLED' : 'CONNECTING');

  // onMessage の参照が変わるたびに再接続しないよう、ref経由で最新のハンドラを呼ぶ
  const onMessageRef = useRef(onMessage);
  const onReconnectRef = useRef(onReconnect);
  useEffect(() => {
    onMessageRef.current = onMessage;
    onReconnectRef.current = onReconnect;
  }, [onMessage, onReconnect]);

  useEffect(() => {
    if (disabled) return;

    let eventSource: EventSource | null = null;
    let heartbeatTimeout: NodeJS.Timeout;
    let reconnectTimeout: NodeJS.Timeout;
    // アンマウント後に再接続タイマーが発火すると誰もcloseできない接続が残るため、破棄済みフラグで止める
    let disposed = false;
    // 接続が一度でも切れてから、まだ取り直しを頼んでいない状態
    let hasGap = false;
    let lastHeartbeatAt = 0;

    const connectSSE = () => {
      if (disposed) return;
      setConnectionStatus('CONNECTING');
      eventSource = new EventSource(url);

      eventSource.onopen = () => {
        setConnectionStatus('CONNECTED');
        resetHeartbeat();
        if (hasGap) {
          hasGap = false;
          onReconnectRef.current?.();
        }
      };

      eventSource.onmessage = (event: MessageEvent<string>) => {
        if (event.data === ': ping') {
          resetHeartbeat();
          return;
        }

        try {
          // SAFETY: url は呼び出し 2 箇所とも同一オリジンの /api/events/race-status で、
          // 認証済みセッションへ RaceStatusSSEMessage を JSON.stringify した値しか流さない。
          // 第三者が書き込む経路はなく、形が違っても直後の type 判定と呼び先の分岐で無視される。
          // zod スキーマには置き換えない。RaceStatusSSEMessage は送信側の形を手で写した宣言で、
          // スキーマを別に書くと二重管理になる。宣言と実態がずれた時に弾く側が増えると、
          // 今は無視されて済む値でメッセージ全体が捨てられ、更新が画面へ届かなくなる
          const data = JSON.parse(event.data) as SSEMessage;
          if (data.type === 'connected') return;

          onMessageRef.current?.(data);
        } catch (error) {
          console.error('[SSE] Parse Error', error);
        }
      };

      eventSource.onerror = (err) => {
        console.error('[SSE] Error', err);
        disconnect();
        reconnectTimeout = setTimeout(connectSSE, RECONNECT_DELAY_MS);
      };
    };

    const disconnect = () => {
      hasGap = true;
      setConnectionStatus('DISCONNECTED');
      eventSource?.close();
      clearTimeout(heartbeatTimeout);
      clearTimeout(reconnectTimeout);
    };

    const resetHeartbeat = () => {
      clearTimeout(heartbeatTimeout);
      lastHeartbeatAt = Date.now();
      heartbeatTimeout = setTimeout(() => {
        console.warn('[SSE] Heartbeat timeout');
        disconnect();
        connectSSE();
      }, HEARTBEAT_TIMEOUT_MS);
    };

    const handleVisibilityChange = () => {
      if (document.visibilityState !== 'visible') return;
      if (eventSource?.readyState === EventSource.CONNECTING) return;
      const isAlive =
        eventSource?.readyState === EventSource.OPEN && Date.now() - lastHeartbeatAt < HEARTBEAT_TIMEOUT_MS;
      if (isAlive) return;
      disconnect();
      connectSSE();
    };

    connectSSE();
    document.addEventListener('visibilitychange', handleVisibilityChange);

    return () => {
      disposed = true;
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      eventSource?.close();
      clearTimeout(heartbeatTimeout);
      clearTimeout(reconnectTimeout);
      setConnectionStatus('DISCONNECTED');
    };
  }, [url, disabled]);

  // 結果確定などで途中から接続をやめたときは、後始末で残る切断状態ではなく未接続として返す
  return { connectionStatus: disabled ? 'DISABLED' : connectionStatus };
}
