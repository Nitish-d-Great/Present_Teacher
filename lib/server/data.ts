import "server-only";
import { and, asc, desc, eq, gt, gte, inArray, isNotNull, or, sql } from "drizzle-orm";
import { db } from "@/lib/db";
import { attendanceEvents, batches, batchStudents, centres, holidays, messages, parentLinks, sessions, students, users } from "@/db/schema";
import { sessionKey } from "@/lib/attendance";
import { isAdminEmail } from "./adminList";
import { todayIST } from "@/lib/time";
import type { AppState, Batch, Centre, CentreData, Session, Student } from "@/lib/types";

export const DEFAULT_ALERTS: Centre["alerts"] = { arrived: true, not_arrived: true, left_early: true, class_ended: true, class_cancelled: true };

export function toCentre(row: typeof centres.$inferSelect): Centre {
  return {
    name: row.name,
    city: row.city ?? "",
    language: row.language,
    notArrivedDelayMin: row.notArrivedDelayMin,
    alerts: { ...DEFAULT_ALERTS, ...(row.alertsEnabled ?? {}) },
  };
}

export function toBatch(row: typeof batches.$inferSelect): Batch {
  return {
    id: row.id,
    name: row.name,
    subject: row.subject,
    days: row.daysOfWeek,
    start: row.startTime.slice(0, 5),
    end: row.endTime.slice(0, 5),
    archived: row.archived,
  };
}

export function toStudent(row: typeof students.$inferSelect, batchIds: string[] = [], linkedParents = 0): Student {
  return {
    id: row.id,
    name: row.name,
    parentName: row.parentName,
    parentPhone: row.parentPhone,
    parentPhone2: row.parentPhone2,
    optIn: row.optInStatus,
    batchIds,
    archived: row.archived,
    linkedParents,
  };
}

/** Loads everything the screens need for one centre. Every query is filtered by centre. */
export async function loadCentreData(centreId: string): Promise<CentreData> {
  const date = todayIST();
  const [[centreRow], batchRows, studentRows, links, sessionRows, messageRows, linkCounts, staffRows, holidayRows] = await Promise.all([
    db.select().from(centres).where(eq(centres.id, centreId)),
    db.select().from(batches).where(eq(batches.centreId, centreId)),
    db.select().from(students).where(eq(students.centreId, centreId)),
    db
      .select({ batchId: batchStudents.batchId, studentId: batchStudents.studentId })
      .from(batchStudents)
      .innerJoin(students, eq(students.id, batchStudents.studentId))
      .where(eq(students.centreId, centreId)),
    db
      .select({ s: sessions })
      .from(sessions)
      .innerJoin(batches, eq(batches.id, sessions.batchId))
      // Today's classes, plus later days whose time was changed (shown on the Batches screen).
      .where(and(eq(batches.centreId, centreId), or(eq(sessions.date, date), and(gt(sessions.date, date), isNotNull(sessions.startTime))))),
    db
      .select({ m: messages, studentName: students.name })
      .from(messages)
      .leftJoin(students, eq(students.id, messages.studentId))
      .where(eq(messages.centreId, centreId))
      .orderBy(desc(messages.createdAt))
      .limit(200),
    db
      .select({ studentId: parentLinks.studentId, n: sql<number>`count(*)::int` })
      .from(parentLinks)
      .innerJoin(students, eq(students.id, parentLinks.studentId))
      .where(and(eq(students.centreId, centreId), eq(parentLinks.active, true)))
      .groupBy(parentLinks.studentId),
    db.select({ id: users.id, name: users.name }).from(users).where(eq(users.centreId, centreId)),
    db
      .select()
      .from(holidays)
      .where(and(eq(holidays.centreId, centreId), gte(holidays.date, date)))
      .orderBy(asc(holidays.date)),
  ]);
  const linked = new Map(linkCounts.map((l) => [l.studentId, l.n]));
  if (!centreRow) throw new Error("Centre not found");

  const sessionIds = sessionRows.map((r) => r.s.id);
  const eventRows = sessionIds.length
    ? await db
        .select()
        .from(attendanceEvents)
        .where(inArray(attendanceEvents.sessionId, sessionIds))
        .orderBy(attendanceEvents.recordedAt)
    : [];

  const batchIdsByStudent = new Map<string, string[]>();
  for (const l of links) batchIdsByStudent.set(l.studentId, [...(batchIdsByStudent.get(l.studentId) ?? []), l.batchId]);

  const sessionMap: Record<string, Session> = {};
  for (const { s } of sessionRows) {
    sessionMap[sessionKey(s.batchId, s.date)] = {
      batchId: s.batchId,
      date: s.date,
      status: s.status,
      endedAt: s.endedAt?.toISOString() ?? null,
      notArrivedSent: s.notArrivedSent,
      start: s.startTime?.slice(0, 5) ?? null,
      end: s.endTime?.slice(0, 5) ?? null,
      rescheduledAt: s.rescheduledAt?.toISOString() ?? null,
      events: eventRows
        .filter((e) => e.sessionId === s.id)
        .map((e) => ({ id: e.id, studentId: e.studentId, type: e.type, at: e.eventTime.toISOString(), messageSent: e.messageSent, by: e.recordedBy })),
    };
  }

  return {
    centre: toCentre(centreRow),
    batches: batchRows.map(toBatch),
    students: studentRows.map((r) => {
      const s = toStudent(r, batchIdsByStudent.get(r.id), linked.get(r.id) ?? 0);
      // "Confirmed" only means something if a parent is actually connected (old sample data may say otherwise).
      return s.optIn === "confirmed" && s.linkedParents === 0 ? { ...s, optIn: "pending" as const } : s;
    }),
    sessions: sessionMap,
    messages: messageRows.map(({ m, studentName }) => ({
      id: m.id,
      at: m.createdAt.toISOString(),
      template: m.template as CentreData["messages"][number]["template"],
      studentName: studentName ?? "",
      channel: m.channel,
      to: m.toLabel ?? m.toPhone ?? m.toChatId ?? "",
      text: m.body,
      status: m.status,
      error: m.error,
    })),
    staffNames: Object.fromEntries(staffRows.map((u) => [u.id, u.name ?? ""])),
    holidays: holidayRows.map((h) => ({ id: h.id, date: h.date, batchId: h.batchId, reason: h.reason, createdAt: h.createdAt.toISOString() })),
  };
}

/** Returns null (= show the login screen) if the login points to a user or centre that no longer exists. */
export async function loadAppState(userId: string, centreId: string): Promise<AppState> {
  const [user] = await db.select().from(users).where(eq(users.id, userId));
  if (!user || user.centreId !== centreId || user.disabledAt) return null;
  const [centre] = await db.select({ id: centres.id }).from(centres).where(eq(centres.id, centreId));
  if (!centre) return null;
  const data = await loadCentreData(centreId);
  return {
    account: { id: user.id, name: user.name ?? "", email: user.email, phone: user.phone, role: user.role === "owner" ? "owner" : "tutor", isAdmin: isAdminEmail(user.email) },
    data,
  };
}
