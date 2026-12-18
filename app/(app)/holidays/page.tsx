"use client";

import Link from "next/link";
import { useState } from "react";
import { useStore } from "@/lib/store";
import { useNow } from "@/lib/useNow";
import { renderMessage } from "@/lib/templates";
import { dayOfWeekOf, formatShortDate, todayIST } from "@/lib/time";
import { Badge, Button, Card, CheckField, ErrorText, Field } from "@/components/ui";
import type { HolidayInput } from "@/lib/types";

export default function HolidaysPage() {
  const { data, isOwner, addHoliday, removeHoliday } = useStore();
  const now = useNow(60_000);
  const today = todayIST(now);
  const [form, setForm] = useState<HolidayInput>({ date: "", batchId: null, reason: "", notifyParents: true });
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  if (!data) return null;

  const batches = data.batches.filter((b) => !b.archived).sort((a, b) => a.start.localeCompare(b.start));
  const batchName = (id: string | null) => (id ? (data.batches.find((b) => b.id === id)?.name ?? "A batch") : "Whole centre");

  // Which batches would have had class that day, and what parents will read.
  const chosen = form.batchId ? batches.filter((b) => b.id === form.batchId) : batches;
  const affected = form.date ? chosen.filter((b) => b.days.includes(dayOfWeekOf(form.date))) : [];
  const preview =
    form.date && affected.length
      ? renderMessage("holiday", data.centre.language, {
          centre: data.centre.name,
          date: formatShortDate(form.date),
          reason: form.reason.trim() || undefined,
          subject: form.batchId ? affected[0].subject : undefined,
        })
      : null;

  return (
    <div className="space-y-4">
      <div>
        <Link href="/today" className="text-sm font-medium text-emerald-700">
          ← Today
        </Link>
        <h1 className="mt-2 text-xl font-bold text-slate-900">Holidays</h1>
        <p className="text-sm text-slate-600">On a holiday there&apos;s no class and no &quot;Not arrived&quot; alerts. Parents get one message.</p>
      </div>

      {isOwner && (
        <Card>
          <form
            className="space-y-4"
            onSubmit={async (e) => {
              e.preventDefault();
              setBusy(true);
              const err = await addHoliday(form);
              setBusy(false);
              setError(err);
              if (!err) setForm({ date: "", batchId: null, reason: "", notifyParents: true });
            }}
          >
            <h2 className="font-semibold text-slate-900">Add a holiday</h2>
            <Field label="Date" type="date" min={today} value={form.date} onChange={(e) => setForm({ ...form, date: e.target.value })} required />
            <Field
              label="Reason (optional)"
              hint="Shown to parents"
              placeholder="e.g. Diwali"
              maxLength={40}
              value={form.reason}
              onChange={(e) => setForm({ ...form, reason: e.target.value })}
            />
            <label className="block">
              <span className="mb-1 block text-sm font-medium text-slate-700">For</span>
              <select
                value={form.batchId ?? ""}
                onChange={(e) => setForm({ ...form, batchId: e.target.value || null })}
                className="min-h-12 w-full rounded-xl border border-slate-300 bg-white px-3 text-base"
              >
                <option value="">All batches (centre closed)</option>
                {batches.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.name}
                  </option>
                ))}
              </select>
            </label>

            {form.date && (
              <p className={`rounded-xl px-3 py-2 text-sm ${affected.length ? "bg-slate-50 text-slate-700" : "bg-amber-50 text-amber-800"}`}>
                {affected.length
                  ? `Classes off on ${formatShortDate(form.date)}: ${affected.map((b) => b.name).join(", ")}`
                  : `${form.batchId ? "This batch has no" : "No batch has"} class on ${formatShortDate(form.date)}.`}
              </p>
            )}

            <CheckField checked={form.notifyParents} onChange={(notifyParents) => setForm({ ...form, notifyParents })}>
              Tell parents (sent 2 minutes after you add it, so you can remove a mistake first)
            </CheckField>
            {form.notifyParents && preview && (
              <div>
                <p className="mb-1 text-xs font-medium text-slate-500">Parents will see</p>
                <p className="whitespace-pre-line rounded-xl bg-sky-50 px-3 py-2 text-sm text-slate-800">{preview}</p>
              </div>
            )}

            <ErrorText>{error}</ErrorText>
            <Button type="submit" className="w-full" disabled={busy || !form.date || !affected.length}>
              {busy ? "Adding…" : "Add holiday"}
            </Button>
          </form>
        </Card>
      )}

      <Card>
        <h2 className="mb-1 font-semibold text-slate-900">Coming up</h2>
        {data.holidays.length === 0 ? (
          <p className="py-2 text-sm text-slate-500">No holidays added.</p>
        ) : (
          <ul className="divide-y divide-slate-100">
            {data.holidays.map((h) => (
              <li key={h.id} className="flex items-center justify-between gap-3 py-3">
                <div className="min-w-0">
                  <p className="font-medium text-slate-900">
                    {formatShortDate(h.date)}
                    {h.reason ? ` · ${h.reason}` : ""}
                    {h.date === today && (
                      <span className="ml-2 align-middle">
                        <Badge tone="blue">Today</Badge>
                      </span>
                    )}
                  </p>
                  <p className="truncate text-sm text-slate-500">{batchName(h.batchId)}</p>
                </div>
                {isOwner && (
                  <button
                    className="shrink-0 text-sm font-medium text-rose-700 underline"
                    onClick={() => {
                      if (window.confirm(`Remove the holiday on ${formatShortDate(h.date)}? Parents who were already told will get a "please ignore" message.`)) {
                        removeHoliday(h.id);
                      }
                    }}
                  >
                    Remove
                  </button>
                )}
              </li>
            ))}
          </ul>
        )}
      </Card>
    </div>
  );
}
