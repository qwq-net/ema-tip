import { toast as sonnerToast } from 'sonner';

type SuccessParameters = Parameters<typeof sonnerToast.success>;
type ToastId = ReturnType<typeof sonnerToast>;

/** 同時に 1 枚だけ見せるトーストの枠。error は操作の失敗、live はサーバーから届く開催状況の知らせ */
type Slot = 'error' | 'live';

const shownIds = new Map<Slot, ToastId>();

function clearSlot(slot: Slot): void {
  const id = shownIds.get(slot);
  // id を渡さない dismiss は全トーストを消すため、枠が空なら呼ばない
  if (id === undefined) return;
  shownIds.delete(slot);
  sonnerToast.dismiss(id);
}

/** 枠に残っている前のトーストを消してから表示する。同じ操作を繰り返しても重ならない */
function showInSlot(slot: Slot, show: () => ToastId): ToastId {
  clearSlot(slot);
  const id = show();
  shownIds.set(slot, id);
  return id;
}

/**
 * アプリ標準のトースト。sonner の toast と同一 API に、次の規則を加える。
 *
 * - error は自動で消さない。失敗理由と復旧手順を読み切れるようにするため。次の error か success、
 *   画面の移動で消える。メッセージに改行があれば、2 行目以降を補足として見出しの下に出す
 * - invalid は送信前に分かる入力の不備。その場で直せるため、既定の時間で自動で消す
 * - success は本人の操作の完了。残っている error を消す
 * - live は SSE で届く知らせ。前の知らせを置き換える。本人の操作の結果ではないため error は消さない
 *
 * 文言は iPhone の幅で 1 行に収まる全角 22 文字以内にする
 */
export const toast = Object.assign((...args: Parameters<typeof sonnerToast>) => sonnerToast(...args), sonnerToast, {
  error: (message: string, data?: Parameters<typeof sonnerToast.error>[1]) => {
    const [title, ...details] = message.split('\n');
    const description = details.length > 0 ? details.join('\n') : undefined;
    return showInSlot('error', () => sonnerToast.error(title, { duration: Infinity, description, ...data }));
  },
  invalid: (message: string) => showInSlot('error', () => sonnerToast.error(message)),
  success: (message: SuccessParameters[0], data?: SuccessParameters[1]) => {
    clearSlot('error');
    return sonnerToast.success(message, data);
  },
  live: (type: 'info' | 'success', message: string) => showInSlot('live', () => sonnerToast[type](message)),
  clearError: () => {
    clearSlot('error');
  },
});
