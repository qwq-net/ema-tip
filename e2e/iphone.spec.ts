import { expect, test, type Locator, type Page } from '@playwright/test';
import {
  cleanupFixtures,
  E2E,
  fetchSettlementState,
  finalizeRaceSilently,
  setupFixtures,
  type Fixtures,
} from './support/fixtures';
import { joinEvent, signupGuest } from './support/guest';

/**
 * 利用者の画面が iPhone の幅で操作できることを検証する。
 * 金額の正しさは full-flow が受け持ち、ここでは収まり・押せること・復帰後の反映だけを見る。
 */

let fx: Fixtures;

test.beforeAll(async () => {
  fx = await setupFixtures();
});

test.afterAll(async () => {
  await cleanupFixtures();
});

declare global {
  interface Window {
    /** dropLiveConnection が切断を起こす対象。ページが最後に開いた SSE 接続。 */
    lastEventSource?: EventSource;
  }
}

// Playwright のオフライン設定は接続済みの SSE を切らないため、ページが開いた接続を捕まえておく
async function trackLiveConnection(page: Page) {
  await page.addInitScript(() => {
    const Original = window.EventSource;
    window.EventSource = class extends Original {
      constructor(url: string | URL, init?: EventSourceInit) {
        super(url, init);
        window.lastEventSource = this;
      }
    };
  });
}

// 画面ロックなどで接続が落ちた状態にする。ページは約 5 秒後に自分で張り直す
async function dropLiveConnection(page: Page) {
  await page.evaluate(() => {
    const source = window.lastEventSource;
    source?.close();
    source?.dispatchEvent(new Event('error'));
  });
  await expect(page.getByText('OFFLINE', { exact: true })).toBeVisible();
}

// 次の購入だけ、サーバーには届くが応答が端末へ戻らない状態にする
async function dropNextPurchaseResponse(page: Page) {
  let isDropped = false;
  await page.route('**/races/**', async (route) => {
    if (isDropped || route.request().method() !== 'POST') {
      await route.continue();
      return;
    }
    isDropped = true;
    await route.fetch();
    await route.abort('connectionreset');
  });
}

// 要素の全体が画面の中にあること。toBeInViewport の既定は一部でも見えていれば通るため、全体を求める
async function expectFullyInViewport(locator: Locator) {
  await expect(locator).toBeInViewport({ ratio: 1 });
}

test('登録から購入、切断を挟んだ結果確認まで iPhone で操作できる', async ({ page }) => {
  await trackLiveConnection(page);
  await signupGuest(page, E2E.guestLoginId, E2E.guestName);
  await joinEvent(page);

  await test.step('利用者の画面がページごと横にはみ出さない', async () => {
    const paths = [
      '/mypage',
      '/mypage/sokubet',
      '/mypage/claim',
      '/mypage/wallet',
      '/mypage/stats',
      `/races/${fx.raceId}`,
      `/races/${fx.raceId}/standby`,
      `/ranking/${fx.eventId}`,
    ];
    for (const path of paths) {
      await page.goto(path);
      await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
      const overflow = await page.evaluate(
        () => document.documentElement.scrollWidth - document.documentElement.clientWidth
      );
      expect(overflow, `${path} の横はみ出し`).toBe(0);
    }
  });

  await test.step('買い方ヘルプが選択中の券種から開き、切り替えても送らずに読める', async () => {
    await page.goto(`/races/${fx.raceId}`);
    await page.getByRole('button', { name: 'ワイド', exact: true }).tap();
    await page.getByRole('button', { name: '買い方ヘルプ' }).tap();
    const help = page.getByRole('dialog', { name: '買い方ヘルプ' });
    const boxDescription = help.getByText('選んだ馬の組み合わせをすべて買います');
    await expect(help.getByRole('button', { name: 'ワイド', exact: true })).toHaveAttribute('aria-pressed', 'true');
    // 縦に長くなるのは、当たりの数が最も多いワイドと、枠の補足が付く枠連の 2 つ
    await expectFullyInViewport(boxDescription);
    await help.getByRole('button', { name: '枠連', exact: true }).tap();
    await expectFullyInViewport(help.getByText('選んだ枠の組み合わせをすべて買います'));

    // 通常とボックスの説明は、その切り替えが使える券種だけに出す。高さが変わってもボタンは動かさない
    const winButton = help.getByRole('button', { name: '単勝', exact: true });
    const before = await winButton.boundingBox();
    await winButton.tap();
    await expect(boxDescription).toBeHidden();
    await expect(help.getByRole('img', { name: '5番が1着でゴールする場面' })).toBeVisible();
    expect(await winButton.boundingBox()).toEqual(before);

    await help.getByRole('button', { name: '閉じる' }).tap();
    await expect(help).toBeHidden();
  });

  await test.step('選択列が最も多い3連単でも、横に送らず全列を選べる', async () => {
    await page.goto(`/races/${fx.raceId}`);
    await page.getByRole('button', { name: '3連単', exact: true }).tap();
    const overflow = await page
      .getByRole('table')
      .first()
      .evaluate((table) =>
        table.parentElement ? table.parentElement.scrollWidth - table.parentElement.clientWidth : NaN
      );
    expect(overflow, '出馬表の横スクロール量').toBe(0);
    for (const [index, column] of ['1着候補', '2着候補', '3着候補'].entries()) {
      const checkbox = page.getByRole('checkbox', { name: `${column} に`, exact: false }).nth(index);
      await checkbox.scrollIntoViewIfNeeded();
      await expectFullyInViewport(checkbox);
      await checkbox.tap();
      await expect(checkbox).toBeChecked();
    }
    // 下端の帯は、馬を選んでいる間も点数と購入ボタンを見せ続ける
    await expect(page.getByText('1点', { exact: true })).toBeInViewport();
    await expectFullyInViewport(page.getByRole('button', { name: '購入確定' }));
  });

  await test.step('下端の帯から購入できる', async () => {
    await page.getByRole('button', { name: '購入確定' }).tap();
    await page.getByRole('button', { name: '購入する' }).tap();
    await expect(page.getByText('円分の馬券を購入しました')).toBeVisible();
  });

  await test.step('購入の応答が途切れて押し直しても、二重に購入されない', async () => {
    await page.goto(`/races/${fx.raceId}`);
    const before = await fetchSettlementState(fx.eventId, fx.raceId, E2E.guestLoginId);
    await page.getByRole('checkbox', { name: '1着候補 に', exact: false }).first().tap();
    await dropNextPurchaseResponse(page);

    const submit = page.getByRole('button', { name: '購入確定' });
    await submit.tap();
    await page.getByRole('button', { name: '購入する' }).tap();
    await expect(page.getByText('購入の結果を確認できませんでした')).toBeVisible();
    await submit.tap();
    await page.getByRole('button', { name: '購入する' }).tap();
    await expect(page.getByText('先ほどの購入は完了していました')).toBeVisible();

    const after = await fetchSettlementState(fx.eventId, fx.raceId, E2E.guestLoginId);
    expect(after.bets).toHaveLength(before.bets.length + 1);
    // 残高の表示が変わるまで待つ。購入後の取り直しの途中でページを移ると、移動が打ち消される
    await expect(page.getByText(`${after.balance?.toLocaleString('ja-JP')}円`, { exact: true }).first()).toBeVisible();
    await page.unrouteAll({ behavior: 'wait' });
  });

  await test.step('切断中に確定した結果が、復帰後に届いて閉じられる', async () => {
    await page.goto(`/races/${fx.raceId}/standby`);
    await expect(page.getByText('ONLINE', { exact: true })).toBeVisible({ timeout: 30_000 });
    await dropLiveConnection(page);
    await finalizeRaceSilently(fx.raceId);

    const modal = page.getByRole('dialog');
    await expect(modal).toBeVisible({ timeout: 30_000 });
    await expect(modal.getByText('1,234,560円').first()).toBeVisible();
    const closeButton = modal.getByRole('button', { name: '閉じる' });
    await expectFullyInViewport(closeButton);
    await closeButton.tap();
    await expect(modal).toBeHidden();
  });
});
