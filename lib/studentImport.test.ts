import { describe, it, expect } from "vitest";
import { planStudentImport, normalizeIndianMobile } from "./studentImport";

describe("normalizeIndianMobile", () => {
  it("accepts common formats", () => {
    expect(normalizeIndianMobile("9876543210")).toBe("+919876543210");
    expect(normalizeIndianMobile("+91 98765 43210")).toBe("+919876543210");
    expect(normalizeIndianMobile("098765-43210")).toBe("+919876543210");
  });
  it("rejects invalid numbers", () => {
    expect(normalizeIndianMobile("12345")).toBeNull();
    expect(normalizeIndianMobile("")).toBeNull();
    expect(normalizeIndianMobile("+1 415 555 0100")).toBeNull();
  });
});

describe("planStudentImport", () => {
  const csv = [
    "Name,Parent Name,Parent Phone,Batches",
    "Aarav Sharma,Rakesh Sharma,9876543210,Chemistry; Physics",
    "Diya Verma,Sunita Verma,+91 91234 56789,Maths",
  ].join("\n");

  it("creates every student on first import", () => {
    const plan = planStudentImport(csv, []);
    expect(plan.errors).toEqual([]);
    expect(plan.toCreate).toHaveLength(2);
    expect(plan.toCreate[0]).toMatchObject({
      name: "Aarav Sharma",
      parentPhone: "+919876543210",
      batches: ["Chemistry", "Physics"],
    });
  });

  it("updates existing students on re-import instead of duplicating them", () => {
    const existing = [{ id: "s1", name: "aarav  sharma", parentPhone: "+919876543210" }];
    const plan = planStudentImport(csv, existing);
    expect(plan.toUpdate).toHaveLength(1);
    expect(plan.toUpdate[0].studentId).toBe("s1");
    expect(plan.toCreate.map((r) => r.name)).toEqual(["Diya Verma"]);
  });

  it("never deletes students missing from the sheet", () => {
    const existing = [{ id: "old", name: "Left Student", parentPhone: "+919000000001" }];
    const plan = planStudentImport(csv, existing);
    expect(plan).not.toHaveProperty("toDelete");
    expect(plan.toUpdate).toHaveLength(0);
  });

  it("reports bad numbers, empty names and duplicates with line numbers", () => {
    const bad = [
      "Student Name,Mobile",
      "Aarav,9876543210",
      ",9876543211",
      "Kabir,12345",
      "Aarav,98765 43210",
    ].join("\n");
    const plan = planStudentImport(bad, []);
    expect(plan.toCreate).toHaveLength(1);
    expect(plan.errors).toEqual([
      { line: 3, message: "Student name is empty" },
      { line: 4, message: 'Invalid parent mobile number "12345"' },
      { line: 5, message: "Duplicate of line 2" },
    ]);
  });

  it("rejects a file without the required columns", () => {
    const plan = planStudentImport("Name,Class\nAarav,10", []);
    expect(plan.errors).toEqual([{ line: 1, message: "Missing column: Parent Phone" }]);
  });
});
