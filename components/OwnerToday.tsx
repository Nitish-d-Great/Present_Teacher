"use client";

import { useEffect, useState } from "react";
import * as actions from "@/app/actions";
import { holidayFor, sessionKey, studentMark } from "@/lib/attendance";
import { ATTENTION_MISSED, ATTENTION_WINDOW, type AttentionRow } from "@/lib/dashboard";
import { formatHM, formatShortDate, minutesNowIST, toMinutes, todayIST } from "@/lib/time";
import { Card, displayPhone } from "@/components/ui";
import type { Batch, CentreData } from "@/lib/types";

/** Today across all batches: how many students came out of those expected, and where each class is. */
export function TodayGlance({ data, batches, now }: { data: CentreData; batches: Batch[]; now: Date }) {
  const date = todayIST(now);
  const mins = minutesNowIST(now);
  let expected = 0; // students in classes that have started (or ended)
  let came = 0;
  let later = 0; // students in classes that haven't started yet
  let firstLater: string | null = null;
  const counts = { running: 0, ended: 0, cancelled: 0, holiday: 0, later: 0, notEnded: 0 };

  for (const b of batches) {
    const session = data.sessions[sessionKey(b.id, date)];
    const holiday = holidayFor(data.holidays, b.id, date) && !session?.events.length;
    if (holiday) {
      counts.holiday++;
      continue;
    }
    if (session?.status === "cancelled") {
      counts.cancelled++;
      continue;
    }
    const roster = data.students.filter((s) => !s.archived && s.batchIds.includes(b.id));
    const marked = !!session?.events.length;
    if (session?.status === "ended") counts.ended++;
    else if (mins < toMinutes(b.start) && !marked) {
      counts.later++;
      later += roster.length;
      firstLater ??= b.start;
      continue;
    } else if (mins < toMinutes(b.end)) counts.running++;
    else counts.notEnded++;

    expected += roster.length;
    if (session) came += roster.filter((s) => studentMark(session.events, s.id).status !== "none").length;
  }

  const pills = [
    counts.running && `${counts.running} running`,
    counts.ended && `${counts.ended} ended`,
    counts.notEnded && `${counts.notEnded} not ended`,
    counts.later && `${counts.later} later`,
    counts.cancelled && `${counts.cancelled} cancelled`,
    counts.holiday && `${counts.holiday} on holiday`,
  ].filter(Boolean) as string[];
  const pct = expected ? Math.round((came / expected) * 100) : 0;

  return (
    <Card className="mb-3">
      <div className="flex items-baseline justify-between gap-3">
        <p className="font-semibold text-slate-900">Today at a glance</p>
        {expected > 0 && <p className="text-sm font-semibold text-emerald-700">{pct}%</p>}
      </div>
      <p className="mt-1 text-sm text-slate-600">
        {expected > 0 ? (
          <>
            <span className="text-2xl font-bold text-slate-900">{came}</span> of {expected} students came, in classes so far
          </>
        ) : firstLater ? (
          `First class at ${formatHM(firstLater)}.`
        ) : (
          "No classes to attend today."
        )}
      </p>
      {expected > 0 && (
        <div className="mt-2 h-2 overflow-hidden rounded-full bg-slate-100">
          <div className="h-full rounded-full bg-emerald-500 transition-all" style={{ width: `${pct}%` }} />
        </div>
      )}
      {later > 0 && expected > 0 && (
        <p className="mt-2 text-xs text-slate-500">
          {later} more student{later === 1 ? "" : "s"} in later classes
        </p>
      )}
      {pills.length > 0 && (
        <div className="mt-3 flex flex-wrap gap-2">
          {pills.map((p) => (
            <span key={p} className="rounded-full bg-slate-100 px-2.5 py-1 text-xs font-medium text-slate-700">
              {p}
            </span>
          ))}
        </div>
      )}
    </Card>
  );
}

const SHOW_FIRST = 5;

/** Students who keep missing class, with a quick way to call the parent. */
export function NeedsAttention() {
  const [rows, setRows] = useState<AttentionRow[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [all, setAll] = useState(false);

  useEffect(() => {
    actions
      .getAttentionAction()
      .then((r) => {
        setRows(r.data ?? null);
        setError(r.error ?? null);
      })
      .catch(() => setError("No connection to the server. Please try again."));
  }, []);

  if (error) return <Card className="mb-3 text-sm text-rose-700">{error}</Card>;
  if (!rows) return null;

  const shown = all ? rows : rows.slice(0, SHOW_FIRST);
  return (
    <Card className="mb-3">
      <div className="flex items-baseline justify-between gap-3">
        <p className="font-semibold text-slate-900">Needs attention</p>
        {rows.length > 0 && <p className="text-sm font-semibold text-rose-700">{rows.length}</p>}
      </div>
      <p className="text-xs text-slate-500">
        Missed {ATTENTION_MISSED} or more of their last {ATTENTION_WINDOW} classes
      </p>
      {rows.length === 0 ? (
        <p className="pt-2 text-sm text-slate-600">Nobody right now. Everyone is coming regularly.</p>
      ) : (
        <ul className="mt-1 divide-y divide-slate-100">
          {shown.map((r) => (
            <li key={`${r.student.id}:${r.batch.id}`} className="flex items-center justify-between gap-3 py-3">
              <div className="min-w-0">
                <p className="truncate font-medium text-slate-900">{r.student.name}</p>
                <p className="truncate text-sm text-slate-600">
                  Missed {r.missed} of last {r.of} · {r.batch.name}
                </p>
                <p className="truncate text-xs text-slate-500">
                  {r.lastCame ? `Last came ${formatShortDate(r.lastCame)}` : "Hasn't come recently"} · {r.student.parentName ?? "Parent"}{" "}
                  {displayPhone(r.student.parentPhone)}
                </p>
              </div>
              <a
                href={`tel:${r.student.parentPhone}`}
                className="flex min-h-10 shrink-0 items-center rounded-xl border border-slate-300 bg-white px-3 text-sm font-semibold text-emerald-700"
              >
                📞 Call
              </a>
            </li>
          ))}
        </ul>
      )}
      {rows.length > SHOW_FIRST && (
        <button className="mt-1 text-sm font-medium text-emerald-700" onClick={() => setAll((a) => !a)}>
          {all ? "Show fewer" : `Show all ${rows.length}`}
        </button>
      )}
    </Card>
  );
}
