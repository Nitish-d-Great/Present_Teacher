"use client";

import { useEffect, useMemo, useState } from "react";
import { getReportAction } from "@/app/actions";
import { useStore } from "@/lib/store";
import {
  classDays,
  LATE_AFTER_MIN,
  monthLabel,
  monthlySummary,
  shiftMonth,
  STATUS_LABELS,
  studentHistory,
  type ClassDay,
  type ReportData,
  type StudentInClass,
  type SummaryRow,
} from "@/lib/reports";
import { formatClock, formatHM, todayIST } from "@/lib/time";
import { Badge, Button, Card, Sheet } from "@/components/ui";

type Tab = "students" | "classes";

function shortDate(date: string): string {
  const [y, m, d] = date.split("-").map(Number);
  return new Intl.DateTimeFormat("en-IN", { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" }).format(
    new Date(Date.UTC(y, m - 1, d)),
  );
}

function percentTone(p: number | null) {
  if (p === null) return "text-slate-400";
  if (p >= 75) return "text-emerald-700";
  if (p >= 50) return "text-amber-600";
  return "text-rose-600";
}

function statusBadge(r: StudentInClass) {
  if (r.status === "absent") return <Badge tone="red">Absent</Badge>;
  return (
    <span className="flex flex-wrap justify-end gap-1">
      {r.late ? <Badge tone="amber">Late</Badge> : <Badge tone="green">Present</Badge>}
      {r.leftEarly && <Badge tone="amber">Left early</Badge>}
    </span>
  );
}

function times(r: StudentInClass): string {
  if (!r.inAt) return "";
  return r.outAt ? `In ${formatClock(r.inAt)} · Left ${formatClock(r.outAt)}` : `In ${formatClock(r.inAt)}`;
}

export default function ReportsPage() {
  const { data: live } = useStore();
  const thisMonth = todayIST().slice(0, 7);
  const [month, setMonth] = useState(thisMonth);
  const [batchId, setBatchId] = useState("");
  const [tab, setTab] = useState<Tab>("students");
  const [report, setReport] = useState<ReportData | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [openStudent, setOpenStudent] = useState<SummaryRow | null>(null);
  const [openDay, setOpenDay] = useState<ClassDay | null>(null);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    getReportAction(month)
      .then((r) => {
        if (cancelled) return;
        setReport(r.data ?? null);
        setError(r.error ?? null);
      })
      .catch(() => !cancelled && setError("No connection to the server. Please try again."))
      .finally(() => !cancelled && setLoading(false));
    return () => {
      cancelled = true;
    };
  }, [month]);

  const summary = useMemo(() => (report ? monthlySummary(report, batchId || undefined) : []), [report, batchId]);
  const days = useMemo(() => (report ? classDays(report, batchId || undefined) : []), [report, batchId]);
  const history = useMemo(
    () => (report && openStudent ? studentHistory(report, openStudent.student.id).filter((h) => !batchId || h.day.batch.id === batchId) : []),
    [report, openStudent, batchId],
  );

  if (!live) return null;
  const batches = (report?.batches ?? live.batches).filter((b) => !b.archived || b.id === batchId).sort((a, b) => a.name.localeCompare(b.name));
  const batchName = batchId ? batches.find((b) => b.id === batchId)?.name : "All batches";
  const exportHref = `/api/reports/export?month=${month}${batchId ? `&batch=${batchId}` : ""}`;
  const totalHeld = new Set(days.map((d) => `${d.batch.id}:${d.date}`)).size;
  const avg = (() => {
    const counted = summary.filter((r) => r.held > 0);
    const held = counted.reduce((n, r) => n + r.held, 0);
    return held ? Math.round((counted.reduce((n, r) => n + r.attended, 0) / held) * 100) : null;
  })();

  return (
    <div>
      {/* ---------- screen view ---------- */}
      <div className="print:hidden">
        <h1 className="text-xl font-bold text-slate-900">Reports</h1>

        <div className="my-3 flex items-center justify-between rounded-2xl border border-slate-200 bg-white p-1">
          <button aria-label="Previous month" onClick={() => setMonth((m) => shiftMonth(m, -1))} className="min-h-11 w-12 rounded-xl text-xl active:bg-slate-100">
            ‹
          </button>
          <span className="font-semibold text-slate-900">{monthLabel(month)}</span>
          <button
            aria-label="Next month"
            onClick={() => setMonth((m) => shiftMonth(m, 1))}
            disabled={month >= thisMonth}
            className="min-h-11 w-12 rounded-xl text-xl active:bg-slate-100 disabled:text-slate-300"
          >
            ›
          </button>
        </div>

        <select
          aria-label="Batch"
          value={batchId}
          onChange={(e) => setBatchId(e.target.value)}
          className="mb-3 min-h-11 w-full rounded-xl border border-slate-300 bg-white px-3 text-base"
        >
          <option value="">All batches</option>
          {batches.map((b) => (
            <option key={b.id} value={b.id}>
              {b.name}
              {b.archived ? " (archived)" : ""}
            </option>
          ))}
        </select>

        <div className="mb-3 grid grid-cols-3 gap-2">
          <Card className="p-3 text-center">
            <p className="text-xl font-bold text-slate-900">{totalHeld}</p>
            <p className="text-xs text-slate-500">classes held</p>
          </Card>
          <Card className="p-3 text-center">
            <p className={`text-xl font-bold ${percentTone(avg)}`}>{avg === null ? "—" : `${avg}%`}</p>
            <p className="text-xs text-slate-500">attendance</p>
          </Card>
          <Card className="p-3 text-center">
            <p className="text-xl font-bold text-slate-900">{summary.reduce((n, r) => n + r.late, 0)}</p>
            <p className="text-xs text-slate-500">late arrivals</p>
          </Card>
        </div>

        <div className="mb-3 grid grid-cols-2 gap-2">
          <a href={exportHref} download className="block">
            <Button variant="secondary" className="w-full" tabIndex={-1}>
              ⬇ Excel
            </Button>
          </a>
          <Button variant="secondary" onClick={() => window.print()}>
            🖨 Print / PDF
          </Button>
        </div>

        <div role="tablist" className="mb-3 grid grid-cols-2 rounded-xl bg-slate-200 p-1 text-sm font-semibold">
          {(["students", "classes"] as Tab[]).map((t) => (
            <button
              key={t}
              role="tab"
              aria-selected={tab === t}
              onClick={() => setTab(t)}
              className={`min-h-10 rounded-lg ${tab === t ? "bg-white text-slate-900 shadow-sm" : "text-slate-600"}`}
            >
              {t === "students" ? "By student" : "By class"}
            </button>
          ))}
        </div>

        {loading && <p className="py-6 text-center text-sm text-slate-500">Loading…</p>}
        {error && <p className="rounded-xl bg-rose-50 px-3 py-2 text-sm text-rose-700">{error}</p>}

        {!loading && !error && tab === "students" && (
          <ul className="space-y-2">
            {summary.length === 0 && <Card className="text-center text-sm text-slate-600">No students yet.</Card>}
            {summary.map((r) => (
              <li key={r.student.id}>
                <button onClick={() => setOpenStudent(r)} className="w-full text-left">
                  <Card className="flex items-center gap-3 active:bg-slate-50">
                    <div className="min-w-0 flex-1">
                      <p className="truncate font-semibold text-slate-900">{r.student.name}</p>
                      <p className="text-xs text-slate-500">
                        {r.held ? `${r.attended}/${r.held} classes` : "No classes held"}
                        {r.late > 0 && ` · ${r.late} late`}
                        {r.leftEarly > 0 && ` · ${r.leftEarly} left early`}
                      </p>
                    </div>
                    <p className={`text-xl font-bold ${percentTone(r.percent)}`}>{r.percent === null ? "—" : `${r.percent}%`}</p>
                  </Card>
                </button>
              </li>
            ))}
          </ul>
        )}

        {!loading && !error && tab === "classes" && (
          <ul className="space-y-2">
            {days.length === 0 && (
              <Card className="text-center text-sm text-slate-600">No classes marked in {monthLabel(month)} yet.</Card>
            )}
            {days.map((d) => (
              <li key={`${d.batch.id}:${d.date}`}>
                <button onClick={() => setOpenDay(d)} className="w-full text-left">
                  <Card className="flex items-center gap-3 active:bg-slate-50">
                    <div className="min-w-0 flex-1">
                      <p className="font-semibold text-slate-900">{shortDate(d.date)}</p>
                      <p className="truncate text-xs text-slate-500">
                        {d.batch.name} · {formatHM(d.batch.start)}
                      </p>
                      <div className="mt-1 flex flex-wrap gap-1">
                        {d.absent > 0 && <Badge tone="red">{d.absent} absent</Badge>}
                        {d.late > 0 && <Badge tone="amber">{d.late} late</Badge>}
                        {d.leftEarly > 0 && <Badge tone="amber">{d.leftEarly} left early</Badge>}
                        {d.status === "scheduled" && <Badge>Not ended</Badge>}
                      </div>
                    </div>
                    <p className="text-xl font-bold text-emerald-700">
                      {d.present}
                      <span className="text-sm font-medium text-slate-400">/{d.rows.length}</span>
                    </p>
                  </Card>
                </button>
              </li>
            ))}
          </ul>
        )}

        <p className="mt-4 text-xs text-slate-500">
          Only classes where attendance was marked are counted. Cancelled days are left out. Late means more than {LATE_AFTER_MIN} minutes after the start time.
        </p>
      </div>

      {/* ---------- print view (Print / Save as PDF) ---------- */}
      <div className="hidden px-2 text-[11px] text-black print:block">
        <h1 className="text-lg font-bold">{live.centre.name}: Attendance report</h1>
        <p className="mb-3">
          {monthLabel(month)} · {batchName} · {totalHeld} classes held · Average attendance {avg === null ? "—" : `${avg}%`}
        </p>
        {tab === "students" ? (
          <table className="w-full border-collapse">
            <thead>
              <tr className="border-b-2 border-black text-left">
                <th className="py-1">Student</th>
                <th>Parent</th>
                <th className="text-right">Held</th>
                <th className="text-right">Attended</th>
                <th className="text-right">%</th>
                <th className="text-right">Late</th>
                <th className="text-right">Left early</th>
                <th className="text-right">Absent</th>
              </tr>
            </thead>
            <tbody>
              {summary.map((r) => (
                <tr key={r.student.id} className="border-b border-slate-300">
                  <td className="py-1">{r.student.name}</td>
                  <td>{r.student.parentName ?? ""}</td>
                  <td className="text-right">{r.held}</td>
                  <td className="text-right">{r.attended}</td>
                  <td className="text-right">{r.percent === null ? "—" : `${r.percent}%`}</td>
                  <td className="text-right">{r.late}</td>
                  <td className="text-right">{r.leftEarly}</td>
                  <td className="text-right">{r.absent}</td>
                </tr>
              ))}
            </tbody>
          </table>
        ) : (
          days.map((d) => (
            <div key={`${d.batch.id}:${d.date}`} className="mb-3 break-inside-avoid">
              <p className="font-bold">
                {shortDate(d.date)} · {d.batch.name} · {d.present}/{d.rows.length} present
              </p>
              <table className="w-full border-collapse">
                <tbody>
                  {d.rows.map(({ student, result }) => (
                    <tr key={student.id} className="border-b border-slate-300">
                      <td className="w-1/2 py-0.5">{student.name}</td>
                      <td>{result.late && result.leftEarly ? "Late, left early" : STATUS_LABELS[result.status]}</td>
                      <td className="text-right">{times(result)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ))
        )}
        <p className="mt-4 text-[10px]">
          Generated by Present Teacher. Only classes where attendance was marked are counted; late = more than {LATE_AFTER_MIN} minutes after start.
        </p>
      </div>

      <Sheet open={!!openStudent} onClose={() => setOpenStudent(null)} title={openStudent?.student.name ?? ""}>
        {openStudent && (
          <div>
            <p className="mb-3 text-sm text-slate-600">
              {monthLabel(month)}: {openStudent.attended}/{openStudent.held} classes
              {openStudent.percent !== null && ` (${openStudent.percent}%)`} · {openStudent.late} late · {openStudent.leftEarly} left early
            </p>
            {history.length === 0 && <p className="text-sm text-slate-500">No classes held for this student this month.</p>}
            <ul className="divide-y divide-slate-100">
              {history.map(({ day, result }) => (
                <li key={`${day.batch.id}:${day.date}`} className="flex items-center justify-between gap-2 py-2.5">
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-slate-900">{shortDate(day.date)}</p>
                    <p className="truncate text-xs text-slate-500">
                      {day.batch.name}
                      {times(result) && ` · ${times(result)}`}
                    </p>
                  </div>
                  {statusBadge(result)}
                </li>
              ))}
            </ul>
          </div>
        )}
      </Sheet>

      <Sheet
        open={!!openDay}
        onClose={() => setOpenDay(null)}
        title={openDay ? `${openDay.batch.name} · ${shortDate(openDay.date)}` : ""}
      >
        {openDay && (
          <div>
            <p className="mb-3 text-sm text-slate-600">
              {openDay.present}/{openDay.rows.length} present · {openDay.late} late · {openDay.leftEarly} left early · {openDay.absent} absent
            </p>
            <ul className="divide-y divide-slate-100">
              {openDay.rows.map(({ student, result }) => (
                <li key={student.id} className="flex items-center justify-between gap-2 py-2.5">
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold text-slate-900">{student.name}</p>
                    {times(result) && <p className="text-xs text-slate-500">{times(result)}</p>}
                  </div>
                  {statusBadge(result)}
                </li>
              ))}
            </ul>
          </div>
        )}
      </Sheet>
    </div>
  );
}
