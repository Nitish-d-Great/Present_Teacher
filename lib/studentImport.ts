import Papa from "papaparse";
import { parsePhoneNumberFromString } from "libphonenumber-js";

/** A student already saved for this centre (only the fields the import needs). */
export type ExistingStudent = {
  id: string;
  name: string;
  parentPhone: string; // E.164
};

export type ImportRow = {
  line: number; // line in the file (header = line 1)
  name: string;
  parentName: string | null;
  parentPhone: string; // E.164
  parentPhone2: string | null;
  batches: string[]; // batch names, matched to batch ids by the caller
};

export type ImportPlan = {
  toCreate: ImportRow[];
  toUpdate: (ImportRow & { studentId: string })[];
  errors: { line: number; message: string }[];
};

/** Turns an Indian mobile number in any common format into +91XXXXXXXXXX, or null if invalid. */
export function normalizeIndianMobile(raw: string): string | null {
  const cleaned = raw.trim();
  if (!cleaned) return null;
  const phone = parsePhoneNumberFromString(cleaned, "IN");
  if (!phone || !phone.isValid() || phone.country !== "IN") return null;
  const type = phone.getType();
  if (type && type !== "MOBILE" && type !== "FIXED_LINE_OR_MOBILE") return null;
  return phone.number; // E.164
}

/** Same student = same name (ignoring case and extra spaces) + same parent number. */
export function studentKey(name: string, parentPhone: string): string {
  return `${name.trim().replace(/\s+/g, " ").toLowerCase()}|${parentPhone}`;
}

// Accept a few common header spellings tutors might use in Excel.
const HEADER_ALIASES: Record<string, string> = {
  name: "name",
  "student name": "name",
  student: "name",
  "parent name": "parentName",
  parent: "parentName",
  "parent phone": "parentPhone",
  "parent whatsapp": "parentPhone",
  "parent whatsapp number": "parentPhone",
  phone: "parentPhone",
  mobile: "parentPhone",
  "parent phone 2": "parentPhone2",
  "second phone": "parentPhone2",
  batches: "batches",
  batch: "batches",
};

/**
 * Builds the import plan from CSV text.
 * - Rows matching an existing student (name + parent number) update that student.
 * - New rows create students.
 * - Students missing from the sheet are left alone (never deleted).
 * - Invalid rows and duplicates inside the file are reported and skipped.
 */
export function planStudentImport(csvText: string, existing: ExistingStudent[]): ImportPlan {
  const parsed = Papa.parse<Record<string, string>>(csvText, {
    header: true,
    skipEmptyLines: "greedy",
    transformHeader: (h) => HEADER_ALIASES[h.trim().toLowerCase()] ?? h.trim(),
  });

  const plan: ImportPlan = { toCreate: [], toUpdate: [], errors: [] };
  const fields = parsed.meta.fields ?? [];
  for (const required of ["name", "parentPhone"]) {
    if (!fields.includes(required)) {
      plan.errors.push({
        line: 1,
        message: `Missing column: ${required === "name" ? "Name" : "Parent Phone"}`,
      });
    }
  }
  if (plan.errors.length) return plan;

  const existingByKey = new Map(existing.map((s) => [studentKey(s.name, s.parentPhone), s.id]));
  const seenInFile = new Map<string, number>();

  parsed.data.forEach((raw, i) => {
    const line = i + 2;
    const name = (raw.name ?? "").trim().replace(/\s+/g, " ");
    if (!name) {
      plan.errors.push({ line, message: "Student name is empty" });
      return;
    }

    const parentPhone = normalizeIndianMobile(raw.parentPhone ?? "");
    if (!parentPhone) {
      plan.errors.push({ line, message: `Invalid parent mobile number "${raw.parentPhone ?? ""}"` });
      return;
    }

    let parentPhone2: string | null = null;
    if (raw.parentPhone2?.trim()) {
      parentPhone2 = normalizeIndianMobile(raw.parentPhone2);
      if (!parentPhone2) {
        plan.errors.push({ line, message: `Invalid second number "${raw.parentPhone2}"` });
        return;
      }
    }

    const key = studentKey(name, parentPhone);
    const firstLine = seenInFile.get(key);
    if (firstLine) {
      plan.errors.push({ line, message: `Duplicate of line ${firstLine}` });
      return;
    }
    seenInFile.set(key, line);

    const row: ImportRow = {
      line,
      name,
      parentName: raw.parentName?.trim() || null,
      parentPhone,
      parentPhone2,
      batches: (raw.batches ?? "")
        .split(/[;,]/)
        .map((b) => b.trim())
        .filter(Boolean),
    };

    const existingId = existingByKey.get(key);
    if (existingId) plan.toUpdate.push({ ...row, studentId: existingId });
    else plan.toCreate.push(row);
  });

  return plan;
}
