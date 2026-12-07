"use client";

import { useState } from "react";
import { useStore, type ImportPreview, type NewStudentInput } from "@/lib/store";
import { Badge, Button, Card, ErrorText, Field, Sheet, displayPhone, optInBadge } from "@/components/ui";
import type { Batch, Student } from "@/lib/types";

const EMPTY_FORM: NewStudentInput = { name: "", parentName: "", parentPhone: "", parentPhone2: "", batchIds: [] };
const SAMPLE_CSV = "Name,Parent Name,Parent Phone,Batches\nRohan Kumar,Anil Kumar,9876543210,Class 10 Maths\n";

export default function StudentsPage() {
  const { data, addStudent, setOptIn, archiveStudent } = useStore();
  const [query, setQuery] = useState("");
  const [adding, setAdding] = useState(false);
  const [importing, setImporting] = useState(false);
  const [selected, setSelected] = useState<Student | null>(null);
  if (!data) return null;

  const batches = data.batches.filter((b) => !b.archived);
  const batchName = new Map(data.batches.map((b) => [b.id, b.name]));
  const q = query.trim().toLowerCase();
  const students = data.students
    .filter((s) => !s.archived)
    .filter((s) => !q || s.name.toLowerCase().includes(q) || (s.parentName ?? "").toLowerCase().includes(q) || s.parentPhone.includes(q))
    .sort((a, b) => a.name.localeCompare(b.name));
  const confirmed = data.students.filter((s) => !s.archived && s.optIn === "confirmed").length;
  const total = data.students.filter((s) => !s.archived).length;
  // Keep the detail sheet showing the latest saved version of the student.
  const current = selected ? data.students.find((s) => s.id === selected.id) ?? null : null;

  return (
    <div>
      <div className="mb-4 flex items-center justify-between">
        <div>
          <h1 className="text-xl font-bold text-slate-900">Students</h1>
          <p className="text-sm text-slate-600">
            {total} students · {confirmed} parents opted in
          </p>
        </div>
      </div>

      <div className="mb-4 grid grid-cols-2 gap-2">
        <Button onClick={() => setAdding(true)}>+ Add student</Button>
        <Button variant="secondary" onClick={() => setImporting(true)}>
          Import Excel/CSV
        </Button>
      </div>

      {total > 0 && (
        <input
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search name, parent or number"
          className="mb-3 min-h-11 w-full rounded-xl border border-slate-300 bg-white px-3 text-base"
        />
      )}

      {total === 0 && (
        <Card className="text-center text-sm text-slate-600">
          No students yet. Add them one by one, or import your register as an Excel/CSV file. You only do this once.
        </Card>
      )}

      <ul className="space-y-2">
        {students.map((s) => (
          <li key={s.id}>
            <button onClick={() => setSelected(s)} className="w-full text-left">
              <Card className="active:bg-slate-50">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="truncate font-semibold text-slate-900">{s.name}</p>
                    <p className="truncate text-sm text-slate-600">
                      {s.parentName ?? "Parent"} · {displayPhone(s.parentPhone)}
                    </p>
                  </div>
                  {optInBadge(s.optIn)}
                </div>
                {s.batchIds.length > 0 && (
                  <p className="mt-2 truncate text-xs text-slate-500">{s.batchIds.map((id) => batchName.get(id)).filter(Boolean).join(" · ")}</p>
                )}
              </Card>
            </button>
          </li>
        ))}
      </ul>

      <Sheet open={adding} onClose={() => setAdding(false)} title="Add student">
        <AddStudentForm batches={batches} onSave={addStudent} onDone={() => setAdding(false)} />
      </Sheet>

      <Sheet open={importing} onClose={() => setImporting(false)} title="Import students">
        <ImportForm onDone={() => setImporting(false)} />
      </Sheet>

      <Sheet open={!!current} onClose={() => setSelected(null)} title={current?.name ?? ""}>
        {current && (
          <div className="space-y-4">
            <div className="space-y-1 text-sm text-slate-700">
              <p>Parent: {current.parentName ?? "—"}</p>
              <p>WhatsApp: {displayPhone(current.parentPhone)}</p>
              {current.parentPhone2 && <p>Second number: {displayPhone(current.parentPhone2)}</p>}
              <p>Batches: {current.batchIds.map((id) => batchName.get(id)).filter(Boolean).join(", ") || "None"}</p>
              <div className="pt-1">{optInBadge(current.optIn)}</div>
            </div>
            <div className="rounded-xl bg-slate-50 p-3 text-xs text-slate-600">
              <p className="mb-2 font-semibold text-slate-700">Demo: simulate the parent&apos;s WhatsApp reply</p>
              <div className="flex gap-2">
                <Button variant="secondary" className="min-h-10 flex-1 text-sm" onClick={() => setOptIn(current.id, "confirmed")}>
                  Parent replied YES
                </Button>
                <Button variant="secondary" className="min-h-10 flex-1 text-sm" onClick={() => setOptIn(current.id, "opted_out")}>
                  Parent replied STOP
                </Button>
              </div>
            </div>
            <Button
              variant="ghost"
              className="w-full text-rose-700"
              onClick={() => {
                if (window.confirm(`Archive ${current.name}? Their attendance history is kept.`)) {
                  archiveStudent(current.id);
                  setSelected(null);
                }
              }}
            >
              Archive student
            </Button>
          </div>
        )}
      </Sheet>
    </div>
  );
}

function BatchPicker({ batches, value, onChange }: { batches: Batch[]; value: string[]; onChange: (ids: string[]) => void }) {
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

function AddStudentForm({
  batches,
  onSave,
  onDone,
}: {
  batches: Batch[];
  onSave: (input: NewStudentInput) => Promise<string | null>;
  onDone: () => void;
}) {
  const [form, setForm] = useState(EMPTY_FORM);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const set = (k: keyof NewStudentInput) => (e: React.ChangeEvent<HTMLInputElement>) => setForm((f) => ({ ...f, [k]: e.target.value }));

  return (
    <form
      className="space-y-4"
      onSubmit={async (e) => {
        e.preventDefault();
        setBusy(true);
        const err = await onSave(form);
        setBusy(false);
        setError(err);
        if (!err) {
          setForm(EMPTY_FORM);
          onDone();
        }
      }}
    >
      <Field label="Student name" value={form.name} onChange={set("name")} required />
      <Field label="Parent name" value={form.parentName} onChange={set("parentName")} />
      <Field
        label="Parent WhatsApp number"
        value={form.parentPhone}
        onChange={set("parentPhone")}
        inputMode="tel"
        placeholder="98765 43210"
        required
      />
      <Field label="Second parent number (optional)" value={form.parentPhone2} onChange={set("parentPhone2")} inputMode="tel" />
      <BatchPicker batches={batches} value={form.batchIds} onChange={(batchIds) => setForm((f) => ({ ...f, batchIds }))} />
      <ErrorText>{error}</ErrorText>
      <Button type="submit" className="w-full" disabled={busy}>
        {busy ? "Saving…" : "Save and send opt-in"}
      </Button>
    </form>
  );
}

function ImportForm({ onDone }: { onDone: () => void }) {
  const { previewImport, applyImport } = useStore();
  const [csv, setCsv] = useState("");
  const [preview, setPreview] = useState<ImportPreview | null>(null);
  const [fileError, setFileError] = useState<string | null>(null);

  async function onFile(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!/\.(csv|txt)$/i.test(file.name)) {
      setFileError("Please save the Excel sheet as CSV (File → Save As → CSV) and upload that file.");
      return;
    }
    setFileError(null);
    const text = await file.text();
    setCsv(text);
    setPreview(previewImport(text));
  }

  return (
    <div className="space-y-4">
      <div className="rounded-xl bg-slate-50 p-3 text-sm text-slate-700">
        <p className="mb-1 font-semibold">Columns needed</p>
        <p>
          <strong>Name</strong>, <strong>Parent Phone</strong> (required) · Parent Name, Parent Phone 2, Batches (optional,
          separate several batches with ;)
        </p>
        <p className="mt-2 text-xs text-slate-500">
          Re-uploading an updated sheet is safe: existing students are updated, new ones added, nobody is deleted.
        </p>
      </div>

      <label className="block">
        <span className="mb-1 block text-sm font-medium text-slate-700">Upload CSV file</span>
        <input type="file" accept=".csv,text/csv,.txt" onChange={onFile} className="block w-full text-sm" />
      </label>
      <ErrorText>{fileError}</ErrorText>

      <details className="text-sm">
        <summary className="cursor-pointer font-medium text-emerald-700">Or paste rows here</summary>
        <textarea
          value={csv}
          onChange={(e) => setCsv(e.target.value)}
          placeholder={SAMPLE_CSV}
          rows={6}
          className="mt-2 w-full rounded-xl border border-slate-300 p-3 font-mono text-xs"
        />
        <Button variant="secondary" className="mt-2 w-full" onClick={() => setPreview(previewImport(csv))} disabled={!csv.trim()}>
          Check rows
        </Button>
      </details>

      {preview && (
        <div className="space-y-3">
          <div className="flex flex-wrap gap-2">
            <Badge tone="green">{preview.toCreate.length} new</Badge>
            <Badge tone="blue">{preview.toUpdate.length} to update</Badge>
            {preview.errors.length > 0 && <Badge tone="red">{preview.errors.length} with problems</Badge>}
          </div>
          {preview.errors.length > 0 && (
            <ul className="max-h-40 space-y-1 overflow-y-auto rounded-xl bg-rose-50 p-3 text-sm text-rose-800">
              {preview.errors.map((e) => (
                <li key={`${e.line}-${e.message}`}>
                  Line {e.line}: {e.message}
                </li>
              ))}
            </ul>
          )}
          {preview.unknownBatches.length > 0 && (
            <p className="rounded-xl bg-amber-50 p-3 text-sm text-amber-800">
              These batch names don&apos;t match any batch and will be skipped: {preview.unknownBatches.join(", ")}
            </p>
          )}
          <Button
            className="w-full"
            disabled={preview.toCreate.length + preview.toUpdate.length === 0}
            onClick={() => {
              applyImport(csv);
              setPreview(null);
              setCsv("");
              onDone();
            }}
          >
            Import {preview.toCreate.length + preview.toUpdate.length} students
            {preview.errors.length > 0 ? " (skip problem rows)" : ""}
          </Button>
        </div>
      )}
    </div>
  );
}
