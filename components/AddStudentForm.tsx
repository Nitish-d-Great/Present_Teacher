"use client";

import { useState } from "react";
import { Button, CheckField, ErrorText, Field } from "@/components/ui";
import type { Batch, NewStudentInput } from "@/lib/types";

export function BatchPicker({ batches, value, onChange }: { batches: Batch[]; value: string[]; onChange: (ids: string[]) => void }) {
  if (!batches.length) return <p className="text-sm text-slate-500">No batches yet. Create batches first to assign students.</p>;
  return (
    <div>
      <span className="mb-1 block text-sm font-medium text-slate-700">Batches</span>
      <div className="flex flex-wrap gap-2">
        {batches.map((b) => {
          const on = value.includes(b.id);
          return (
            <button
              type="button"
              key={b.id}
              aria-pressed={on}
              onClick={() => onChange(on ? value.filter((x) => x !== b.id) : [...value, b.id])}
              className={`min-h-10 rounded-full border px-3 text-sm font-medium ${on ? "border-emerald-600 bg-emerald-600 text-white" : "border-slate-300 bg-white text-slate-700"}`}
            >
              {b.name}
            </button>
          );
        })}
      </div>
    </div>
  );
}

/**
 * Add one student. Used on the Students screen, and on the marking screen for a student
 * who turns up new mid-class (there the batch is pre-selected and they can be marked In at once).
 */
export function AddStudentForm({
  batches,
  initialBatchIds = [],
  onSave,
  onDone,
  markInLabel,
}: {
  batches: Batch[];
  initialBatchIds?: string[];
  onSave: (input: NewStudentInput, markIn: boolean) => Promise<string | null>;
  onDone: () => void;
  /** When set, shows a second button that saves the student and marks them In. */
  markInLabel?: string;
}) {
  const empty: NewStudentInput = { name: "", parentName: "", parentPhone: "", parentPhone2: "", batchIds: initialBatchIds, parentPermission: false };
  const [form, setForm] = useState(empty);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const set = (k: keyof NewStudentInput) => (e: React.ChangeEvent<HTMLInputElement>) => setForm((f) => ({ ...f, [k]: e.target.value }));

  async function save(markIn: boolean) {
    if (!form.parentPermission) return setError("Please tick the box to confirm you have the parents' permission");
    setBusy(true);
    const err = await onSave(form, markIn);
    setBusy(false);
    setError(err);
    if (!err) {
      setForm(empty);
      onDone();
    }
  }

  return (
    <form
      className="space-y-4"
      onSubmit={(e) => {
        e.preventDefault();
        save(!!markInLabel);
      }}
    >
      <Field label="Student name" value={form.name} onChange={set("name")} autoFocus required />
      <Field label="Parent name" value={form.parentName} onChange={set("parentName")} />
      <Field
        label="Parent mobile number"
        value={form.parentPhone}
        onChange={set("parentPhone")}
        inputMode="tel"
        placeholder="98765 43210"
        required
      />
      <Field label="Second parent number (optional)" value={form.parentPhone2} onChange={set("parentPhone2")} inputMode="tel" />
      <BatchPicker batches={batches} value={form.batchIds} onChange={(batchIds) => setForm((f) => ({ ...f, batchIds }))} />
      <CheckField checked={form.parentPermission} onChange={(parentPermission) => setForm((f) => ({ ...f, parentPermission }))}>
        The parent has agreed to the centre keeping these details and sending attendance updates.
      </CheckField>
      <ErrorText>{error}</ErrorText>
      {markInLabel ? (
        <div className="space-y-2">
          <Button type="submit" className="w-full" disabled={busy}>
            {busy ? "Saving…" : markInLabel}
          </Button>
          <Button
            type="button"
            variant="secondary"
            className="w-full"
            disabled={busy || !form.name.trim() || !form.parentPhone.trim()}
            onClick={() => save(false)}
          >
            Save only
          </Button>
        </div>
      ) : (
        <Button type="submit" className="w-full" disabled={busy}>
          {busy ? "Saving…" : "Save and send opt-in"}
        </Button>
      )}
    </form>
  );
}
