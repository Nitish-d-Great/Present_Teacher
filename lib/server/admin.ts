import "server-only";
import { and, desc, eq, gte, inArray, isNull, sql } from "drizzle-orm";
import { auth } from "@/auth";
import { db } from "@/lib/db";
import { attendanceEvents, batches, centres, messages, parentLinks, sessions, students, users } from "@/db/schema";
import { UserError } from "./accounts";
import { isAdminEmail } from "./adminList";

/** The admin panel is for the Present Teacher team (see adminList.ts). */

/** The logged-in admin, or null. Re-reads the user, so a removed or disabled login stops working at once. */
export async function currentAdmin(): Promise<{ id: string; email: string } | null> {
  const session = await auth();
  const id = session?.user?.id;
  if (!id) return null;
  const [u] = await db.select({ id: users.id, email: users.email }).from(users).where(and(eq(users.id, id), isNull(users.disabledAt)));
  return u?.email && isAdminEmail(u.email) ? { id: u.id, email: u.email } : null;
}

export type AdminCentre = {
  id: string;
  name: string;
  city: string;
  createdAt: string;
  plan: "trial" | "paid";
  trialEndsAt: string | null;
  status: "active" | "suspended";
  owner: { name: string; email: string | null; phone: string | null } | null;
  students: number;
  batches: number;
  staff: number; // logins that can still log in, owner included
  connectedParents: number; // students with at least one parent connected
  messages30d: number; // sent to parents in the last 30 days
  marks7d: number; // attendance taps in the last 7 days
  lastActive: string | null; // last attendance tap
};

export type AdminOverview = { centres: AdminCentre[]; messagesThisMonth: number };

const byCentre = (rows: { centreId: string | null; n: number }[]) => new Map(rows.map((r) => [r.centreId ?? "", r.n]));

/** Every centre with its usage, newest first. A few grouped queries, not one per centre. */
export async function adminOverview(): Promise<AdminOverview> {
  const now = Date.now();
  const days30 = new Date(now - 30 * 86_400_000);
  const days7 = new Date(now - 7 * 86_400_000);
  const monthStart = new Date(new Date(now + 5.5 * 3600e3).toISOString().slice(0, 7) + "-01T00:00:00+05:30");
  const n = sql<number>`count(*)::int`;

  const [centreRows, owners, studentCounts, batchCounts, staffCounts, connected, msg30, marks7, lastActive, [month]] = await Promise.all([
    db.select().from(centres).orderBy(desc(centres.createdAt)),
    db.select().from(users).where(eq(users.role, "owner")),
    db.select({ centreId: students.centreId, n }).from(students).where(eq(students.archived, false)).groupBy(students.centreId),
    db.select({ centreId: batches.centreId, n }).from(batches).where(eq(batches.archived, false)).groupBy(batches.centreId),
    db.select({ centreId: users.centreId, n }).from(users).where(isNull(users.disabledAt)).groupBy(users.centreId),
    db
      .select({ centreId: students.centreId, n: sql<number>`count(distinct ${students.id})::int` })
      .from(parentLinks)
      .innerJoin(students, eq(students.id, parentLinks.studentId))
      .where(and(eq(parentLinks.active, true), eq(students.archived, false)))
      .groupBy(students.centreId),
    db
      .select({ centreId: messages.centreId, n })
      .from(messages)
      .where(and(gte(messages.createdAt, days30), inArray(messages.status, ["sent", "delivered", "read"])))
      .groupBy(messages.centreId),
    db
      .select({ centreId: batches.centreId, n })
      .from(attendanceEvents)
      .innerJoin(sessions, eq(sessions.id, attendanceEvents.sessionId))
      .innerJoin(batches, eq(batches.id, sessions.batchId))
      .where(gte(attendanceEvents.recordedAt, days7))
      .groupBy(batches.centreId),
    db
      .select({ centreId: batches.centreId, at: sql<Date>`max(${attendanceEvents.recordedAt})` })
      .from(attendanceEvents)
      .innerJoin(sessions, eq(sessions.id, attendanceEvents.sessionId))
      .innerJoin(batches, eq(batches.id, sessions.batchId))
      .groupBy(batches.centreId),
    db
      .select({ n })
      .from(messages)
      .where(and(gte(messages.createdAt, monthStart), inArray(messages.status, ["sent", "delivered", "read"]))),
  ]);

  const [s, b, st, c, m, k] = [studentCounts, batchCounts, staffCounts, connected, msg30, marks7].map(byCentre);
  const last = new Map(lastActive.map((r) => [r.centreId, r.at ? new Date(r.at).toISOString() : null]));
  return {
    messagesThisMonth: month?.n ?? 0,
    centres: centreRows.map((r) => {
      // The first owner, if a centre somehow has more than one.
      const o = owners.filter((u) => u.centreId === r.id).sort((x, y) => +x.createdAt - +y.createdAt)[0];
      return {
        id: r.id,
        name: r.name,
        city: r.city ?? "",
        createdAt: r.createdAt.toISOString(),
        plan: r.plan,
        trialEndsAt: r.trialEndsAt?.toISOString() ?? null,
        status: r.status,
        owner: o ? { name: o.name ?? "", email: o.email, phone: o.phone } : null,
        students: s.get(r.id) ?? 0,
        batches: b.get(r.id) ?? 0,
        staff: st.get(r.id) ?? 0,
        connectedParents: c.get(r.id) ?? 0,
        messages30d: m.get(r.id) ?? 0,
        marks7d: k.get(r.id) ?? 0,
        lastActive: last.get(r.id) ?? null,
      };
    }),
  };
}

async function updateCentre(centreId: string, set: Partial<typeof centres.$inferInsert>): Promise<void> {
  const done = await db.update(centres).set(set).where(eq(centres.id, centreId)).returning({ id: centres.id });
  if (!done.length) throw new UserError("Centre not found");
}

export const setCentreStatus = (centreId: string, status: "active" | "suspended") => updateCentre(centreId, { status });
export const setCentrePlan = (centreId: string, plan: "trial" | "paid") => updateCentre(centreId, { plan });

/** Adds 14 days to the trial, counting from today if it has already ended. */
export async function extendTrial(centreId: string, days = 14): Promise<void> {
  const [c] = await db.select({ trialEndsAt: centres.trialEndsAt }).from(centres).where(eq(centres.id, centreId));
  if (!c) throw new UserError("Centre not found");
  const from = Math.max(Date.now(), c.trialEndsAt?.getTime() ?? 0);
  await updateCentre(centreId, { trialEndsAt: new Date(from + days * 86_400_000), plan: "trial" });
}
