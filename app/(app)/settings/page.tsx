"use client";

import Link from "next/link";
import { useState } from "react";
import { useStore } from "@/lib/store";
import { renderMessage } from "@/lib/templates";
import { Button, Card, ErrorText, Field } from "@/components/ui";
import { StaffSettings } from "@/components/StaffSettings";
import { AccountSettings } from "@/components/AccountSettings";
import { NOT_ARRIVED_DELAYS, type AlertKey, type CentreSettingsInput, type Lang } from "@/lib/types";

const LANGUAGES: { value: Lang; label: string }[] = [
  { value: "en", label: "English" },
  { value: "hi", label: "हिंदी" },
  { value: "both", label: "Both" },
];

const ALERTS: { key: AlertKey; label: string; detail: string }[] = [
  { key: "arrived", label: "Arrived", detail: "When a student is marked In" },
  { key: "not_arrived", label: "Not arrived", detail: "When a student isn't marked in time" },
  { key: "left_early", label: "Left early", detail: "When a student leaves before class ends" },
  { key: "class_ended", label: "Class ended", detail: "To parents of students who were in class" },
  { key: "class_cancelled", label: "Class cancelled", detail: "To parents of every student in the batch" },
];

function Toggle({ on, onChange, label }: { on: boolean; onChange: (v: boolean) => void; label: string }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={on}
      aria-label={label}
      onClick={() => onChange(!on)}
      className={`relative h-8 w-14 shrink-0 rounded-full transition-colors ${on ? "bg-emerald-600" : "bg-slate-300"}`}
    >
      <span className={`absolute top-1 h-6 w-6 rounded-full bg-white shadow transition-all ${on ? "left-7" : "left-1"}`} />
    </button>
  );
}

function Choice<T extends string | number>({
  options,
  value,
  onChange,
}: {
  options: { value: T; label: string }[];
  value: T;
  onChange: (v: T) => void;
}) {
  return (
    <div className="grid gap-1 rounded-xl bg-slate-100 p-1" style={{ gridTemplateColumns: `repeat(${options.length}, minmax(0, 1fr))` }}>
      {options.map((o) => (
        <button
          type="button"
          key={String(o.value)}
          aria-pressed={o.value === value}
          onClick={() => onChange(o.value)}
          className={`min-h-11 rounded-lg text-sm font-semibold ${o.value === value ? "bg-white text-emerald-700 shadow-sm" : "text-slate-600"}`}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

function CentreSettings() {
  const { data, saveSettings, isOwner } = useStore();
  const [form, setForm] = useState<CentreSettingsInput | null>(() =>
    data ? { name: data.centre.name, city: data.centre.city, language: data.centre.language, notArrivedDelayMin: data.centre.notArrivedDelayMin, alerts: { ...data.centre.alerts } } : null,
  );
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  if (!data || !form) return null;
  if (!isOwner) return <p className="text-slate-600">Only the centre owner can change settings.</p>;

  const preview = renderMessage("arrived", form.language, { centre: form.name || "Your centre", student: "Aarav", subject: "Maths", time: "4:05 PM" });

  return (
    <form
      className="space-y-4"
      onSubmit={async (e) => {
        e.preventDefault();
        setSaving(true);
        setError(await saveSettings(form));
        setSaving(false);
      }}
    >
      <h1 className="text-xl font-bold text-slate-900">Settings</h1>

      <Card className="space-y-4">
        <h2 className="font-semibold text-slate-900">Centre</h2>
        <Field label="Centre name" hint="Starts every message parents get" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} required />
        <Field label="City" value={form.city} onChange={(e) => setForm({ ...form, city: e.target.value })} />
      </Card>

      <Card className="space-y-3">
        <h2 className="font-semibold text-slate-900">Message language</h2>
        <Choice options={LANGUAGES} value={form.language} onChange={(language) => setForm({ ...form, language })} />
        <div>
          <p className="mb-1 text-xs font-medium text-slate-500">Parents will see</p>
          <p className="whitespace-pre-line rounded-xl bg-sky-50 px-3 py-2 text-sm text-slate-800">{preview}</p>
        </div>
      </Card>

      <Card className="space-y-3">
        <div>
          <h2 className="font-semibold text-slate-900">Not arrived alert</h2>
          <p className="text-sm text-slate-600">Sent this many minutes after class starts, if the student isn&apos;t marked In.</p>
        </div>
        <Choice
          options={NOT_ARRIVED_DELAYS.map((m) => ({ value: m, label: `${m} min` }))}
          value={form.notArrivedDelayMin}
          onChange={(notArrivedDelayMin) => setForm({ ...form, notArrivedDelayMin })}
        />
      </Card>

      <Card>
        <h2 className="mb-1 font-semibold text-slate-900">Alerts to parents</h2>
        <ul className="divide-y divide-slate-100">
          {ALERTS.map((a) => (
            <li key={a.key} className="flex items-center justify-between gap-3 py-3">
              <div className="min-w-0">
                <p className="font-medium text-slate-900">{a.label}</p>
                <p className="text-sm text-slate-500">{a.detail}</p>
              </div>
              <Toggle label={a.label} on={form.alerts[a.key]} onChange={(v) => setForm({ ...form, alerts: { ...form.alerts, [a.key]: v } })} />
            </li>
          ))}
        </ul>
      </Card>

      <ErrorText>{error}</ErrorText>
      <Button type="submit" className="w-full" disabled={saving}>
        {saving ? "Saving…" : "Save settings"}
      </Button>
    </form>
  );
}

export default function SettingsPage() {
  const { isOwner, account } = useStore();
  return (
    <div className="space-y-4">
      {isOwner && <CentreSettings />}
      {isOwner && <StaffSettings />}
      <AccountSettings />
      {account?.isAdmin && (
        <Link href="/admin" className="block rounded-xl border border-slate-300 bg-white px-4 py-3 text-center text-sm font-semibold text-slate-800">
          🛠 Present Teacher admin panel
        </Link>
      )}
      <p className="pb-2 text-center text-xs text-slate-500">
        <Link href="/terms" className="underline">
          Terms of Use
        </Link>{" "}
        ·{" "}
        <Link href="/privacy" className="underline">
          Privacy Policy
        </Link>
      </p>
    </div>
  );
}
