"use client";

import Link from "next/link";
import { useState } from "react";
import { useStore, type ImportPreview } from "@/lib/store";
import { AddStudentForm, BatchPicker } from "@/components/AddStudentForm";
import { ParentConnect } from "@/components/ParentConnect";
import { Badge, Button, Card, CheckField, ErrorText, Sheet, displayPhone, optInBadge } from "@/components/ui";
import type { Batch, Student } from "@/lib/types";

const SAMPLE_CSV = "Name,Parent Name,Parent Phone,Batches\nRohan Kumar,Anil Kumar,9876543210,Class 10 Maths\n";

export default function StudentsPage() {
  const { data, addStudent, archiveStudent, isOwner } = useStore();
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
            {total} students · {confirmed} connected on Telegram
          </p>
        </div>
      </div>

      <div className={`mb-4 grid gap-2 ${isOwner ? "grid-cols-2" : "grid-cols-1"}`}>
        <Button onClick={() => setAdding(true)}>+ Add student</Button>
        {isOwner && (
          <Button variant="secondary" onClick={() => setImporting(true)}>
            Import Excel/CSV
          </Button>
        )}
      </div>

      {total > 0 && total > confirmed && (
        <Link
          href="/connect"
          className="mb-4 flex min-h-12 items-center justify-between rounded-xl border border-sky-200 bg-sky-50 px-4 text-sm font-semibold text-sky-800 active:bg-sky-100"
        >
          <span>📲 Connect parents for a whole batch</span>
          <span aria-hidden>→</span>
        </Link>
      )}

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
        <AddStudentForm batches={batches} onSave={(input) => addStudent(input)} onDone={() => setAdding(false)} />
      </Sheet>

      <Sheet open={importing} onClose={() => setImporting(false)} title="Import students">
        <ImportForm onDone={() => setImporting(false)} />
      </Sheet>

      <Sheet open={!!current} onClose={() => setSelected(null)} title={current?.name ?? ""}>
        {current && (
          <div className="space-y-4">
            <div className="space-y-1 text-sm text-slate-700">
              <p>Parent: {current.parentName ?? "—"}</p>
              <p>Mobile: {displayPhone(current.parentPhone)}</p>
              {current.parentPhone2 && <p>Second number: {displayPhone(current.parentPhone2)}</p>}
              {!isOwner && <p>Batches: {current.batchIds.map((id) => batchName.get(id)).filter(Boolean).join(", ") || "None"}</p>}
              <div className="pt-1">{optInBadge(current.optIn)}</div>
            </div>
            {isOwner && <StudentBatches key={current.id} student={current} batches={batches} />}
            <ParentConnect student={current} centreName={data.centre.name} />
            {isOwner && (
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
            )}
          </div>
        )}
      </Sheet>
    </div>
  );
}

function ImportForm({ onDone }: { onDone: () => void }) {
  const { previewImport, applyImport } = useStore();
  const [csv, setCsv] = useState("");
  const [preview, setPreview] = useState<ImportPreview | null>(null);
  const [permission, setPermission] = useState(false);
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
          {preview.toCreate.length > 0 && (
            <CheckField checked={permission} onChange={setPermission}>
              The parents of these students have agreed to the centre keeping their details and sending attendance updates.
            </CheckField>
          )}
          <Button
            className="w-full"
            disabled={preview.toCreate.length + preview.toUpdate.length === 0 || (preview.toCreate.length > 0 && !permission)}
            onClick={() => {
              applyImport(csv, permission);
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

/** Owner: move a student to other batches (or up a class). Their past attendance stays in the old batch's reports. */
function StudentBatches({ student, batches }: { student: Student; batches: Batch[] }) {
  const { setStudentBatches } = useStore();
  const [ids, setIds] = useState(student.batchIds);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const changed = ids.length !== student.batchIds.length || ids.some((id) => !student.batchIds.includes(id));
  return (
    <div className="space-y-2 rounded-xl border border-slate-200 p-3">
      <BatchPicker batches={batches} value={ids} onChange={setIds} />
      {changed && (
        <>
          <p className="text-xs text-slate-500">Past attendance stays in the old batch&apos;s reports. New batches count from today.</p>
          <ErrorText>{error}</ErrorText>
          <div className="flex gap-2">
            <Button variant="secondary" className="min-h-10 flex-1 text-sm" onClick={() => setIds(student.batchIds)}>
              Undo
            </Button>
            <Button
              className="min-h-10 flex-1 text-sm"
              disabled={busy}
              onClick={async () => {
                setBusy(true);
                setError(await setStudentBatches(student.id, ids));
                setBusy(false);
              }}
            >
              {busy ? "Saving…" : "Save batches"}
            </Button>
          </div>
        </>
      )}
    </div>
  );
}
