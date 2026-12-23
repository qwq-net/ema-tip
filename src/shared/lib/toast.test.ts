import { toast as sonnerToast } from 'sonner';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { toast } from './toast';

vi.mock('sonner', () => {
  let nextId = 0;
  const show = () => vi.fn(() => ++nextId);
  return { toast: Object.assign(show(), { error: show(), success: show(), info: show(), dismiss: vi.fn() }) };
});

/** 直前に出したトーストの id */
const lastId = (show: { mock: { results: { value: unknown }[] } }) => show.mock.results.at(-1)?.value;

describe('toast', () => {
  beforeEach(() => {
    toast.clearError();
    vi.clearAllMocks();
  });

  it('error は自動で消さず、次の error で前の 1 枚を消す', () => {
    toast.error('残高が不足しています');
    const first = lastId(vi.mocked(sonnerToast.error));
    expect(sonnerToast.dismiss).not.toHaveBeenCalled();
    expect(sonnerToast.error).toHaveBeenCalledWith(
      '残高が不足しています',
      expect.objectContaining({ duration: Infinity })
    );

    toast.error('このレースの受付は終了しています');
    expect(sonnerToast.dismiss).toHaveBeenCalledExactlyOnceWith(first);
  });

  it('error の改行より後ろを補足として渡す', () => {
    toast.error('馬番か枠番が未設定の馬がいます\nハルウララ');
    expect(sonnerToast.error).toHaveBeenCalledWith(
      '馬番か枠番が未設定の馬がいます',
      expect.objectContaining({ description: 'ハルウララ' })
    );
  });

  it('invalid は表示時間を指定せず、error と同じ枠を使う', () => {
    toast.error('エラーが発生しました');
    const first = lastId(vi.mocked(sonnerToast.error));
    toast.invalid('100円以上で入力してください');
    expect(sonnerToast.dismiss).toHaveBeenCalledExactlyOnceWith(first);
    expect(sonnerToast.error).toHaveBeenLastCalledWith('100円以上で入力してください');
  });

  it('success は残っている error を消し、error がなければ何も消さない', () => {
    toast.success('予想を保存しました');
    expect(sonnerToast.dismiss).not.toHaveBeenCalled();

    toast.error('保存に失敗しました');
    const failed = lastId(vi.mocked(sonnerToast.error));
    toast.success('予想を保存しました');
    expect(sonnerToast.dismiss).toHaveBeenCalledExactlyOnceWith(failed);
  });

  it('live は前の知らせだけを置き換え、error は残す', () => {
    toast.error('購入の結果を確認できませんでした');
    toast.live('info', '受付を終了しました');
    const first = lastId(vi.mocked(sonnerToast.info));
    toast.live('success', '着順が確定しました');
    expect(sonnerToast.dismiss).toHaveBeenCalledExactlyOnceWith(first);
  });
});
