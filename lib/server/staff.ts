import "server-only";
import bcrypt from "bcryptjs";
import { and, asc, eq, isNull } from "drizzle-orm";
import { db } from "@/lib/db";
import { loginAttempts, users } from "@/db/schema";
import { parseLoginId, passwordProblem } from "@/lib/validation";
import type { StaffInput, StaffMember } from "@/lib/types";
import { DEMO_EMAIL, UserError } from "./accounts";

/** Everyone who can log in to this centre (removed staff are left out). */
export async function listStaff(centreId: string): Promise<StaffMember[]> {
  const rows = await db
    .select()
    .from(users)
    .where(and(eq(users.centreId, centreId), isNull(users.disabledAt)))
    .orderBy(asc(users.createdAt));
  return rows.map((u) => ({
    id: u.id,
    name: u.name ?? "",
    email: u.email,
    phone: u.phone,
    role: u.role === "owner" ? "owner" : "tutor",
  }));
}

async function notDemo(centreId: string) {
  const [demo] = await db.select({ centreId: users.centreId }).from(users).where(eq(users.email, DEMO_EMAIL));
  if (demo?.centreId === centreId) throw new UserError("Staff accounts can't be changed in the demo. Create your own centre to try this.");
}

/** The owner adds a tutor with a starting password, which the owner then shares with them. */
export async function addTutor(centreId: string, input: StaffInput): Promise<string> {
  await notDemo(centreId);
  const name = input.name.trim();
  const id = parseLoginId(input.loginId);
  if (!name) throw new UserError("Enter the tutor's name");
  if (!id) throw new UserError("Enter a valid email or 10-digit mobile number");
  const pw = passwordProblem(input.password);
  if (pw) throw new UserError(pw);

  const [taken] = await db
    .select({ id: users.id })
    .from(users)
    .where(id.kind === "email" ? eq(users.email, id.value) : eq(users.phone, id.value));
  if (taken) throw new UserError(`This ${id.kind === "email" ? "email" : "mobile number"} already has a Present Teacher account`);

  try {
    await db.insert(users).values({
      centreId,
      name,
      email: id.kind === "email" ? id.value : null,
      phone: id.kind === "phone" ? id.value : null,
      passwordHash: await bcrypt.hash(input.password, 10),
      role: "tutor",
    });
  } catch (e) {
    if (String((e as { cause?: { code?: string } })?.cause?.code ?? (e as { code?: string })?.code) === "23505") {
      throw new UserError("This email or mobile number already has a Present Teacher account");
    }
    throw e;
  }
  return `${name} added. Share their login details with them`;
}

async function tutorInCentre(centreId: string, userId: string) {
  const [u] = await db
    .select()
    .from(users)
    .where(and(eq(users.id, userId), eq(users.centreId, centreId), isNull(users.disabledAt)));
  if (!u) throw new UserError("Staff member not found");
  if (u.role === "owner") throw new UserError("The owner's account can't be changed here");
  return u;
}

/** The owner sets a new password for a tutor who forgot theirs. */
export async function resetTutorPassword(centreId: string, userId: string, password: string): Promise<string> {
  await notDemo(centreId);
  const u = await tutorInCentre(centreId, userId);
  const pw = passwordProblem(password);
  if (pw) throw new UserError(pw);
  await db.update(users).set({ passwordHash: await bcrypt.hash(password, 10) }).where(eq(users.id, u.id));
  // Clear any lockout so they can log in straight away.
  const ids = [u.email, u.phone].filter((x): x is string => !!x);
  for (const identifier of ids) await db.delete(loginAttempts).where(eq(loginAttempts.identifier, identifier));
  return `New password set for ${u.name ?? "the tutor"}`;
}

/** Removes a tutor: they're logged out and can't log in again. Their past marks keep their name. */
export async function removeTutor(centreId: string, userId: string): Promise<string> {
  await notDemo(centreId);
  const u = await tutorInCentre(centreId, userId);
  await db.update(users).set({ disabledAt: new Date() }).where(eq(users.id, u.id));
  return `${u.name ?? "Tutor"} removed`;
}
