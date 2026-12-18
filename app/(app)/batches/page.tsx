"use client";

import { useState } from "react";
import { useStore } from "@/lib/store";
import { DAY_LABELS, formatHM, formatShortDate } from "@/lib/time";
import { RescheduleSheet } from "@/components/RescheduleSheet";
import { Button, Card, ErrorText, Field, Sheet } from "@/components/ui";
import type { Batch } from "@/lib/types";

type FormState = { id?: string; name: string; subject: string; days: number[]; start: string; end: string };
const EMPTY: FormState = { name: "", subject: "", days: [1, 2, 3, 4, 5, 6], start: "16:00", end: "17:30" };
// Monday first, the way most Indian timetables are written.
const DAY_ORDER = [1, 2, 3, 4, 5, 6, 0];

function daysText(days: number[]): string {
  if (days.length === 7) return "Every day";
  if (days.length === 6 && !days.includes(0)) return "Mon–Sat";
  return DAY_ORDER.filter((d) => days.includes(d)).map((d) => DAY_LABELS[d]).join(", ");
}

export default function BatchesPage() {
  const { data, saveBatch, archiveBatch, isOwner, undoReschedule } = useStore();
  const [form, setForm] = useState<FormState | null>(null);
  const [moving, setMoving] = useState<Batch | null>(null);
  const [error, setError] = useState<string | null>(null);
  if (!data) return null;

  const batches = data.batches.filter((b) => !b.archived).sort((a, b) => a.start.localeCompare(b.start));
  const countFor = (id: string) => data.students.filter((s) => !s.archived && s.batchIds.includes(id)).length;
  // One-off time changes, today and later.
  const changesFor = (id: string) =>
    Object.values(data.sessions)
      .filter((s) => s.batchId === id && s.start && s.end && s.status === "scheduled")
      .sort((a, b) => a.date.localeCompare(b.date));

  function edit(b: Batch) {
    setError(null);
    setForm({ id: b.id, name: b.name, subject: b.subject, days: b.days, start: b.start, end: b.end });
  }

  return (
    <div>
      <h1 className="text-xl font-bold text-slate-900">Batches</h1>
      <p className="mb-4 text-sm text-slate-600">{batches.length} active batches</p>

      {!isOwner && <p className="mb-4 rounded-xl bg-slate-100 px-3 py-2 text-sm text-slate-600">Only the centre owner can create or change batches.</p>}
      {isOwner && (
      <Button
        className="mb-4 w-full"
        onClick={() => {
          setError(null);
          setForm(EMPTY);
        }}
      >
        + Create batch
      </Button>
      )}

      <ul className="space-y-2">
        {batches.map((b) => (
          <li key={b.id}>
            <button onClick={() => isOwner && edit(b)} disabled={!isOwner} className="w-full text-left">
              <Card className="active:bg-slate-50">
                <p className="font-semibold text-slate-900">{b.name}</p>
                <p className="text-sm text-slate-600">
                  {b.subject} · {formatHM(b.start)}–{formatHM(b.end)}
                </p>
                <p className="mt-1 text-xs text-slate-500">
                  {daysText(b.days)} · {countFor(b.id)} students
                </p>
              </Card>
            </button>
            {(isOwner || changesFor(b.id).length > 0) && (
              <div className="mt-1 space-y-1 px-1">
                {changesFor(b.id).map((s) => (
                  <p key={s.date} className="flex items-center justify-between gap-2 text-xs text-sky-800">
                    <span>
                      🕒 {formatShortDate(s.date)}: {formatHM(s.start!)}–{formatHM(s.end!)} instead
                    </span>
                    {isOwner && (
                      <button
                        className="font-medium underline"
                        onClick={() => window.confirm(`Put ${formatShortDate(s.date)} back to the usual time?`) && undoReschedule(b.id, s.date)}
                      >
                        Undo
                      </button>
                    )}
                  </p>
                ))}
                {isOwner && (
                  <button className="text-xs font-medium text-emerald-700 underline" onClick={() => setMoving(b)}>
                    Change time for one day
                  </button>
                )}
              </div>
            )}
          </li>
        ))}
      </ul>

      {moving && <RescheduleSheet key={moving.id} batch={moving} open onClose={() => setMoving(null)} />}

      <Sheet open={!!form} onClose={() => setForm(null)} title={form?.id ? "Edit batch" : "Create batch"}>
        {form && (
          <form
            className="space-y-4"
            onSubmit={async (e) => {
              e.preventDefault();
              const err = await saveBatch(form);
              setError(err);
              if (!err) setForm(null);
            }}
          >
            <Field
              label="Batch name"
              value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
              placeholder="e.g. Class 12 Chemistry"
              required
            />
            <Field
              label="Subject"
              hint="Used in parent messages: “entered the Chemistry class”"
              value={form.subject}
              onChange={(e) => setForm({ ...form, subject: e.target.value })}
              placeholder="e.g. Chemistry"
              required
            />
            <div>
              <span className="mb-1 block text-sm font-medium text-slate-700">Days</span>
              <div className="grid grid-cols-7 gap-1">
                {DAY_ORDER.map((d) => {
                  const on = form.days.includes(d);
                  return (
                    <button
                      type="button"
                      key={d}
                      onClick={() => setForm({ ...form, days: on ? form.days.filter((x) => x !== d) : [...form.days, d] })}
                      className={`min-h-11 rounded-lg text-sm font-semibold ${on ? "bg-emerald-600 text-white" : "border border-slate-300 bg-white text-slate-600"}`}
                    >
                      {DAY_LABELS[d]}
                    </button>
                  );
                })}
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <Field label="Starts" type="time" value={form.start} onChange={(e) => setForm({ ...form, start: e.target.value })} required />
              <Field label="Ends" type="time" value={form.end} onChange={(e) => setForm({ ...form, end: e.target.value })} required />
            </div>
            <ErrorText>{error}</ErrorText>
            <Button type="submit" className="w-full">
              {form.id ? "Save changes" : "Create batch"}
            </Button>
            {form.id && (
              <Button
                type="button"
                variant="ghost"
                className="w-full text-rose-700"
                onClick={() => {
                  if (window.confirm("Archive this batch? Its attendance history is kept.")) {
                    archiveBatch(form.id!);
                    setForm(null);
                  }
                }}
              >
                Archive batch
              </Button>
            )}
          </form>
        )}
      </Sheet>
    </div>
  );
}
