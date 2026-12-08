import "server-only";
import { and, eq, inArray } from "drizzle-orm";
import type { BatchItem } from "drizzle-orm/batch";
import { db } from "@/lib/db";
import { batches, batchStudents, centres, messages, students } from "@/db/schema";
import { planParentMessages } from "@/lib/messaging";
import { normalizeIndianMobile, planStudentImport, studentKey } from "@/lib/studentImport";
import type { BatchInput, NewStudentInput, OptIn } from "@/lib/types";
import { toCentre, toStudent } from "./data";
import { UserError } from "./accounts";
import { messageRows } from "./attendance";

async function centreOf(centreId: string) {
  const [row] = await db.select().from(centres).where(eq(centres.id, centreId));
  if (!row) throw new UserError("Centre not found");
  return toCentre(row);
}

/** Keeps only batch ids that belong to this centre, so a crafted request can't link to another centre's batch. */
async function ownBatchIds(centreId: string, ids: string[]): Promise<string[]> {
  if (!ids.length) return [];
  const rows = await db
    .select({ id: batches.id })
    .from(batches)
    .where(and(eq(batches.centreId, centreId), inArray(batches.id, ids)));
  return rows.map((r) => r.id);
}

async function runBatch(queries: BatchItem<"pg">[]) {
  if (queries.length) await db.batch(queries as [BatchItem<"pg">, ...BatchItem<"pg">[]]);
}

export async function addStudent(centreId: string, input: NewStudentInput): Promise<{ id: string; message: string }> {
  const name = input.name.trim().replace(/\s+/g, " ");
  if (!name) throw new UserError("Enter the student's name");
  const phone = normalizeIndianMobile(input.parentPhone);
  if (!phone) throw new UserError("Enter a valid 10-digit parent mobile number");
  let phone2: string | null = null;
  if (input.parentPhone2.trim()) {
    phone2 = normalizeIndianMobile(input.parentPhone2);
    if (!phone2) throw new UserError("Second number is not a valid mobile number");
  }

  const [centre, sameNumber, batchIds] = await Promise.all([
    centreOf(centreId),
    db
      .select()
      .from(students)
      .where(and(eq(students.centreId, centreId), eq(students.parentPhone, phone), eq(students.archived, false))),
    ownBatchIds(centreId, input.batchIds),
  ]);
  if (sameNumber.some((s) => studentKey(s.name, s.parentPhone) === studentKey(name, phone))) {
    throw new UserError("This student is already added with the same parent number");
  }

  const id = crypto.randomUUID();
  const row = { id, centreId, name, parentName: input.parentName.trim() || null, parentPhone: phone, parentPhone2: phone2 };
  const planned = planParentMessages(centre, "opt_in", toStudent({ ...row, optInStatus: "pending" } as typeof students.$inferSelect), {});
  await runBatch([
    db.insert(students).values(row),
    ...(batchIds.length ? [db.insert(batchStudents).values(batchIds.map((batchId) => ({ batchId, studentId: id })))] : []),
    ...(planned.length ? [db.insert(messages).values(messageRows(centreId, centre.language, planned))] : []),
  ]);
  return { id, message: `${name} added. Opt-in message queued for parent` };
}

/**
 * Imports a CSV in one database round trip (and one transaction):
 * existing students (same name + parent number) are updated, new ones added, nobody deleted.
 */
export async function importStudents(centreId: string, csv: string): Promise<string> {
  const [centre, existingRows, batchRows] = await Promise.all([
    centreOf(centreId),
    db.select().from(students).where(and(eq(students.centreId, centreId), eq(students.archived, false))),
    db.select().from(batches).where(and(eq(batches.centreId, centreId), eq(batches.archived, false))),
  ]);
  const plan = planStudentImport(csv, existingRows);
  if (plan.toCreate.length + plan.toUpdate.length === 0) throw new UserError("No valid rows to import");

  const batchIdByName = new Map(batchRows.map((b) => [b.name.toLowerCase(), b.id]));
  const toIds = (names: string[]) => names.map((n) => batchIdByName.get(n.toLowerCase())).filter((x): x is string => !!x);

  const queries: BatchItem<"pg">[] = [];
  for (const row of plan.toUpdate) {
    const existing = existingRows.find((s) => s.id === row.studentId)!;
    queries.push(
      db
        .update(students)
        .set({ parentName: row.parentName ?? existing.parentName, parentPhone2: row.parentPhone2 ?? existing.parentPhone2 })
        .where(and(eq(students.id, row.studentId), eq(students.centreId, centreId))),
    );
    if (row.batches.length) {
      queries.push(db.delete(batchStudents).where(eq(batchStudents.studentId, row.studentId)));
      const ids = toIds(row.batches);
      if (ids.length) queries.push(db.insert(batchStudents).values(ids.map((batchId) => ({ batchId, studentId: row.studentId }))));
    }
  }

  const created = plan.toCreate.map((r) => ({ ...r, id: crypto.randomUUID() }));
  if (created.length) {
    queries.push(
      db.insert(students).values(
        created.map((r) => ({ id: r.id, centreId, name: r.name, parentName: r.parentName, parentPhone: r.parentPhone, parentPhone2: r.parentPhone2 })),
      ),
    );
    const links = created.flatMap((r) => toIds(r.batches).map((batchId) => ({ batchId, studentId: r.id })));
    if (links.length) queries.push(db.insert(batchStudents).values(links));
    const planned = created.flatMap((r) =>
      planParentMessages(centre, "opt_in", { id: r.id, name: r.name, parentPhone: r.parentPhone, parentPhone2: r.parentPhone2, optIn: "pending" }, {}),
    );
    if (planned.length) queries.push(db.insert(messages).values(messageRows(centreId, centre.language, planned)));
  }

  await runBatch(queries);
  const skipped = plan.errors.length ? `, ${plan.errors.length} skipped` : "";
  return `${created.length} added, ${plan.toUpdate.length} updated${skipped}`;
}

/** Stand-in for the parent's WhatsApp reply until the webhook is connected. */
export async function setOptIn(centreId: string, studentId: string, optIn: OptIn): Promise<void> {
  await db
    .update(students)
    .set({ optInStatus: optIn, optInAt: optIn === "confirmed" ? new Date() : null })
    .where(and(eq(students.id, studentId), eq(students.centreId, centreId)));
}

export async function archiveStudent(centreId: string, studentId: string): Promise<void> {
  await db.update(students).set({ archived: true }).where(and(eq(students.id, studentId), eq(students.centreId, centreId)));
}

export async function saveBatch(centreId: string, input: BatchInput): Promise<string> {
  if (!input.name.trim()) throw new UserError("Enter a batch name");
  if (!input.subject.trim()) throw new UserError("Enter the subject");
  const days = [...new Set(input.days)].filter((d) => Number.isInteger(d) && d >= 0 && d <= 6).sort();
  if (!days.length) throw new UserError("Pick at least one day");
  const timeOk = (t: string) => /^([01]\d|2[0-3]):[0-5]\d$/.test(t);
  if (!timeOk(input.start) || !timeOk(input.end) || input.end <= input.start) throw new UserError("End time must be after start time");

  const values = { name: input.name.trim(), subject: input.subject.trim(), daysOfWeek: days, startTime: input.start, endTime: input.end };
  if (input.id) {
    const updated = await db
      .update(batches)
      .set(values)
      .where(and(eq(batches.id, input.id), eq(batches.centreId, centreId)))
      .returning({ id: batches.id });
    if (!updated.length) throw new UserError("Batch not found");
    return "Batch updated";
  }
  await db.insert(batches).values({ ...values, centreId });
  return "Batch created";
}

export async function archiveBatch(centreId: string, batchId: string): Promise<void> {
  await db.update(batches).set({ archived: true }).where(and(eq(batches.id, batchId), eq(batches.centreId, centreId)));
}
