export const exampleEmail = "mei@example.com";
export const examplePassword = "DemoPass8!";
export type AuthStep =
  | "password"
  | "mail"
  | "signup"
  | "otp"
  | "consent"
  | "terms"
  | "privacy"
  | "bind"
  | "bindMail"
  | "googleWait"
  | "googleCheck"
  | "googleCancel"
  | "googleInvalid"
  | "googleDown"
  | "opening"
  | "openFail"
  | "closed"
  | "pickSpace"
  | "noSpace"
  | "newSpace"
  | "returnSpace";
export type AuthFlow = "login" | "signup" | "bind";
export type Challenge = {
  address: string;
  issued: number;
  attempts: number;
  serial: number;
};
export const normalizeEmail = (value: string) => value.trim().toLowerCase();
export const validEmail = (value: string) =>
  /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizeEmail(value));
export const signupPasswordError = (value: string) =>
  value.length > 25
    ? "longPwd"
    : value.length < 6
      ? "shortPwd"
      : /^[a-zA-Z0-9+=_.@#&^*\-]+$/.test(value)
        ? ""
        : "charsPwd";
export const maskEmail = (value: string) =>
  value ? `${value[0]}•••@${value.split("@")[1] ?? ""}` : "";
export const makeChallenge = (
  email: string,
  now: number,
  serial = 0,
): Challenge => ({
  address: normalizeEmail(email),
  issued: now,
  attempts: 5,
  serial,
});
export function clock(c: Challenge, now: number) {
  const elapsed = Math.max(0, Math.floor((now - c.issued) / 1000));
  return {
    ttl: Math.max(0, 300 - elapsed),
    cooldown: Math.max(0, 60 - elapsed),
  };
}
export function verifyCode(
  c: Challenge,
  email: string,
  code: string,
  now: number,
) {
  if (normalizeEmail(email) !== c.address || !clock(c, now).ttl)
    return "expired";
  if (!c.attempts) return "limit";
  return code === String(123456 + c.serial)
    ? "ok"
    : c.attempts === 1
      ? "limit"
      : "wrong";
}
const steps: Record<string, AuthStep> = {
  "MAIL-ENTRY": "mail",
  "MOBILE-EMAIL": "mail",
  "MAIL-ENTRY-DARK": "mail",
  "SIGNUP-PASSWORD": "signup",
  "GOOGLE-VERIFY-PASSWORD": "bind",
  "GOOGLE-VERIFY-ERROR": "bind",
  "GOOGLE-VERIFY-SEND": "bindMail",
  "READ-TERMS": "terms",
  "JA-TERMS": "terms",
  "READ-PRIVACY": "privacy",
  "JA-PRIVACY": "privacy",
  "OPEN-PENDING": "opening",
  "OPEN-FAILED": "openFail",
  "SPACE-NEW": "newSpace",
  "JA-SPACE": "newSpace",
  "SPACE-RETURN": "returnSpace",
  "SPACE-PICK": "pickSpace",
  "SPACE-NONE": "noSpace",
  "OPEN-CLOSED": "closed",
  "GOOGLE-WAITING": "googleWait",
  "GOOGLE-CHECKING": "googleCheck",
  "GOOGLE-CANCELLED": "googleCancel",
  "GOOGLE-INVALID": "googleInvalid",
  "GOOGLE-UNAVAILABLE": "googleDown",
};
export function startingStep(board: string): AuthStep {
  if (steps[board]) return steps[board];
  if (board.includes("CONSENT")) return "consent";
  if (/CODE|MAIL-(WAIT|RESEND|VERIFY|WRONG|EXPIRED|LIMIT)/.test(board))
    return "otp";
  if (board.startsWith("MAIL-")) return "mail";
  return "password";
}
export const boardIssues: Record<string, string> = {
  "MAIL-FORMAT": "invalidEmail",
  "MAIL-FAIL": "sendFail",
  "MAIL-UNKNOWN": "unknown",
  "MAIL-CHANGE": "changed",
  "MAIL-TEMP": "temp",
  "MAIL-WRONG": "wrong",
  "MAIL-EXPIRED": "expired",
  "MAIL-LIMIT": "limit",
  "PWD-INVALID": "invalidPwd",
  "PWD-STOPPED": "stopped",
  "GOOGLE-VERIFY-ERROR": "bindWrong",
  "CONSENT-UPDATED": "updated",
  "CONSENT-FAILED": "readFail",
  "CONSENT-LOADING": "reading",
};
