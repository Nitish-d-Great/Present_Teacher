"use client";

import { useState } from "react";
import { useStore } from "@/lib/store";
import { renderMessage } from "@/lib/templates";
import { dayOfWeekOf, formatHM, formatShortDate, todayIST } from "@/lib/time";
import { Button, CheckField, ErrorText, Field, Sheet } from "@/components/ui";
import type { Batch } from "@/lib/types";

/**
 * Moves one day's class to another time. With `date`, it's for that day (the class page);
 * without, the owner picks the day (the Batches screen).
 */
export function RescheduleSheet({ batch, date, open, onClose }: { batch: Batch; date?: string; open: boolean; onClose: () => void }) {
  const { data, rescheduleClass } = useStore();
  const [form, setForm] = useState({ date: date ?? "", start: batch.start, end: batch.end, notifyParents: true });
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  if (!data) return null;

  const wrongDay = !!form.date && !batch.days.includes(dayOfWeekOf(form.date));
  const timesOk = !!form.start && !!form.end && form.end > form.start;
  const preview =
    form.date && timesOk && !wrongDay
      ? renderMessage("rescheduled", data.centre.language, {
          centre: data.centre.name,
          subject: batch.subject,
          date: formatShortDate(form.date),
          time: `${formatHM(form.start)}–${formatHM(form.end)}`,
          start: formatHM(batch.start),
        })
      : null;

  return (
    <Sheet open={open} onClose={onClose} title={`Change time · ${batch.name}`}>
      <form
        className="space-y-4"
        onSubmit={async (e) => {
          e.preventDefault();
          setBusy(true);
          const err = await rescheduleClass({ batchId: batch.id, ...form });
          setBusy(false);
          setError(err);
          if (!err) onClose();
        }}
      >
        <p className="text-sm text-slate-600">
          For one day only. Usually {formatHM(batch.start)}–{formatHM(batch.end)}.
        </p>
        {!date && (
          <Field
            label="Date"
            type="date"
            min={todayIST()}
            value={form.date}
            onChange={(e) => setForm({ ...form, date: e.target.value })}
            required
          />
        )}
        {wrongDay && <p className="rounded-xl bg-amber-50 px-3 py-2 text-sm text-amber-800">This batch has no class on {formatShortDate(form.date)}.</p>}
        <div className="grid grid-cols-2 gap-3">
          <Field label="New start" type="time" value={form.start} onChange={(e) => setForm({ ...form, start: e.target.value })} required />
          <Field label="New end" type="time" value={form.end} onChange={(e) => setForm({ ...form, end: e.target.value })} required />
        </div>
        <CheckField checked={form.notifyParents} onChange={(notifyParents) => setForm({ ...form, notifyParents })}>
          Tell parents (sent 2 minutes after you save, so you can undo a mistake first)
        </CheckField>
        {form.notifyParents && preview && (
          <div>
            <p className="mb-1 text-xs font-medium text-slate-500">Parents will see</p>
            <p className="whitespace-pre-line rounded-xl bg-sky-50 px-3 py-2 text-sm text-slate-800">{preview}</p>
          </div>
        )}
        <ErrorText>{error}</ErrorText>
        <Button type="submit" className="w-full" disabled={busy || !form.date || !timesOk || wrongDay}>
          {busy ? "Saving…" : "Change time"}
        </Button>
      </form>
    </Sheet>
  );
}
