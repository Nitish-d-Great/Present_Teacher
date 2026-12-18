import "server-only";
import { and, eq, inArray } from "drizzle-orm";
import type { BatchItem } from "drizzle-orm/batch";
import { db } from "@/lib/db";
import { batches, batchHistory, batchStudents, parentLinks, students } from "@/db/schema";
import { todayIST } from "@/lib/time";
import { normalizeIndianMobile, planStudentImport, studentKey } from "@/lib/studentImport";
import type { BatchInput, BatchParentLinks, NewStudentInput, OptIn, ParentLinkInfo } from "@/lib/types";
import { UserError } from "./accounts";
import { parentLinkUrl, telegramConfigured } from "./telegram";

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

type Membership = typeof batchStudents.$inferSelect;

/**
 * Queries that change a student's batches from `current` to `next`. Batches they leave go to batch_history
 * (so past reports still count them there); batches they join start today (so earlier classes don't mark them absent).
 */
function membershipChanges(studentId: string, current: Membership[], next: string[]): BatchItem<"pg">[] {
  const today = todayIST();
  const queries: BatchItem<"pg">[] = [];
  for (const m of current) {
    if (next.includes(m.batchId)) continue;
    queries.push(db.delete(batchStudents).where(and(eq(batchStudents.batchId, m.batchId), eq(batchStudents.studentId, studentId))));
    queries.push(db.insert(batchHistory).values({ batchId: m.batchId, studentId, joinedOn: m.joinedOn, leftOn: today }));
  }
  const joined = next.filter((id) => !current.some((m) => m.batchId === id));
  if (joined.length) queries.push(db.insert(batchStudents).values(joined.map((batchId) => ({ batchId, studentId, joinedOn: today }))));
  return queries;
}

/** Changes a student's batches (moving batch, or moving up a class). Their attendance history stays. */
export async function setStudentBatches(centreId: string, studentId: string, batchIds: string[]): Promise<string> {
  const [student] = await db
    .select({ id: students.id, name: students.name })
    .from(students)
    .where(and(eq(students.id, studentId), eq(students.centreId, centreId), eq(students.archived, false)));
  if (!student) throw new UserError("Student not found");
  const [next, current] = await Promise.all([
    ownBatchIds(centreId, [...new Set(batchIds)]),
    db.select().from(batchStudents).where(eq(batchStudents.studentId, studentId)),
  ]);
  const queries = membershipChanges(studentId, current, next);
  if (!queries.length) return "No change";
  await runBatch(queries);
  return `${student.name}'s batches updated. Their attendance history is kept`;
}

const PERMISSION_NEEDED = "Please tick the box to confirm you have the parents' permission";

export async function addStudent(centreId: string, userId: string, input: NewStudentInput): Promise<{ id: string; message: string }> {
  if (input.parentPermission !== true) throw new UserError(PERMISSION_NEEDED);
  const name = input.name.trim().replace(/\s+/g, " ");
  if (!name) throw new UserError("Enter the student's name");
  const phone = normalizeIndianMobile(input.parentPhone);
  if (!phone) throw new UserError("Enter a valid 10-digit parent mobile number");
  let phone2: string | null = null;
  if (input.parentPhone2.trim()) {
    phone2 = normalizeIndianMobile(input.parentPhone2);
    if (!phone2) throw new UserError("Second number is not a valid mobile number");
  }

  const [sameNumber, batchIds] = await Promise.all([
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
  const row = { id, centreId, name, parentName: input.parentName.trim() || null, parentPhone: phone, parentPhone2: phone2, telegramCode: newCode(), permissionAt: new Date(), permissionBy: userId };
  await runBatch([
    db.insert(students).values(row),
    ...(batchIds.length ? [db.insert(batchStudents).values(batchIds.map((batchId) => ({ batchId, studentId: id })))] : []),
  ]);
  return { id, message: `${name} added. Share the Telegram link with the parent (Students → ${name})` };
}

/**
 * Imports a CSV in one database round trip (and one transaction):
 * existing students (same name + parent number) are updated, new ones added, nobody deleted.
 */
export async function importStudents(centreId: string, userId: string, csv: string, parentPermission: boolean): Promise<string> {
  const [existingRows, batchRows, memberships] = await Promise.all([
    db.select().from(students).where(and(eq(students.centreId, centreId), eq(students.archived, false))),
    db.select().from(batches).where(and(eq(batches.centreId, centreId), eq(batches.archived, false))),
    db
      .select({ m: batchStudents })
      .from(batchStudents)
      .innerJoin(students, eq(students.id, batchStudents.studentId))
      .where(eq(students.centreId, centreId)),
  ]);
  const plan = planStudentImport(csv, existingRows);
  if (plan.toCreate.length + plan.toUpdate.length === 0) throw new UserError("No valid rows to import");
  // Updating students already on the list doesn't add anyone new, so only new students need the confirmation.
  if (plan.toCreate.length && parentPermission !== true) throw new UserError(PERMISSION_NEEDED);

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
      // Same as moving batches by hand: batches they leave keep their history.
      const current = memberships.map((r) => r.m).filter((m) => m.studentId === row.studentId);
      queries.push(...membershipChanges(row.studentId, current, toIds(row.batches)));
    }
  }

  const created = plan.toCreate.map((r) => ({ ...r, id: crypto.randomUUID() }));
  if (created.length) {
    queries.push(
      db.insert(students).values(
        created.map((r) => ({
          id: r.id,
          centreId,
          name: r.name,
          parentName: r.parentName,
          parentPhone: r.parentPhone,
          parentPhone2: r.parentPhone2,
          telegramCode: newCode(),
          permissionAt: new Date(),
          permissionBy: userId,
        })),
      ),
    );
    const links = created.flatMap((r) => toIds(r.batches).map((batchId) => ({ batchId, studentId: r.id })));
    if (links.length) queries.push(db.insert(batchStudents).values(links));
  }

  await runBatch(queries);
  const skipped = plan.errors.length ? `, ${plan.errors.length} skipped` : "";
  return `${created.length} added, ${plan.toUpdate.length} updated${skipped}`;
}

/** A random code for the parent's Telegram link (letters and digits, hard to guess). */
function newCode(): string {
  const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789";
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  return Array.from(bytes, (b) => alphabet[b % alphabet.length]).join("");
}

/** Personal Telegram links for every student in a batch, creating any that are missing. */
export async function getBatchParentLinks(centreId: string, batchId: string): Promise<BatchParentLinks> {
  const [batch] = await db.select({ id: batches.id }).from(batches).where(and(eq(batches.id, batchId), eq(batches.centreId, centreId)));
  if (!batch) throw new UserError("Batch not found");
  const rows = await db
    .select({ id: students.id, code: students.telegramCode })
    .from(batchStudents)
    .innerJoin(students, eq(students.id, batchStudents.studentId))
    .where(and(eq(batchStudents.batchId, batchId), eq(students.archived, false)));
  const missing = rows.filter((r) => !r.code).map((r) => ({ ...r, code: newCode() }));
  if (missing.length) await runBatch(missing.map((r) => db.update(students).set({ telegramCode: r.code }).where(eq(students.id, r.id))));
  const codes = new Map([...rows, ...missing].filter((r) => r.code).map((r) => [r.id, r.code!]));
  const links: Record<string, string> = {};
  if (telegramConfigured()) for (const [id, code] of codes) links[id] = parentLinkUrl(code);
  return { batchId, links };
}

/** The student's Telegram link (created on first use) and which parents have connected. */
export async function getParentLink(centreId: string, studentId: string): Promise<ParentLinkInfo> {
  const [student] = await db.select().from(students).where(and(eq(students.id, studentId), eq(students.centreId, centreId)));
  if (!student) throw new UserError("Student not found");
  let code = student.telegramCode;
  if (!code) {
    code = newCode();
    await db.update(students).set({ telegramCode: code }).where(eq(students.id, studentId));
  }
  const parents = await db.select().from(parentLinks).where(eq(parentLinks.studentId, studentId));
  return {
    url: telegramConfigured() ? parentLinkUrl(code) : null,
    parents: parents.map((p) => ({ name: p.name, active: p.active, linkedAt: p.linkedAt.toISOString() })),
  };
}

/** Makes a new link (the old one stops working), e.g. if it was shared with the wrong person. */
export async function resetParentLink(centreId: string, studentId: string): Promise<string> {
  const updated = await db
    .update(students)
    .set({ telegramCode: newCode() })
    .where(and(eq(students.id, studentId), eq(students.centreId, centreId)))
    .returning({ id: students.id });
  if (!updated.length) throw new UserError("Student not found");
  return "New link created. The old link no longer works";
}

/** Disconnects all of a student's parents (they stop getting messages until they tap the link again). */
export async function disconnectParents(centreId: string, studentId: string): Promise<string> {
  const [student] = await db.select({ id: students.id }).from(students).where(and(eq(students.id, studentId), eq(students.centreId, centreId)));
  if (!student) throw new UserError("Student not found");
  await db.batch([
    db.update(parentLinks).set({ active: false }).where(eq(parentLinks.studentId, studentId)),
    db.update(students).set({ optInStatus: "pending" }).where(eq(students.id, studentId)),
  ]);
  return "Parents disconnected";
}

/** Kept for the "no WhatsApp" status; parents themselves opt in and out on Telegram. */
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
