import bcrypt from 'bcryptjs';
import postgres from 'postgres';

/**
 * E2E 専用のフィクスチャ一式。アプリの schema を import せず raw SQL で完結させ、
 * アプリ側のビルド設定に依存しない独立したテストデータ管理にしている。
 * 名前は固定で、setup 時に前回の残骸を先に掃除するため再実行しても衝突しない。
 */

export const E2E = {
  adminName: 'E2E管理者',
  adminLoginId: 'e2eadmin',
  guestName: 'E2Eゲスト太郎',
  guestLoginId: 'e2etaro',
  // 馬番2を買って外れる2人目。的中者と同じコードで登録し、LOST と残高不変を検証する
  loserName: 'E2Eゲスト次郎',
  loserLoginId: 'e2ejiro',
  guestCode: 'E2ECODE',
  eventName: 'E2E検証イベント',
  raceName: 'E2E検証レース',
  // 絵文字キーパッドで入力できる3文字。signup と admin ログインの両方で使う
  password: '🐶🐶🐶',
  distributeAmount: 10000,
  betAmount: 100,
  // guaranteedOdds win 2.0 固定なので、的中payoutは 100円 × 2.0 = 200円 で決定的になる
  expectedPayout: 200,
} as const;

function createSql() {
  const url = process.env.E2E_DATABASE_URL ?? 'postgresql://postgres:password@localhost:5432/webapp';
  return postgres(url, { max: 1, prepare: false });
}

export interface Fixtures {
  raceId: string;
  eventId: string;
  horse1Name: string;
  horse2Name: string;
}

// 管理者・ゲストコード・ACTIVEイベント・SCHEDULEDレース・出走馬5頭を作って ID を返す。
// 出走馬はシード済みの horse を先頭から流用し、馬番1と馬番2の馬名を購入操作のラベル特定に使う
export async function setupFixtures(): Promise<Fixtures> {
  const sql = createSql();
  try {
    await cleanupWith(sql);

    const passwordHash = bcrypt.hashSync(E2E.password, 10);
    const [admin] = await sql`
      INSERT INTO "user" (id, name, login_id, role, password, is_onboarding_completed)
      VALUES (${crypto.randomUUID()}, ${E2E.adminName}, ${E2E.adminLoginId}, 'ADMIN', ${passwordHash}, true)
      RETURNING id
    `;

    await sql`
      INSERT INTO guest_code (code, title, created_by)
      VALUES (${E2E.guestCode}, 'E2E用コード', ${admin!.id})
    `;

    const [event] = await sql`
      INSERT INTO event (name, description, distribute_amount, status, date)
      VALUES (${E2E.eventName}, 'E2E自動テスト用', ${E2E.distributeAmount}, 'ACTIVE', CURRENT_DATE)
      RETURNING id
    `;

    const [venue] = await sql`SELECT id FROM venue LIMIT 1`;
    if (!venue) throw new Error('venue がありません。task db:seed を先に実行してください');

    const horses = await sql`SELECT id, name FROM horse ORDER BY name LIMIT 5`;
    if (horses.length < 5) throw new Error('horse が5頭未満です。task db:seed を先に実行してください');

    const [race] = await sql`
      INSERT INTO race_instance (event_id, venue_id, date, name, race_number, distance, surface, status, guaranteed_odds)
      VALUES (${event!.id}, ${venue.id}, CURRENT_DATE, ${E2E.raceName}, 1, 1600, '芝', 'SCHEDULED', ${sql.json({ win: 2 })})
      RETURNING id
    `;

    for (let i = 0; i < horses.length; i++) {
      await sql`
        INSERT INTO race_entry (race_id, horse_id, bracket_number, horse_number)
        VALUES (${race!.id}, ${horses[i]!.id}, ${i + 1}, ${i + 1})
      `;
    }

    return { raceId: race!.id, eventId: event!.id, horse1Name: horses[0]!.name, horse2Name: horses[1]!.name };
  } finally {
    await sql.end();
  }
}

// イベント削除のカスケードでレース・ベット・ウォレット・取引まで消える。
// 監査ログは FK を持たないため actor 指定で個別に消す
async function cleanupWith(sql: postgres.Sql) {
  await sql`
    DELETE FROM admin_action_log
    WHERE actor_id IN (SELECT id FROM "user" WHERE login_id = ${E2E.adminLoginId})
  `;
  await sql`DELETE FROM event WHERE name = ${E2E.eventName}`;
  // user.guest_code_id が guest_code を参照するため、参照元のユーザーを先に消す。
  // 管理者の削除カスケードで guest_code も消えるが、単体で残るケースに備えて明示的にも消す。
  // 表示名は重複しうるので、消す対象はログインIDで特定する
  await sql`DELETE FROM "user" WHERE login_id IN (${E2E.adminLoginId}, ${E2E.guestLoginId}, ${E2E.loserLoginId})`;
  await sql`DELETE FROM guest_code WHERE code = ${E2E.guestCode}`;
}

export async function cleanupFixtures() {
  const sql = createSql();
  try {
    await cleanupWith(sql);
  } finally {
    await sql.end();
  }
}

// 払戻確定後の DB の状態だけを作り、SSE の通知は流さない。
// 通知を受け取れなかった利用者が、復帰後の取り直しで結果にたどり着けるかを検証するために使う。
// 払戻は全券種ぶん入れ、結果モーダルが最も縦に長くなる状態にする
export async function finalizeRaceSilently(raceId: string) {
  const sql = createSql();
  try {
    const results = [
      { type: 'win', numbers: [[1]] },
      { type: 'place', numbers: [[1], [2], [3]] },
      { type: 'bracket_quinella', numbers: [[1, 2]] },
      { type: 'quinella', numbers: [[1, 2]] },
      {
        type: 'wide',
        numbers: [
          [1, 2],
          [1, 3],
          [2, 3],
        ],
      },
      { type: 'exacta', numbers: [[1, 2]] },
      { type: 'trio', numbers: [[1, 2, 3]] },
      { type: 'trifecta', numbers: [[1, 2, 3]] },
    ];
    for (const { type, numbers } of results) {
      const combinations = numbers.map((n) => ({ numbers: n, payout: 1_234_560, guaranteed: true }));
      await sql`
        INSERT INTO payout_result (race_id, type, combinations)
        VALUES (${raceId}, ${type}, ${sql.json(combinations)})
      `;
    }
    await sql`UPDATE race_instance SET status = 'FINALIZED', finalized_at = now() WHERE id = ${raceId}`;
  } finally {
    await sql.end();
  }
}

// 指定利用者のウォレット残高と、対象レースのベット一覧を DB で直接検証する。
// UI の表示揺れに依存せず、金額の正しさはここで担保する。
// 表示名は重複しうるため利用者はログインIDで特定する。
// ベットは全件返し、件数の検証は呼び手が行う。1 行だけ拾うと別のベットを誤って検証しうる
export async function fetchSettlementState(eventId: string, raceId: string, loginId: string) {
  const sql = createSql();
  try {
    const [wallet] = await sql`
      SELECT w.balance FROM wallet w
      JOIN "user" u ON u.id = w.user_id
      WHERE u.login_id = ${loginId} AND w.event_id = ${eventId}
    `;
    const bets = await sql`
      SELECT b.status, b.payout FROM bet b
      JOIN "user" u ON u.id = b.user_id
      WHERE u.login_id = ${loginId} AND b.race_id = ${raceId}
      ORDER BY b.created_at
    `;
    return {
      balance: wallet ? Number(wallet.balance) : null,
      bets: bets.map((b) => ({ status: String(b.status), payout: Number(b.payout ?? 0) })),
    };
  } finally {
    await sql.end();
  }
}
