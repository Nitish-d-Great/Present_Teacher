import "server-only";
import bcrypt from "bcryptjs";
import { and, eq, lt, sql } from "drizzle-orm";
import { db } from "@/lib/db";
import { attendanceEvents, batches, batchStudents, centres, loginAttempts, sessions, students, users } from "@/db/schema";
import { dayOfWeekIST, todayIST } from "@/lib/time";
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
  if (input.acceptTerms !== true) throw new UserError("Please tick the box to agree to the Terms of Use and Privacy Policy");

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
        termsAcceptedAt: new Date(),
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
/** The centre was suspended by the Present Teacher team. Only raised after a correct password. */
export class CentreSuspendedError extends Error {}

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

  if (!ok || !user || !user.centreId || user.disabledAt) {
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
  const [centre] = await db.select({ status: centres.status }).from(centres).where(eq(centres.id, user.centreId));
  if (centre?.status === "suspended") throw new CentreSuspendedError();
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
        // Sample parents aren't real Telegram users, so nobody starts connected.
        optInStatus: s.optIn === "opted_out" ? ("opted_out" as const) : ("pending" as const),
        telegramCode: crypto.randomUUID().replace(/-/g, "").slice(0, 16),
      })),
    ),
    db.insert(batchStudents).values(sample.flatMap((s) => s.batchIds.map((b) => ({ batchId: idMap.get(b)!, studentId: s.newId })))),
  ]);
}

/** The shared demo account, created with sample data (and 3 weeks of past attendance) the first time it's used. */
export async function ensureDemoAccount(): Promise<void> {
  const [existing] = await db.select({ centreId: users.centreId }).from(users).where(eq(users.email, DEMO_EMAIL));
  if (existing?.centreId) {
    await ensureDemoHistory(existing.centreId);
    return;
  }
  const user = await createAccount({
    name: "Demo Tutor",
    loginId: DEMO_EMAIL,
    password: DEMO_PASSWORD,
    centreName: "Sharma Classes",
    city: "Kanpur",
    language: "both",
    acceptTerms: true,
  });
  await seedSampleData(user.centreId);
  await ensureDemoHistory(user.centreId);
}

// Small deterministic random generator, so the demo history looks the same every time it's created.
function seeded(seed: number) {
  let x = seed || 1;
  return () => {
    x = (x * 1103515245 + 12345) % 2147483648;
    return x / 2147483648;
  };
}

/** IST date + "16:05" → Date */
function istDate(date: string, minutes: number): Date {
  const [y, m, d] = date.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d, 0, minutes) - 330 * 60_000);
}

/**
 * Demo only: fills the last 21 days with realistic attendance so Reports has something to show.
 * Runs once (skipped if the centre already has any class before today).
 */
async function ensureDemoHistory(centreId: string): Promise<void> {
  const today = todayIST();
  const [past] = await db
    .select({ n: sql<number>`count(*)::int` })
    .from(sessions)
    .innerJoin(batches, eq(batches.id, sessions.batchId))
    .where(and(eq(batches.centreId, centreId), lt(sessions.date, today)));
  if ((past?.n ?? 0) > 0) return;

  const [batchRows, roster, [user]] = await Promise.all([
    db.select().from(batches).where(and(eq(batches.centreId, centreId), eq(batches.archived, false))),
    db
      .select({ batchId: batchStudents.batchId, studentId: batchStudents.studentId, optIn: students.optInStatus })
      .from(batchStudents)
      .innerJoin(students, eq(students.id, batchStudents.studentId))
      .where(and(eq(students.centreId, centreId), eq(students.archived, false))),
    db.select({ id: users.id }).from(users).where(eq(users.centreId, centreId)),
  ]);
  const rand = seeded(42);
  const sessionValues: (typeof sessions.$inferInsert)[] = [];
  const eventValues: (typeof attendanceEvents.$inferInsert)[] = [];

  for (let back = 21; back >= 1; back--) {
    const day = new Date(Date.now() - back * 24 * 60 * 60 * 1000);
    const date = todayIST(day);
    const dow = dayOfWeekIST(day);
    for (const b of batchRows) {
      if (!b.daysOfWeek.includes(dow) || !roster.some((r) => r.batchId === b.id)) continue;
      const [sh, sm] = b.startTime.split(":").map(Number);
      const [eh, em] = b.endTime.split(":").map(Number);
      const start = sh * 60 + sm;
      const end = eh * 60 + em;
      const sessionId = crypto.randomUUID();
      if (rand() < 0.05) {
        sessionValues.push({ id: sessionId, batchId: b.id, date, status: "cancelled" });
        continue;
      }
      sessionValues.push({ id: sessionId, batchId: b.id, date, status: "ended", endedAt: istDate(date, end), notArrivedSent: true });
      for (const r of roster.filter((x) => x.batchId === b.id)) {
        if (rand() < 0.12) continue; // absent
        const late = rand() < 0.15;
        const inAt = istDate(date, start + (late ? 12 + Math.floor(rand() * 15) : Math.floor(rand() * 9) - 4));
        const sent = r.optIn === "confirmed";
        eventValues.push({ sessionId, studentId: r.studentId, type: "in", eventTime: inAt, recordedAt: inAt, recordedBy: user?.id, clientEventId: crypto.randomUUID(), messageSent: sent });
        if (rand() < 0.07) {
          const outAt = istDate(date, end - 20 - Math.floor(rand() * 30));
          eventValues.push({ sessionId, studentId: r.studentId, type: "out_early", eventTime: outAt, recordedAt: outAt, recordedBy: user?.id, clientEventId: crypto.randomUUID(), messageSent: sent });
        }
      }
    }
  }
  if (!sessionValues.length) return;
  // Students must exist before the history starts, or the reports would (correctly) leave those days out.
  await db.batch([
    db.update(students).set({ createdAt: new Date(Date.now() - 30 * 24 * 60 * 60 * 1000) }).where(eq(students.centreId, centreId)),
    db.insert(sessions).values(sessionValues),
    ...(eventValues.length ? [db.insert(attendanceEvents).values(eventValues)] : []),
  ]);
}

export async function centreHasBatches(centreId: string): Promise<boolean> {
  const [row] = await db.select({ n: sql<number>`count(*)::int` }).from(batches).where(eq(batches.centreId, centreId));
  return (row?.n ?? 0) > 0;
}


async function ownAccount(userId: string, currentPassword: string) {
  const [user] = await db.select().from(users).where(eq(users.id, userId));
  if (!user) throw new UserError("Account not found");
  if (user.email === DEMO_EMAIL) throw new UserError("The demo account can't be changed. Create your own centre to try this.");
  if (!(await bcrypt.compare(currentPassword, user.passwordHash))) throw new UserError("Your current password is wrong");
  return user;
}

/** Changes your own password (needs the current one). */
export async function changePassword(userId: string, currentPassword: string, newPassword: string): Promise<string> {
  const pw = passwordProblem(newPassword);
  if (pw) throw new UserError(pw);
  const user = await ownAccount(userId, currentPassword);
  await db.update(users).set({ passwordHash: await bcrypt.hash(newPassword, 10) }).where(eq(users.id, user.id));
  return "Password changed";
}

/** Adds or changes your login email, so you can reset a forgotten password by email. Needs your password. */
export async function changeEmail(userId: string, rawEmail: string, currentPassword: string): Promise<string> {
  const id = parseLoginId(rawEmail);
  if (!id || id.kind !== "email") throw new UserError("Enter a valid email address");
  const user = await ownAccount(userId, currentPassword);
  if (user.email === id.value) return "Email saved";
  const [taken] = await db.select({ id: users.id }).from(users).where(eq(users.email, id.value));
  if (taken) throw new UserError("This email already has a Present Teacher account");
  try {
    await db.update(users).set({ email: id.value }).where(eq(users.id, user.id));
  } catch (e) {
    if (String((e as { cause?: { code?: string } })?.cause?.code ?? (e as { code?: string })?.code) === "23505") {
      throw new UserError("This email already has a Present Teacher account");
    }
    throw e;
  }
  return "Email saved. You can now log in with it too";
}
