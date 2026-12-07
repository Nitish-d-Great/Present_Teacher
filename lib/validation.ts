import { normalizeIndianMobile } from "./studentImport";

export type LoginId = { kind: "email"; value: string } | { kind: "phone"; value: string };

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** The login box accepts either an email address or an Indian mobile number. */
export function parseLoginId(raw: string): LoginId | null {
  const v = raw.trim();
  if (!v) return null;
  if (v.includes("@")) return EMAIL_RE.test(v) ? { kind: "email", value: v.toLowerCase() } : null;
  const phone = normalizeIndianMobile(v);
  return phone ? { kind: "phone", value: phone } : null;
}

export const MIN_PASSWORD_LENGTH = 8;

export function passwordProblem(password: string): string | null {
  if (password.length < MIN_PASSWORD_LENGTH) return `Password must be at least ${MIN_PASSWORD_LENGTH} characters`;
  if (password.length > 72) return "Password is too long (72 characters max)";
  return null;
}
