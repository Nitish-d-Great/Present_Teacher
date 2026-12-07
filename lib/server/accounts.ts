import "server-only";
import bcrypt from "bcryptjs";
import { eq, sql } from "drizzle-orm";
import { db } from "@/lib/db";
import { batches, batchStudents, centres, loginAttempts, students, users } from "@/db/schema";
import { parseLoginId, passwordProblem } from "@/lib/validation";
import { sampleBatches, sampleStudents } from "@/lib/sampleData";
import type { SignupInput } from "@/lib/types";
import { DEFAULT_ALERTS } from "./data";

export const DEMO_EMAIL = "demo@presentteacher.app";
export const DEMO_PASSWORD = "demo1234";

const MAX_FAILURES = 5;
const LOCK_MINUTES = 15;
const TRIAL_DAYS = 14;
// Compared against when the account doesn't exist, so a wrong email takes as long as a wrong password.
const DUMMY_HASH = bcrypt.hashSync("not-a-real-password", 10);

export class UserError extends Error {}

export type SessionUser = { id: string; name: string; centreId: string };

/** Creates the centre and its owner in one transaction. */
export async function createAccount(input: SignupInput): Promise<SessionUser> {
  const id = parseLoginId(input.loginId);
  if (!input.name.trim()) throw new UserError("Enter your name");
  if (!id) throw new UserError("Enter a valid email or 10-digit mobile number");
  const pw = passwordProblem(input.password);
  if (pw) throw new UserError(pw);
  if (!input.centreName.trim()) throw new UserError("Enter your coaching centre's name");

  const taken = await db
    .select({ id: users.id })
    .from(users)
    .where(id.kind === "email" ? eq(users.email, id.value) : eq(users.phone, id.value));
  if (taken.length) {
    throw new UserError(`An account with this ${id.kind === "email" ? "email" : "mobile number"} already exists. Log in instead.`);
  }

  const centreId = crypto.randomUUID();
  const userId = crypto.randomUUID();
  const passwordHash = await bcrypt.hash(input.password, 10);
  try {
    await db.batch([
      db.insert(centres).values({
        id: centreId,
        name: input.centreName.trim(),
        city: input.city.trim() || null,
        language: input.language,
        alertsEnabled: DEFAULT_ALERTS,
        trialEndsAt: new Date(Date.now() + TRIAL_DAYS * 24 * 60 * 60 * 1000),
      }),
      db.insert(users).values({
        id: userId,
        centreId,
        name: input.name.trim(),
        email: id.kind === "email" ? id.value : null,
        phone: id.kind === "phone" ? id.value : null,
        passwordHash,
        role: "owner",
      }),
    ]);
  } catch (e) {
    // Two sign-ups with the same email/mobile at the same moment: the unique index stops the second.
    if (String((e as { cause?: { code?: string } })?.cause?.code ?? (e as { code?: string })?.code) === "23505") {
      throw new UserError("An account with this email or mobile number already exists. Log in instead.");
    }
    throw e;
  }
  return { id: userId, name: input.name.trim(), centreId };
}

export class AccountLockedError extends Error {}

/** Checks a password. Returns the user, null for wrong details, or throws AccountLockedError. */
export async function verifyLogin(loginId: string, password: string): Promise<SessionUser | null> {
  const id = parseLoginId(loginId);
  if (!id || !password) return null;

  const [attempt] = await db.select().from(loginAttempts).where(eq(loginAttempts.identifier, id.value));
  if (attempt?.lockedUntil && attempt.lockedUntil > new Date()) throw new AccountLockedError();

  const [user] = await db
    .select()
    .from(users)
    .where(id.kind === "email" ? eq(users.email, id.value) : eq(users.phone, id.value));
  const ok = await bcrypt.compare(password, user?.passwordHash ?? DUMMY_HASH);

  if (!ok || !user || !user.centreId) {
    const failures = (attempt?.lockedUntil ? 0 : (attempt?.failures ?? 0)) + 1;
    const lock = failures >= MAX_FAILURES;
    await db
      .insert(loginAttempts)
      .values({ identifier: id.value, failures: lock ? 0 : failures, lockedUntil: lock ? new Date(Date.now() + LOCK_MINUTES * 60_000) : null })
      .onConflictDoUpdate({
        target: loginAttempts.identifier,
        set: { failures: lock ? 0 : failures, lockedUntil: lock ? new Date(Date.now() + LOCK_MINUTES * 60_000) : null },
      });
    if (lock) throw new AccountLockedError();
    return null;
  }

  if (attempt) await db.delete(loginAttempts).where(eq(loginAttempts.identifier, id.value));
  return { id: user.id, name: user.name ?? "", centreId: user.centreId };
}

/** Adds the sample batches and students to a centre (used by the demo and "load sample data"). */
export async function seedSampleData(centreId: string): Promise<void> {
  const idMap = new Map(sampleBatches().map((b) => [b.id, crypto.randomUUID()]));
  const sample = sampleStudents().map((s) => ({ ...s, newId: crypto.randomUUID() }));
  await db.batch([
    db.insert(batches).values(
      sampleBatches().map((b) => ({
        id: idMap.get(b.id)!,
        centreId,
        name: b.name,
        subject: b.subject,
        daysOfWeek: b.days,
        startTime: b.start,
        endTime: b.end,
      })),
    ),
    db.insert(students).values(
      sample.map((s) => ({
        id: s.newId,
        centreId,
        name: s.name,
        parentName: s.parentName,
        parentPhone: s.parentPhone,
        optInStatus: s.optIn,
        optInAt: s.optIn === "confirmed" ? new Date() : null,
      })),
    ),
    db.insert(batchStudents).values(sample.flatMap((s) => s.batchIds.map((b) => ({ batchId: idMap.get(b)!, studentId: s.newId })))),
  ]);
}

/** The shared demo account, created with sample data the first time it's used. */
export async function ensureDemoAccount(): Promise<void> {
  const [existing] = await db.select({ id: users.id }).from(users).where(eq(users.email, DEMO_EMAIL));
  if (existing) return;
  const user = await createAccount({
    name: "Demo Tutor",
    loginId: DEMO_EMAIL,
    password: DEMO_PASSWORD,
    centreName: "Sharma Classes",
    city: "Kanpur",
    language: "both",
  });
  await seedSampleData(user.centreId);
}

export async function centreHasBatches(centreId: string): Promise<boolean> {
  const [row] = await db.select({ n: sql<number>`count(*)::int` }).from(batches).where(eq(batches.centreId, centreId));
  return (row?.n ?? 0) > 0;
}

