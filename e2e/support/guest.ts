import { expect, type Page } from '@playwright/test';
import { splitGraphemes } from '../../src/shared/utils/graphemes';
import { E2E } from './fixtures';

// 絵文字キーパッドでパスワードを入力する。E2E.password と同じ内容を打つ
export async function typeEmojiPassword(page: Page) {
  for (const emoji of splitGraphemes(E2E.password)) {
    await page.getByRole('button', { name: `${emoji} を入力` }).click();
  }
}

// ゲストコードで登録し、続く表示名の設定を済ませて mypage へ到達するまで。
// 登録直後はオンボーディング未完了なので、名前を決めるまで mypage には入れない
export async function signupGuest(page: Page, loginId: string, name: string) {
  // WebKit では React が動き出す前に入力できてしまい、その分が捨てられる。スクリプトの読み込みが落ち着くまで待つ
  await page.goto('/signup/guest', { waitUntil: 'networkidle' });
  await page.locator('#code').fill(E2E.guestCode);
  await page.locator('#loginId').fill(loginId);
  await typeEmojiPassword(page);
  await page.getByRole('button', { name: '登録して参加' }).click();
  await page.waitForURL('**/onboarding/name-change', { timeout: 30_000 });
  await page.locator('#name').fill(name);
  await page.getByRole('button', { name: '登録', exact: true }).click();
  await page.waitForURL('**/mypage', { timeout: 30_000 });
}

// イベントに参加して軍資金を受け取る。
// カードは見出しと参加ボタンを両方持つ最も内側の div。参加後はボタンの文言が参加済みへ変わるため、
// 参加する だけで絞ると開催中イベントがこれ 1 件だけの環境でカードを見失う
export async function joinEvent(page: Page) {
  await page.goto('/mypage/claim');
  const card = page
    .locator('div')
    .filter({ has: page.getByRole('heading', { name: E2E.eventName }) })
    .filter({ has: page.getByRole('button', { name: /参加する|参加済み/ }) })
    .last();
  await card.getByRole('button', { name: '参加する' }).click();
  await expect(card.getByRole('button', { name: '参加済み' })).toBeVisible();
}
