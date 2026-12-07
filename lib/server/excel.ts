import "server-only";
import ExcelJS from "exceljs";
import { classDays, monthLabel, monthlySummary, STATUS_LABELS, type ReportData } from "@/lib/reports";
import { formatClock, formatHM } from "@/lib/time";

const HEADER_FILL: ExcelJS.Fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF059669" } };

function styleHeader(sheet: ExcelJS.Worksheet) {
  const row = sheet.getRow(1);
  row.font = { bold: true, color: { argb: "FFFFFFFF" } };
  row.fill = HEADER_FILL;
  sheet.views = [{ state: "frozen", ySplit: 1 }];
}

/** Two sheets: a monthly summary per student, and every class with each student's status. */
export async function buildAttendanceWorkbook(data: ReportData, centreName: string, batchId?: string): Promise<Buffer> {
  const wb = new ExcelJS.Workbook();
  wb.creator = "Present Teacher";
  const batchName = new Map(data.batches.map((b) => [b.id, b.name]));

  const summary = wb.addWorksheet("Monthly summary");
  summary.columns = [
    { header: "Student", key: "name", width: 24 },
    { header: "Parent", key: "parent", width: 20 },
    { header: "Batches", key: "batches", width: 30 },
    { header: "Classes held", key: "held", width: 13 },
    { header: "Attended", key: "attended", width: 11 },
    { header: "Attendance %", key: "percent", width: 14 },
    { header: "Late", key: "late", width: 8 },
    { header: "Left early", key: "leftEarly", width: 11 },
    { header: "Absent", key: "absent", width: 9 },
  ];
  for (const r of monthlySummary(data, batchId)) {
    summary.addRow({
      name: r.student.name,
      parent: r.student.parentName ?? "",
      batches: r.student.batchIds.map((id) => batchName.get(id)).filter(Boolean).join(", "),
      held: r.held,
      attended: r.attended,
      percent: r.percent === null ? "" : r.percent / 100,
      late: r.late,
      leftEarly: r.leftEarly,
      absent: r.absent,
    });
  }
  summary.getColumn("percent").numFmt = "0%";
  styleHeader(summary);

  const daily = wb.addWorksheet("Class by class");
  daily.columns = [
    { header: "Date", key: "date", width: 12 },
    { header: "Batch", key: "batch", width: 24 },
    { header: "Class time", key: "time", width: 18 },
    { header: "Student", key: "name", width: 24 },
    { header: "Status", key: "status", width: 12 },
    { header: "In at", key: "inAt", width: 10 },
    { header: "Left at", key: "outAt", width: 10 },
  ];
  for (const day of [...classDays(data, batchId)].reverse()) {
    for (const { student, result } of day.rows) {
      daily.addRow({
        date: day.date,
        batch: day.batch.name,
        time: `${formatHM(day.batch.start)}–${formatHM(day.batch.end)}`,
        name: student.name,
        status: result.late && result.leftEarly ? "Late, left early" : STATUS_LABELS[result.status],
        inAt: result.inAt ? formatClock(result.inAt) : "",
        outAt: result.outAt ? formatClock(result.outAt) : "",
      });
    }
  }
  styleHeader(daily);

  const title = `${centreName} · Attendance · ${monthLabel(data.month)}${batchId ? ` · ${batchName.get(batchId) ?? ""}` : ""}`;
  wb.title = title;
  return Buffer.from(await wb.xlsx.writeBuffer());
}
