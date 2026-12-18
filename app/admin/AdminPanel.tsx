"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Badge, Button, Card, displayPhone } from "@/components/ui";
import type { AdminCentre, AdminOverview } from "@/lib/server/admin";
import * as admin from "./actions";

const DAY = 86_400_000;

function daysFrom(iso: string): number {
  return Math.round((new Date(iso).getTime() - Date.now()) / DAY);
}

function ago(iso: string | null): string {
  if (!iso) return "never";
  const d = -daysFrom(iso);
  return d <= 0 ? "today" : d === 1 ? "yesterday" : `${d} days ago`;
}

function planText(c: AdminCentre): { text: string; tone: "green" | "blue" | "amber" | "red" } {
  if (c.plan === "paid") return { text: "Paid", tone: "green" };
  if (!c.trialEndsAt) return { text: "Trial", tone: "blue" };
  const left = daysFrom(c.trialEndsAt);
  if (left > 0) return { text: `Trial · ${left} day${left === 1 ? "" : "s"} left`, tone: left <= 3 ? "amber" : "blue" };
  return { text: `Trial ended ${-left === 0 ? "today" : `${-left} day${-left === 1 ? "" : "s"} ago`}`, tone: "red" };
}

const trialEnded = (c: AdminCentre) => c.plan === "trial" && !!c.trialEndsAt && daysFrom(c.trialEndsAt) <= 0;
const activeThisWeek = (c: AdminCentre) => c.marks7d > 0;

const FILTERS: { key: string; label: string; test: (c: AdminCentre) => boolean }[] = [
  { key: "all", label: "All", test: () => true },
  { key: "trial", label: "On trial", test: (c) => c.plan === "trial" && !trialEnded(c) },
  { key: "ended", label: "Trial ended", test: trialEnded },
  { key: "paid", label: "Paid", test: (c) => c.plan === "paid" },
  { key: "quiet", label: "Not used this week", test: (c) => !activeThisWeek(c) },
  { key: "suspended", label: "Suspended", test: (c) => c.status === "suspended" },
];

export function AdminPanel({ overview, adminEmail }: { overview: AdminOverview; adminEmail: string }) {
  const router = useRouter();
  const [filter, setFilter] = useState("all");
  const [query, setQuery] = useState("");
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const { centres } = overview;

  async function run(id: string, action: () => Promise<{ error?: string }>) {
    setBusy(id);
    setError(null);
    try {
      const r = await action();
      if (r.error) setError(r.error);
      router.refresh();
    } catch {
      setError("No connection to the server. Please try again.");
    }
    setBusy(null);
  }

  const q = query.trim().toLowerCase();
  const test = FILTERS.find((f) => f.key === filter)!.test;
  const shown = centres.filter(
    (c) =>
      test(c) &&
      (!q || [c.name, c.city, c.owner?.name, c.owner?.email, c.owner?.phone].some((v) => v?.toLowerCase().includes(q))),
  );

  const totals = [
    { label: "Centres", value: centres.length },
    { label: "Used this week", value: centres.filter(activeThisWeek).length },
    { label: "On trial", value: centres.filter((c) => c.plan === "trial" && !trialEnded(c)).length },
    { label: "Paid", value: centres.filter((c) => c.plan === "paid").length },
    { label: "Suspended", value: centres.filter((c) => c.status === "suspended").length },
    { label: "Messages this month", value: overview.messagesThisMonth },
  ];

  return (
    <div className="mx-auto min-h-dvh max-w-3xl px-4 pb-16">
      <header className="flex items-center justify-between gap-3 py-4">
        <div className="min-w-0">
          <h1 className="text-xl font-bold text-slate-900">Present Teacher admin</h1>
          <p className="truncate text-xs text-slate-500">{adminEmail}</p>
        </div>
        <Link href="/today" className="shrink-0 text-sm font-medium text-emerald-700">
          ← Back to the app
        </Link>
      </header>

      <div className="mb-4 grid grid-cols-2 gap-2 sm:grid-cols-3">
        {totals.map((t) => (
          <Card key={t.label} className="!p-3">
            <p className="text-2xl font-bold text-slate-900">{t.value}</p>
            <p className="text-xs text-slate-500">{t.label}</p>
          </Card>
        ))}
      </div>

      <input
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        placeholder="Search centre, city, owner, email or phone"
        className="mb-2 min-h-11 w-full rounded-xl border border-slate-300 bg-white px-3 text-base"
      />
      <div className="mb-3 flex flex-wrap gap-2">
        {FILTERS.map((f) => (
          <button
            key={f.key}
            aria-pressed={filter === f.key}
            onClick={() => setFilter(f.key)}
            className={`min-h-9 rounded-full border px-3 text-sm font-medium ${
              filter === f.key ? "border-emerald-600 bg-emerald-600 text-white" : "border-slate-300 bg-white text-slate-700"
            }`}
          >
            {f.label} ({centres.filter(f.test).length})
          </button>
        ))}
      </div>
      {error && <p className="mb-3 rounded-xl bg-rose-50 px-3 py-2 text-sm text-rose-700">{error}</p>}

      {shown.length === 0 && <Card className="text-center text-sm text-slate-600">No centres match.</Card>}
      <ul className="space-y-3">
        {shown.map((c) => {
          const plan = planText(c);
          const suspended = c.status === "suspended";
          return (
            <li key={c.id}>
              <Card className={suspended ? "border border-rose-200 bg-rose-50/40" : ""}>
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="font-semibold text-slate-900">
                      {c.name}
                      {c.city && <span className="font-normal text-slate-500"> · {c.city}</span>}
                    </p>
                    <p className="text-sm text-slate-600">
                      {c.owner ? (
                        <>
                          {c.owner.name || "Owner"}
                          {c.owner.email && <> · {c.owner.email}</>}
                          {c.owner.phone && <> · {displayPhone(c.owner.phone)}</>}
                        </>
                      ) : (
                        "No owner"
                      )}
                    </p>
                    <p className="text-xs text-slate-500">Signed up {ago(c.createdAt)} · last marked attendance {ago(c.lastActive)}</p>
                  </div>
                  <div className="flex flex-wrap gap-1">
                    <Badge tone={plan.tone}>{plan.text}</Badge>
                    {suspended && <Badge tone="red">Suspended</Badge>}
                  </div>
                </div>

                <dl className="mt-3 grid grid-cols-3 gap-2 text-center sm:grid-cols-6">
                  {[
                    ["Students", c.students],
                    ["Parents on Telegram", c.connectedParents],
                    ["Batches", c.batches],
                    ["Staff", c.staff],
                    ["Marks (7 days)", c.marks7d],
                    ["Messages (30 days)", c.messages30d],
                  ].map(([label, value]) => (
                    <div key={label} className="rounded-lg bg-slate-50 px-1 py-2">
                      <dd className="text-base font-bold text-slate-900">{value}</dd>
                      <dt className="text-[11px] leading-tight text-slate-500">{label}</dt>
                    </div>
                  ))}
                </dl>

                <div className="mt-3 flex flex-wrap gap-2">
                  {c.plan === "trial" ? (
                    <Button className="min-h-9 px-3 text-sm" disabled={busy === c.id} onClick={() => run(c.id, () => admin.markPaidAction(c.id))}>
                      Mark as paid
                    </Button>
                  ) : (
                    <Button
                      variant="secondary"
                      className="min-h-9 px-3 text-sm"
                      disabled={busy === c.id}
                      onClick={() => window.confirm(`Put ${c.name} back on trial?`) && run(c.id, () => admin.markTrialAction(c.id))}
                    >
                      Back to trial
                    </Button>
                  )}
                  <Button variant="secondary" className="min-h-9 px-3 text-sm" disabled={busy === c.id} onClick={() => run(c.id, () => admin.extendTrialAction(c.id))}>
                    +14 days trial
                  </Button>
                  {suspended ? (
                    <Button className="min-h-9 px-3 text-sm" disabled={busy === c.id} onClick={() => run(c.id, () => admin.reactivateCentreAction(c.id))}>
                      Reactivate
                    </Button>
                  ) : (
                    <Button
                      variant="ghost"
                      className="min-h-9 px-3 text-sm text-rose-700"
                      disabled={busy === c.id}
                      onClick={() =>
                        window.confirm(`Suspend ${c.name}? Its owner and tutors are logged out and can't log in until you reactivate it. No data is deleted.`) &&
                        run(c.id, () => admin.suspendCentreAction(c.id))
                      }
                    >
                      Suspend
                    </Button>
                  )}
                </div>
              </Card>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
