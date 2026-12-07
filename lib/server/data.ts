import "server-only";
import { and, desc, eq, inArray } from "drizzle-orm";
import { db } from "@/lib/db";
import { attendanceEvents, batches, batchStudents, centres, messages, sessions, students, users } from "@/db/schema";
import { sessionKey } from "@/lib/attendance";
import { todayIST } from "@/lib/time";
import type { AppState, Batch, Centre, CentreData, Session, Student } from "@/lib/types";

export const DEFAULT_ALERTS: Centre["alerts"] = { arrived: true, not_arrived: true, left_early: true, class_ended: true };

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

export function toStudent(row: typeof students.$inferSelect, batchIds: string[] = []): Student {
  return {
    id: row.id,
    name: row.name,
    parentName: row.parentName,
    parentPhone: row.parentPhone,
    parentPhone2: row.parentPhone2,
    optIn: row.optInStatus,
    batchIds,
    archived: row.archived,
  };
}

/** Loads everything the screens need for one centre. Every query is filtered by centre. */
export async function loadCentreData(centreId: string): Promise<CentreData> {
  const date = todayIST();
  const [[centreRow], batchRows, studentRows, links, sessionRows, messageRows] = await Promise.all([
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
      .where(and(eq(batches.centreId, centreId), eq(sessions.date, date))),
    db
      .select({ m: messages, studentName: students.name })
      .from(messages)
      .leftJoin(students, eq(students.id, messages.studentId))
      .where(eq(messages.centreId, centreId))
      .orderBy(desc(messages.createdAt))
      .limit(200),
  ]);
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
      events: eventRows
        .filter((e) => e.sessionId === s.id)
        .map((e) => ({ id: e.id, studentId: e.studentId, type: e.type, at: e.eventTime.toISOString(), messageSent: e.messageSent })),
    };
  }

  return {
    centre: toCentre(centreRow),
    batches: batchRows.map(toBatch),
    students: studentRows.map((r) => toStudent(r, batchIdsByStudent.get(r.id))),
    sessions: sessionMap,
    messages: messageRows.map(({ m, studentName }) => ({
      id: m.id,
      at: m.createdAt.toISOString(),
      template: m.template as CentreData["messages"][number]["template"],
      studentName: studentName ?? "",
      toPhone: m.toPhone,
      text: m.body,
      status: m.status,
    })),
  };
}

export async function loadAppState(userId: string, centreId: string): Promise<AppState> {
  const [[user], data] = await Promise.all([
    db.select().from(users).where(eq(users.id, userId)),
    loadCentreData(centreId),
  ]);
  if (!user) return null;
  return { account: { id: user.id, name: user.name ?? "", email: user.email, phone: user.phone }, data };
}
