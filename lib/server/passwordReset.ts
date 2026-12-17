import "server-only";
import bcrypt from "bcryptjs";
import { createHmac, timingSafeEqual } from "node:crypto";
import { eq, inArray } from "drizzle-orm";
import { db } from "@/lib/db";
import { loginAttempts, users } from "@/db/schema";
import { parseLoginId, passwordProblem } from "@/lib/validation";
import { DEMO_EMAIL, UserError } from "./accounts";
import { emailConfigured, sendEmail } from "./email";

const LINK_MINUTES = 60;
const MAX_REQUESTS = 3; // per email address, every 15 minutes
const WINDOW_MINUTES = 15;

/**
 * Reset links carry the user id and an expiry, signed with AUTH_SECRET together with the current
 * password hash. Once the password changes the hash changes, so each link works only once and
 * no table of tokens is needed.
 */
function sign(payload: string, passwordHash: string): string {
  const secret = process.env.AUTH_SECRET;
  if (!secret) throw new Error("AUTH_SECRET is not set");
  return createHmac("sha256", secret).update(`password-reset:${payload}:${passwordHash}`).digest("base64url");
}

export function makeResetToken(userId: string, passwordHash: string, now = Date.now()): string {
  const payload = Buffer.from(JSON.stringify({ u: userId, e: now + LINK_MINUTES * 60_000 })).toString("base64url");
  return `${payload}.${sign(payload, passwordHash)}`;
}

/** Returns the user the link belongs to, or null if it's wrong, expired or already used. */
export async function checkResetToken(token: string) {
  const [payload, sig] = token.split(".");
  if (!payload || !sig) return null;
  let data: { u?: unknown; e?: unknown };
  try {
    data = JSON.parse(Buffer.from(payload, "base64url").toString());
  } catch {
    return null;
  }
  if (typeof data.u !== "string" || typeof data.e !== "number" || data.e < Date.now()) return null;
  if (!/^[0-9a-f-]{36}$/.test(data.u)) return null;
  const [user] = await db.select().from(users).where(eq(users.id, data.u));
  if (!user || !user.centreId || user.disabledAt) return null;
  const expected = Buffer.from(sign(payload, user.passwordHash));
  const given = Buffer.from(sig);
  if (expected.length !== given.length || !timingSafeEqual(expected, given)) return null;
  return user;
}

/** True if this address has asked for too many links recently (stops someone flooding an inbox). */
async function tooManyRequests(email: string): Promise<boolean> {
  const key = `reset:${email}`;
  const now = new Date();
  const [row] = await db.select().from(loginAttempts).where(eq(loginAttempts.identifier, key));
  if (row?.lockedUntil && row.lockedUntil > now) {
    if (row.failures >= MAX_REQUESTS) return true;
    await db.update(loginAttempts).set({ failures: row.failures + 1 }).where(eq(loginAttempts.identifier, key));
    return false;
  }
  const windowEnd = new Date(now.getTime() + WINDOW_MINUTES * 60_000);
  await db
    .insert(loginAttempts)
    .values({ identifier: key, failures: 1, lockedUntil: windowEnd })
    .onConflictDoUpdate({ target: loginAttempts.identifier, set: { failures: 1, lockedUntil: windowEnd } });
  return false;
}

/**
 * Emails a reset link if an account uses this address. The answer is the same either way,
 * so the form can't be used to find out who has an account.
 */
export async function requestPasswordReset(rawEmail: string, siteUrl: string): Promise<void> {
  const id = parseLoginId(rawEmail);
  if (!id) throw new UserError("Enter your email address");
  if (id.kind !== "email") {
    throw new UserError("Password reset works by email. If you log in with a mobile number, ask your centre owner to set a new password for you.");
  }
  if (!emailConfigured()) {
    if (process.env.NODE_ENV !== "development") throw new UserError("Password reset by email isn't set up yet. Please contact support.");
  }
  if (id.value === DEMO_EMAIL || (await tooManyRequests(id.value))) return;

  const [user] = await db.select().from(users).where(eq(users.email, id.value));
  if (!user || !user.centreId || user.disabledAt) return;

  const link = `${siteUrl.replace(/\/$/, "")}/reset-password?token=${makeResetToken(user.id, user.passwordHash)}`;
  if (!emailConfigured()) {
    console.log(`[email] not configured; password reset link for ${id.value}: ${link}`);
    return;
  }
  const name = user.name ? ` ${user.name}` : "";
  await sendEmail(
    id.value,
    "Reset your Present Teacher password",
    `Hi${name},\n\nTo choose a new password, open this link within ${LINK_MINUTES} minutes:\n${link}\n\nIf you didn't ask for this, ignore this email. Your password stays the same.\n\nPresent Teacher`,
    `<p>Hi${escapeHtml(name)},</p><p>To choose a new password, open this link within ${LINK_MINUTES} minutes:</p>` +
      `<p><a href="${escapeHtml(link)}" style="display:inline-block;padding:12px 20px;background:#059669;color:#fff;border-radius:10px;text-decoration:none;font-weight:600">Choose a new password</a></p>` +
      `<p style="color:#64748b;font-size:13px">If you didn't ask for this, ignore this email. Your password stays the same.</p><p>Present Teacher</p>`,
  );
}

/** Sets the new password from a reset link. Returns the login id to sign in with. */
export async function resetPassword(token: string, password: string): Promise<string> {
  const user = await checkResetToken(token);
  if (!user) throw new UserError("This link has expired or was already used. Please ask for a new one.");
  const pw = passwordProblem(password);
  if (pw) throw new UserError(pw);
  await db.update(users).set({ passwordHash: await bcrypt.hash(password, 10) }).where(eq(users.id, user.id));
  const ids = [user.email, user.phone].filter((x): x is string => !!x);
  if (ids.length) await db.delete(loginAttempts).where(inArray(loginAttempts.identifier, ids));
  return (user.email ?? user.phone)!;
}

function escapeHtml(s: string): string {
  return s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);
}
