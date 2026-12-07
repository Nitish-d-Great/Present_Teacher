import { eq } from "drizzle-orm";
import { auth } from "@/auth";
import { db } from "@/lib/db";
import { centres } from "@/db/schema";
import { loadReport, validMonth } from "@/lib/server/reports";
import { buildAttendanceWorkbook } from "@/lib/server/excel";

/** GET /api/reports/export?month=2026-12[&batch=<id>] → Excel file for the signed-in centre. */
export async function GET(req: Request) {
  const session = await auth();
  const centreId = session?.user?.centreId;
  if (!centreId) return new Response("Please log in", { status: 401 });

  const url = new URL(req.url);
  const month = url.searchParams.get("month") ?? "";
  const batch = url.searchParams.get("batch") || undefined;
  if (!validMonth(month)) return new Response("Invalid month", { status: 400 });

  const [[centre], data] = await Promise.all([db.select().from(centres).where(eq(centres.id, centreId)), loadReport(centreId, month)]);
  if (batch && !data.batches.some((b) => b.id === batch)) return new Response("Batch not found", { status: 404 });

  const file = await buildAttendanceWorkbook(data, centre?.name ?? "Centre", batch);
  const batchPart = batch ? `-${data.batches.find((b) => b.id === batch)!.name}` : "";
  const name = `Attendance-${month}${batchPart}.xlsx`.replace(/[^\w.-]+/g, "-");
  return new Response(new Uint8Array(file), {
    headers: {
      "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": `attachment; filename="${name}"`,
      "Cache-Control": "no-store",
    },
  });
}
