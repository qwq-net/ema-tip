export const ROLES = {
  USER: 'USER',
  ADMIN: 'ADMIN',
  GUEST: 'GUEST',
  TIPSTER: 'TIPSTER',
  AI_TIPSTER: 'AI_TIPSTER',
  AI_USER: 'AI_USER',
} as const;

export type Role = (typeof ROLES)[keyof typeof ROLES];

export const ROLE_LABELS = {
  [ROLES.USER]: '一般ユーザー',
  [ROLES.ADMIN]: '管理者',
  [ROLES.GUEST]: 'ゲストアカウント',
  [ROLES.TIPSTER]: '予想屋',
  [ROLES.AI_TIPSTER]: 'AI予想屋',
  [ROLES.AI_USER]: 'AIユーザー',
} satisfies Record<Role, string>;

export const ROLE_COLORS = {
  [ROLES.ADMIN]: 'bg-blue-100 text-blue-700 border-blue-200',
  [ROLES.USER]: 'bg-green-100 text-green-700 border-green-200',
  [ROLES.GUEST]: 'bg-gray-100 text-gray-700 border-gray-200',
  [ROLES.TIPSTER]: 'bg-orange-100 text-orange-700 border-orange-200',
  [ROLES.AI_TIPSTER]: 'bg-purple-100 text-purple-700 border-purple-200',
  [ROLES.AI_USER]: 'bg-purple-100 text-purple-700 border-purple-200',
} satisfies Record<Role, string>;

/** 表示名に許可する文字。英数字・ひらがな・カタカナ・漢字のみで、空白・記号・絵文字は不可。 */
export const VALID_NAME_REGEX = /^[a-zA-Z0-9\u3040-\u309F\u30A0-\u30FF\u4E00-\u9FAF]+$/;

/** 表示名の最大文字数。ランキング等のレイアウト崩れ防止。 */
export const MAX_NAME_LENGTH = 20;

/**
 * 表示名として使えない理由を返す。使えるなら null。
 * オンボーディング・名前変更で共通に使う。表示名は重複してよく、一意性は問わない。
 */
export function getUserNameError(name: string): string | null {
  if (name.length === 0) return '名前を入力してください';
  if (name.length > MAX_NAME_LENGTH) return `名前は${MAX_NAME_LENGTH}文字以内にしてください`;
  if (!VALID_NAME_REGEX.test(name)) return '使えない文字が含まれています';
  return null;
}

/** ログインIDに許可する文字。読み上げと打ち間違いを避けるため英数字だけに絞る。 */
export const VALID_LOGIN_ID_REGEX = /^[a-zA-Z0-9]+$/;

export const MIN_LOGIN_ID_LENGTH = 3;
export const MAX_LOGIN_ID_LENGTH = 20;

/**
 * ログインIDとして妥当か。ゲスト登録の入力検証に使う。
 * 大文字小文字はどちらも通すが、照合時は区別しないため Taro と taro は同一IDとして扱われる。
 */
export function isValidLoginId(loginId: string): boolean {
  return (
    loginId.length >= MIN_LOGIN_ID_LENGTH && loginId.length <= MAX_LOGIN_ID_LENGTH && VALID_LOGIN_ID_REGEX.test(loginId)
  );
}
