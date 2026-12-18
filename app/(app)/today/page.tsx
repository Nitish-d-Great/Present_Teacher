"use client";

import Link from "next/link";
import { useStore } from "@/lib/store";
import { useNow } from "@/lib/useNow";
import { dayOfWeekIST, formatHM, formatLongDate, formatShortDate, minutesNowIST, toMinutes, todayIST } from "@/lib/time";
import { holidayFor, isMoved, sessionKey, studentMark, withDayTimes } from "@/lib/attendance";
import { Badge, Button, Card } from "@/components/ui";
import { NeedsAttention, TodayGlance } from "@/components/OwnerToday";

export default function TodayPage() {
  const { data, loadSampleData, isOwner } = useStore();
  const now = useNow();
  if (!data) return null;

  const date = todayIST(now);
  const mins = minutesNowIST(now);
  // Each with today's times (a class moved to another time today shows, sorts and runs at the new time).
  const batches = data.batches
    .filter((b) => !b.archived && b.days.includes(dayOfWeekIST(now)))
    .map((b) => withDayTimes(b, data.sessions[sessionKey(b.id, date)]))
    .sort((a, b) => a.start.localeCompare(b.start));

  return (
    <div>
      <div className="flex items-start justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-slate-900">Today</h1>
          <p className="mb-4 text-sm text-slate-600">{formatLongDate(now)}</p>
        </div>
        {data.batches.length > 0 && (
          <Link href="/holidays" className="shrink-0 rounded-lg px-2 py-1 text-sm font-medium text-emerald-700">
            🏖 Holidays
          </Link>
        )}
      </div>

      {(() => {
        const next = data.holidays.find((h) => h.batchId === null && h.date > date);
        return next ? (
          <p className="mb-3 rounded-xl bg-sky-50 px-3 py-2 text-sm text-sky-800">
            Next holiday: {formatShortDate(next.date)}
            {next.reason ? ` (${next.reason})` : ""}
          </p>
        ) : null;
      })()}

      {data.batches.length === 0 && (
        <Card className="space-y-3 text-center">
          <p className="font-semibold text-slate-800">Welcome! Let&apos;s set up your centre.</p>
          <p className="text-sm text-slate-600">Create your batches, then add students one by one or from an Excel/CSV file.</p>
          <Link href="/batches" className="block">
            <Button className="w-full">Create your first batch</Button>
          </Link>
          {isOwner && (
            <Button variant="ghost" className="w-full" onClick={loadSampleData}>
              Or load sample data to try it out
            </Button>
          )}
        </Card>
      )}

      {isOwner && batches.length > 0 && <TodayGlance data={data} batches={batches} now={now} />}
      {isOwner && data.batches.length > 0 && <NeedsAttention />}

      {data.batches.length > 0 && batches.length === 0 && (
        <Card className="text-center text-slate-600">No classes scheduled today.</Card>
      )}

      <div className="space-y-3">
        {batches.map((b) => {
          const session = data.sessions[sessionKey(b.id, date)];
          const roster = data.students.filter((s) => !s.archived && s.batchIds.includes(b.id));
          const inCount = session ? roster.filter((s) => studentMark(session.events, s.id).status === "in").length : 0;
          const started = mins >= toMinutes(b.start);
          const over = mins >= toMinutes(b.end);

          const holiday = holidayFor(data.holidays, b.id, date);
          let badge = <Badge>Upcoming</Badge>;
          if (holiday) badge = <Badge tone="blue">Holiday{holiday.reason ? ` · ${holiday.reason}` : ""}</Badge>;
          else if (session?.status === "cancelled") badge = <Badge tone="red">Cancelled</Badge>;
          else if (session?.status === "ended") badge = <Badge tone="slate">Ended</Badge>;
          else if (started && !over) badge = <Badge tone="green">In progress</Badge>;
          else if (over) badge = <Badge tone="amber">Not ended</Badge>;

          return (
            <Link key={b.id} href={`/session/${b.id}`} className="block">
              <Card className="flex items-center gap-4 active:bg-slate-50">
                <div className="w-16 shrink-0 text-center">
                  <p className="text-sm font-bold text-slate-900">{formatHM(b.start)}</p>
                  <p className="text-xs text-slate-500">{formatHM(b.end)}</p>
                </div>
                <div className="min-w-0 flex-1">
                  <p className="truncate font-semibold text-slate-900">{b.name}</p>
                  <div className="mt-1 flex flex-wrap items-center gap-2">
                    {badge}
                    {isMoved(session) && <Badge tone="blue">Time changed</Badge>}
                    {session?.notArrivedSent && <Badge tone="blue">Not arrived sent</Badge>}
                  </div>
                </div>
                <div className="shrink-0 text-right">
                  <p className="text-2xl font-bold text-emerald-700">
                    {inCount}
                    <span className="text-base font-medium text-slate-400">/{roster.length}</span>
                  </p>
                  <p className="text-xs text-slate-500">in</p>
                </div>
              </Card>
            </Link>
          );
        })}
      </div>
    </div>
  );
}
