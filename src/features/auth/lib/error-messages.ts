const WRONG_CREDENTIALS = 'IDまたはパスワードが違います';

const COMMON_ERROR_MESSAGES = {
  RateLimitExceeded: '時間をおいてお試しください',
} satisfies Record<string, string>;

/** ゲストログインの signIn エラーコードに対応する日本語メッセージ。 */
export const LOGIN_ERROR_MESSAGES = {
  ...COMMON_ERROR_MESSAGES,
  InvalidCredentials: WRONG_CREDENTIALS,
  CredentialsSignin: WRONG_CREDENTIALS,
  UserSetupIncomplete: 'アカウント設定が完了していません。管理者にお問い合わせください。',
  AccountDisabled: 'このアカウントは無効化されています',
} satisfies Record<string, string>;

/** ゲスト新規登録の signIn・事前バリデーションのエラーコードに対応する日本語メッセージ。 */
export const SIGNUP_ERROR_MESSAGES = {
  ...COMMON_ERROR_MESSAGES,
  InvalidGuestCode: '無効な招待コードです',
  InvalidLoginId: 'ログインIDは半角英数字3〜20文字です',
  LoginIdTaken: 'このログインIDは既に使用されています',
  CredentialsSignin: '入力内容を確認してください',
} satisfies Record<string, string>;

/** 試行回数の上限でIPがロックされている間の案内。 */
export function getIpLockMessage(remainingMinutes: number | undefined): string {
  return remainingMinutes
    ? `約${remainingMinutes}分後にもう一度お試しください`
    : COMMON_ERROR_MESSAGES.RateLimitExceeded;
}

/**
 * 認証エラーコードを利用者向けの日本語メッセージへ変換する。
 * messages に載っていないコードは fallback をそのまま返す。
 * IPロックの残り時間つきメッセージなど、コード単体で決まらないものは呼び手側で分岐する。
 */
export function getAuthErrorMessage(code: string, messages: Record<string, string>, fallback: string): string {
  return messages[code] ?? fallback;
}
