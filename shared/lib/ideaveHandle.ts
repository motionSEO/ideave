/** IDEAVE 아이디 규칙: 영문 소문자·숫자·마침표·밑줄 4~20자, 마침표로 시작·끝나지 않음. */
export const HANDLE_PATTERN = /^(?![.])(?!.*[.]$)[a-z0-9._]{4,20}$/;

export const HANDLE_RULE_MESSAGE = "영문 소문자·숫자·마침표·밑줄 4~20자로 입력해 주세요";

/** 다른 서비스 이름처럼 보이거나 운영용으로 남겨 둘 아이디 */
const RESERVED_HANDLES = new Set(["admin", "ideave", "root", "support", "help", "system", "official"]);

export function normalizeHandle(raw: string): string {
  return raw.trim().replace(/^@/, "").toLowerCase();
}

export function handleRuleError(handle: string): string | null {
  if (!HANDLE_PATTERN.test(handle)) {
    return HANDLE_RULE_MESSAGE;
  }
  if (RESERVED_HANDLES.has(handle)) {
    return "쓸 수 없는 아이디예요";
  }
  return null;
}

/**
 * Supabase Auth는 이메일로 계정을 구분하므로, 아이디 가입은 실제로 메일이 가지 않는 내부 주소로 저장한다.
 * (가입 시 서버가 이메일 확인을 끝낸 상태로 만들어서 메일이 발송되지 않는다.)
 */
export function handleToAuthEmail(handle: string): string {
  return `${handle}@id.ideave.app`;
}

export const PASSWORD_RULE_MESSAGE = "영문·숫자 포함 8자 이상";

export function passwordRuleError(password: string): string | null {
  if (password.length < 8 || !/[a-zA-Z]/.test(password) || !/[0-9]/.test(password)) {
    return PASSWORD_RULE_MESSAGE;
  }
  return null;
}
