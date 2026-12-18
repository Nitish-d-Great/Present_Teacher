import "server-only";
import { and, between, eq, inArray } from "drizzle-orm";
import { db } from "@/lib/db";
import { attendanceEvents, batches, batchHistory, batchStudents, sessions, students } from "@/db/schema";
import { monthRange, type BatchPeriod, type ReportData } from "@/lib/reports";
import { todayIST } from "@/lib/time";
import type { Session } from "@/lib/types";
import { toBatch, toStudent } from "./data";
import { UserError } from "./accounts";

export function validMonth(month: string): boolean {
  return /^\d{4}-(0[1-9]|1[0-2])$/.test(month);
}

/** Loads one month of attendance for a centre. Includes archived batches and students so history stays complete. */
export async function loadReport(centreId: string, month: string): Promise<ReportData> {
  if (!validMonth(month)) throw new UserError("Invalid month");
  const [from, to] = monthRange(month);
  return { month, ...(await loadAttendance(centreId, from, to)) };
}

/** Attendance for a centre between two dates (YYYY-MM-DD, inclusive). */
export async function loadAttendance(centreId: string, from: string, to: string): Promise<Omit<ReportData, "month">> {
  const [batchRows, studentRows, links, history, sessionRows] = await Promise.all([
    db.select().from(batches).where(eq(batches.centreId, centreId)),
    db.select().from(students).where(eq(students.centreId, centreId)),
    db
      .select({ batchId: batchStudents.batchId, studentId: batchStudents.studentId, joinedOn: batchStudents.joinedOn })
      .from(batchStudents)
      .innerJoin(students, eq(students.id, batchStudents.studentId))
      .where(eq(students.centreId, centreId)),
    db
      .select({ h: batchHistory })
      .from(batchHistory)
      .innerJoin(students, eq(students.id, batchHistory.studentId))
      .where(eq(students.centreId, centreId)),
    db
      .select({ s: sessions })
      .from(sessions)
      .innerJoin(batches, eq(batches.id, sessions.batchId))
      .where(and(eq(batches.centreId, centreId), between(sessions.date, from, to))),
  ]);

  const ids = sessionRows.map((r) => r.s.id);
  const eventRows = ids.length
    ? await db.select().from(attendanceEvents).where(inArray(attendanceEvents.sessionId, ids)).orderBy(attendanceEvents.recordedAt)
    : [];

  const batchIdsByStudent = new Map<string, string[]>();
  for (const l of links) batchIdsByStudent.set(l.studentId, [...(batchIdsByStudent.get(l.studentId) ?? []), l.batchId]);
  // Current batches (from the day they joined) and past ones (until the day they left).
  const periods = new Map<string, BatchPeriod[]>();
  const addPeriod = (studentId: string, p: BatchPeriod) => periods.set(studentId, [...(periods.get(studentId) ?? []), p]);
  for (const l of links) addPeriod(l.studentId, { batchId: l.batchId, from: l.joinedOn, to: null });
  for (const { h } of history) addPeriod(h.studentId, { batchId: h.batchId, from: h.joinedOn, to: h.leftOn });

  const reportSessions: Session[] = sessionRows.map(({ s }) => ({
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
      .map((e) => ({ id: e.id, studentId: e.studentId, type: e.type, at: e.eventTime.toISOString(), messageSent: e.messageSent })),
  }));

  return {
    batches: batchRows.map(toBatch),
    students: studentRows.map((r) => ({
      ...toStudent(r, batchIdsByStudent.get(r.id)),
      addedOn: todayIST(r.createdAt),
      periods: periods.get(r.id) ?? [],
    })),
    sessions: reportSessions,
  };
}
