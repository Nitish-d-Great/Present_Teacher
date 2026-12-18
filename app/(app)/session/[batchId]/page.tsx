"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { useStore } from "@/lib/store";
import { useNow } from "@/lib/useNow";
import { canUndo, closeNoticeLeft, holidayFor, isMoved, sessionKey, studentMark, withDayTimes } from "@/lib/attendance";
import { dayOfWeekIST, formatClock, formatHM, todayIST } from "@/lib/time";
import { Badge, Button, Sheet } from "@/components/ui";
import { AddStudentForm } from "@/components/AddStudentForm";
import { RescheduleSheet } from "@/components/RescheduleSheet";
import type { Session, Student } from "@/lib/types";

export default function SessionPage() {
  const { batchId } = useParams<{ batchId: string }>();
  const { data, account, isOwner, markIn, markOutEarly, undo, endClass, cancelClass, reopenClass, sendDueNow, addStudent, undoReschedule } = useStore();
  const now = useNow(15_000);
  const [selected, setSelected] = useState<Student | null>(null);
  const [confirm, setConfirm] = useState<"end" | "cancel" | "reopen" | null>(null);
  const [adding, setAdding] = useState(false);
  const [moving, setMoving] = useState(false);

  if (!data) return null;
  const batch = data.batches.find((b) => b.id === batchId);
  if (!batch) {
    return (
      <p className="text-slate-600">
        Batch not found. <Link href="/today" className="font-semibold text-emerald-700">Back to Today</Link>
      </p>
    );
  }

  const session = data.sessions[sessionKey(batch.id, todayIST(now))];
  const events = session?.events ?? [];
  const status = session?.status ?? "scheduled";
  const holiday = holidayFor(data.holidays, batch.id, todayIST(now));
  // A holiday closes marking, unless the class had already started being marked.
  const open = status === "scheduled" && (!holiday || events.length > 0);
  const scheduledToday = batch.days.includes(dayOfWeekIST(now));
  const dayBatch = withDayTimes(batch, session);
  const roster = data.students
    .filter((s) => !s.archived && s.batchIds.includes(batch.id))
    .sort((a, b) => a.name.localeCompare(b.name));
  const marks = new Map(roster.map((s) => [s.id, studentMark(events, s.id)]));
  const inCount = roster.filter((s) => marks.get(s.id)!.status === "in").length;
  const selectedMark = selected ? marks.get(selected.id) : undefined;

  function onTap(s: Student) {
    if (!open) return;
    if (marks.get(s.id)!.status === "none") markIn(batch!.id, s.id);
    else setSelected(s);
  }

  return (
    <div>
      <Link href="/today" className="text-sm font-medium text-emerald-700">
        ← Today
      </Link>
      <div className="mt-2 mb-4 flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h1 className="truncate text-xl font-bold text-slate-900">{batch.name}</h1>
          <p className="text-sm text-slate-600">
            {batch.subject} · {formatHM(dayBatch.start)}–{formatHM(dayBatch.end)}
          </p>
          {isMoved(session) && (
            <p className="text-xs font-medium text-sky-700">
              Time changed today (usually {formatHM(batch.start)}){" "}
              {isOwner && status === "scheduled" && (
                <button
                  className="underline"
                  onClick={() => window.confirm("Put today's class back to its usual time?") && undoReschedule(batch.id, todayIST(now))}
                >
                  Back to usual time
                </button>
              )}
            </p>
          )}
          {isOwner && open && scheduledToday && !isMoved(session) && (
            <button className="text-xs font-medium text-emerald-700 underline" onClick={() => setMoving(true)}>
              🕒 Change today&apos;s time
            </button>
          )}
        </div>
        <div className="shrink-0 text-right">
          <p className="text-3xl font-bold text-emerald-700">
            {inCount}
            <span className="text-lg font-medium text-slate-400">/{roster.length}</span>
          </p>
          <p className="text-xs text-slate-500">in class</p>
        </div>
      </div>

      {!scheduledToday && (
        <p className="mb-3 rounded-xl bg-amber-50 px-3 py-2 text-sm text-amber-800">
          This batch isn&apos;t scheduled today, but you can still mark attendance.
        </p>
      )}
      {holiday && events.length === 0 && (
        <p className="mb-3 rounded-xl bg-sky-50 px-3 py-2 text-sm text-sky-800">
          Today is a holiday{holiday.reason ? ` (${holiday.reason})` : ""}. No class, and no &quot;Not arrived&quot; alerts.{" "}
          <Link href="/holidays" className="font-semibold underline">
            Holidays
          </Link>
        </p>
      )}
      {!open && session && status !== "scheduled" && (
        <ClosedBanner session={session} onUndo={() => reopenClass(batch.id)} onReopen={() => setConfirm("reopen")} onWindowEnd={sendDueNow} />
      )}
      {open && (
        <div className="mb-3 flex items-center justify-between gap-2">
          <p className="text-sm text-slate-500">Tap a name to mark In. Tap again for Left early or Undo.</p>
          <Button variant="secondary" className="min-h-10 shrink-0 px-3 text-sm" onClick={() => setAdding(true)}>
            + New student
          </Button>
        </div>
      )}

      {roster.length === 0 ? (
        <p className="rounded-2xl bg-white p-4 text-center text-slate-600">
          No students in this batch yet.{" "}
          {open ? (
            <button onClick={() => setAdding(true)} className="font-semibold text-emerald-700">
              Add a student
            </button>
          ) : (
            <Link href="/students" className="font-semibold text-emerald-700">Add students</Link>
          )}
        </p>
      ) : (
        <ul className="space-y-2">
          {roster.map((s) => {
            const m = marks.get(s.id)!;
            const tone =
              m.status === "in"
                ? "border-emerald-500 bg-emerald-50"
                : m.status === "out_early"
                  ? "border-amber-400 bg-amber-50"
                  : "border-slate-200 bg-white";
            return (
              <li key={s.id}>
                <button
                  onClick={() => onTap(s)}
                  disabled={!open}
                  className={`flex min-h-16 w-full items-center gap-3 rounded-2xl border-2 px-4 py-3 text-left transition-colors active:scale-[0.99] disabled:opacity-70 ${tone}`}
                >
                  <span
                    className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-lg font-bold ${
                      m.status === "in"
                        ? "bg-emerald-600 text-white"
                        : m.status === "out_early"
                          ? "bg-amber-500 text-white"
                          : "bg-slate-200 text-slate-500"
                    }`}
                    aria-hidden
                  >
                    {m.status === "in" ? "✓" : m.status === "out_early" ? "↗" : s.name[0]}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-base font-semibold text-slate-900">{s.name}</span>
                    <span className="block text-xs text-slate-600">
                      {m.status === "in" && `In at ${formatClock(m.event!.at)}`}
                      {m.status === "out_early" && `Left early at ${formatClock(m.event!.at)}`}
                      {m.status === "none" && "Not marked"}
                      {m.event?.by && m.event.by !== account?.id && data.staffNames[m.event.by] && ` · by ${data.staffNames[m.event.by]}`}
                    </span>
                  </span>
                  {s.optIn !== "confirmed" && <Badge tone="amber">No alerts</Badge>}
                </button>
              </li>
            );
          })}
        </ul>
      )}

      {open && roster.length > 0 && <div className="h-20" aria-hidden />}

      {open && roster.length > 0 && (
        <div className="fixed inset-x-0 bottom-[68px] z-10 bg-gradient-to-t from-slate-100 via-slate-100 to-transparent px-4 pt-6 pb-3">
          <div className="mx-auto flex max-w-md gap-2">
            <Button variant="secondary" onClick={() => setConfirm("cancel")} className="shrink-0">
              Cancel class
            </Button>
            <Button variant="danger" onClick={() => setConfirm("end")} className="flex-1">
              End class
            </Button>
          </div>
        </div>
      )}

      {moving && <RescheduleSheet batch={batch} date={todayIST(now)} open={moving} onClose={() => setMoving(false)} />}

      <Sheet open={adding} onClose={() => setAdding(false)} title={`Add student to ${batch.name}`}>
        <AddStudentForm
          batches={data.batches.filter((b) => !b.archived)}
          initialBatchIds={[batch.id]}
          markInLabel="Save and mark In"
          onSave={(input, markInNow) => addStudent(input, markInNow ? batch.id : undefined)}
          onDone={() => setAdding(false)}
        />
      </Sheet>

      <Sheet open={!!selected} onClose={() => setSelected(null)} title={selected?.name ?? ""}>
        {selected && selectedMark && (
          <div className="space-y-3">
            <p className="text-sm text-slate-600">
              {selectedMark.status === "in" ? "In" : "Left early"} at {formatClock(selectedMark.event!.at)}
            </p>
            {selectedMark.status === "in" && (
              <Button
                className="w-full bg-amber-500 active:bg-amber-600"
                onClick={() => {
                  markOutEarly(batch.id, selected.id);
                  setSelected(null);
                }}
              >
                Left early (send message)
              </Button>
            )}
            <Button
              variant="secondary"
              className="w-full"
              disabled={!canUndo(selectedMark, now)}
              onClick={() => {
                undo(batch.id, selected.id);
                setSelected(null);
              }}
            >
              {canUndo(selectedMark, now) ? "Undo last tap" : "Undo (only within 10 minutes)"}
            </Button>
            <Button variant="ghost" className="w-full" onClick={() => setSelected(null)}>
              Close
            </Button>
          </div>
        )}
      </Sheet>

      <Sheet
        open={confirm === "end"}
        onClose={() => setConfirm(null)}
        title="End class?"
      >
        <p className="mb-4 text-slate-700">
          &quot;Class ended&quot; will be sent to parents of the {inCount} student{inCount === 1 ? "" : "s"} still in class, after 2
          minutes (so you can undo a mistake). Marking will close.
        </p>
        <div className="flex gap-2">
          <Button variant="secondary" className="flex-1" onClick={() => setConfirm(null)}>
            Not yet
          </Button>
          <Button
            variant="danger"
            className="flex-1"
            onClick={() => {
              endClass(batch.id);
              setConfirm(null);
            }}
          >
            End class
          </Button>
        </div>
      </Sheet>

      <Sheet open={confirm === "reopen"} onClose={() => setConfirm(null)} title="Reopen today's class?">
        <p className="mb-4 text-slate-700">
          Marking opens again. Parents who were already told the class {status === "cancelled" ? "was cancelled" : "had ended"} will get a short
          &quot;please ignore the earlier message&quot; note.
        </p>
        <div className="flex gap-2">
          <Button variant="secondary" className="flex-1" onClick={() => setConfirm(null)}>
            Keep closed
          </Button>
          <Button
            className="flex-1"
            onClick={() => {
              reopenClass(batch.id);
              setConfirm(null);
            }}
          >
            Reopen class
          </Button>
        </div>
      </Sheet>

      <Sheet open={confirm === "cancel"} onClose={() => setConfirm(null)} title="Cancel today's class?">
        <p className="mb-4 text-slate-700">Connected parents of every student in this batch will get a &quot;class cancelled&quot; message after 2 minutes (so you can undo a mistake). No &quot;Not arrived&quot; alerts will go out today.</p>
        <div className="flex gap-2">
          <Button variant="secondary" className="flex-1" onClick={() => setConfirm(null)}>
            Keep class
          </Button>
          <Button
            variant="danger"
            className="flex-1"
            onClick={() => {
              cancelClass(batch.id);
              setConfirm(null);
            }}
          >
            Cancel class
          </Button>
        </div>
      </Sheet>
    </div>
  );
}

/** Shown once the class is ended or cancelled: Undo while parents haven't been told yet, then Reopen. */
function ClosedBanner({
  session,
  onUndo,
  onReopen,
  onWindowEnd,
}: {
  session: Session;
  onUndo: () => void;
  onReopen: () => void;
  onWindowEnd: () => void;
}) {
  const now = useNow(1000);
  const left = closeNoticeLeft(session, now);
  // When the countdown reaches 0, send the waiting messages straight away instead of waiting for the next check.
  // (A second later, so the server's clock is surely past the 2 minutes too.)
  const counting = left > 0;
  const onEnd = useRef(onWindowEnd);
  onEnd.current = onWindowEnd;
  const wasCounting = useRef(counting);
  useEffect(() => {
    if (counting) wasCounting.current = true;
    else if (wasCounting.current) {
      wasCounting.current = false;
      const t = window.setTimeout(() => onEnd.current(), 1500);
      return () => window.clearTimeout(t);
    }
  }, [counting]);
  const cancelled = session.status === "cancelled";
  const secs = Math.ceil(left / 1000);
  return (
    <div className={`mb-3 rounded-xl px-3 py-2 text-sm ${cancelled ? "bg-rose-50 text-rose-800" : "bg-slate-100 text-slate-700"}`}>
      <div className="flex items-center justify-between gap-3">
        <p className="min-w-0">
          {cancelled ? "Today\u2019s class is cancelled." : `Class ended${session.endedAt ? ` at ${formatClock(session.endedAt)}` : ""}. Marking is closed.`}
          {left > 0 && (
            <span className="block font-medium">
              Parents will be told in {Math.floor(secs / 60)}:{String(secs % 60).padStart(2, "0")}
            </span>
          )}
        </p>
        {left > 0 ? (
          <Button className="min-h-10 shrink-0 px-4 text-sm" onClick={onUndo}>
            Undo
          </Button>
        ) : (
          <Button variant="secondary" className="min-h-10 shrink-0 px-3 text-sm" onClick={onReopen}>
            Reopen class
          </Button>
        )}
      </div>
    </div>
  );
}
