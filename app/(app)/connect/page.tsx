"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useEffect, useMemo, useState } from "react";
import QRCode from "qrcode";
import * as actions from "@/app/actions";
import { useStore } from "@/lib/store";
import { formatHM } from "@/lib/time";
import { parentInvite, whatsappLink } from "@/lib/parentInvite";
import { Badge, Button, Card, displayPhone } from "@/components/ui";
import type { Student } from "@/lib/types";

const connected = (s: Student) => s.linkedParents > 0;

/** Remembers which parents the tutor already messaged, on this phone only. */
function useSent(batchId: string) {
  const key = `pt:connect-sent:${batchId}`;
  const [sent, setSent] = useState<string[]>([]);
  useEffect(() => {
    try {
      setSent(JSON.parse(localStorage.getItem(key) ?? "[]"));
    } catch {
      setSent([]);
    }
  }, [key]);
  const mark = (id: string) =>
    setSent((s) => {
      const next = s.includes(id) ? s : [...s, id];
      try {
        localStorage.setItem(key, JSON.stringify(next));
      } catch {
        // private mode: just don't remember
      }
      return next;
    });
  return [sent, mark] as const;
}

function ConnectBatch() {
  const router = useRouter();
  const params = useSearchParams();
  const { data, refresh } = useStore();
  const batches = useMemo(() => (data?.batches ?? []).filter((b) => !b.archived).sort((a, b) => a.start.localeCompare(b.start)), [data]);
  const batchId = params.get("batch") ?? batches[0]?.id ?? "";
  const batch = batches.find((b) => b.id === batchId);
  const [links, setLinks] = useState<Record<string, string> | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [mode, setMode] = useState<"whatsapp" | "print">("whatsapp");
  const [onlyNew, setOnlyNew] = useState(true);
  const [qrs, setQrs] = useState<Record<string, string>>({});
  const [sent, markSent] = useSent(batchId);

  const roster = useMemo(
    () =>
      (data?.students ?? [])
        .filter((s) => !s.archived && s.batchIds.includes(batchId))
        .sort((a, b) => Number(connected(a)) - Number(connected(b)) || a.name.localeCompare(b.name)),
    [data, batchId],
  );
  const done = roster.filter(connected).length;

  useEffect(() => {
    if (!batchId) return;
    setLinks(null);
    actions
      .getBatchParentLinksAction(batchId)
      .then((r) => {
        setLinks(r.data?.links ?? null);
        setError(r.error ?? null);
      })
      .catch(() => setError("No connection to the server. Please try again."));
  }, [batchId]);

  // QR codes for the print slips.
  useEffect(() => {
    if (!links || mode !== "print") return;
    let cancelled = false;
    Promise.all(Object.entries(links).map(async ([id, url]) => [id, await QRCode.toDataURL(url, { margin: 1, width: 220 })] as const)).then(
      (pairs) => !cancelled && setQrs(Object.fromEntries(pairs)),
    );
    return () => {
      cancelled = true;
    };
  }, [links, mode]);

  // While parents are still connecting, refresh every 8 seconds so ticks appear by themselves.
  useEffect(() => {
    if (!roster.length || done === roster.length) return;
    const t = window.setInterval(() => refresh().catch(() => {}), 8000);
    return () => window.clearInterval(t);
  }, [roster.length, done, refresh]);

  if (!data) return null;
  if (!batches.length) {
    return (
      <Card className="text-center text-slate-600">
        Create a batch and add students first. <Link href="/batches" className="font-semibold text-emerald-700">Go to Batches</Link>
      </Card>
    );
  }

  const slips = roster.filter((s) => !onlyNew || !connected(s));
  const telegramMissing = links && Object.keys(links).length === 0 && roster.length > 0;

  return (
    <div>
      <div className="print:hidden">
        <Link href="/students" className="text-sm font-medium text-emerald-700">
          ← Students
        </Link>
        <h1 className="mt-2 text-xl font-bold text-slate-900">Connect parents</h1>
        <p className="mb-3 text-sm text-slate-600">Each parent gets their own link. When they tap it and press Start on Telegram, they&apos;re connected.</p>

        <select
          value={batchId}
          onChange={(e) => router.replace(`/connect?batch=${e.target.value}`)}
          className="mb-3 min-h-12 w-full rounded-xl border border-slate-300 bg-white px-3 text-base"
          aria-label="Batch"
        >
          {batches.map((b) => (
            <option key={b.id} value={b.id}>
              {b.name} · {formatHM(b.start)}
            </option>
          ))}
        </select>

        <Card className="mb-3">
          <div className="mb-2 flex items-baseline justify-between">
            <p className="font-semibold text-slate-900">
              {done} of {roster.length} parents connected
            </p>
            {roster.length > 0 && done === roster.length && <Badge tone="green">All done</Badge>}
          </div>
          <div className="h-2 overflow-hidden rounded-full bg-slate-100">
            <div className="h-full rounded-full bg-emerald-500 transition-all" style={{ width: `${roster.length ? (done / roster.length) * 100 : 0}%` }} />
          </div>
        </Card>

        <div className="mb-3 grid grid-cols-2 gap-1 rounded-xl bg-slate-100 p-1">
          {(
            [
              ["whatsapp", "Send on WhatsApp"],
              ["print", "Print QR slips"],
            ] as const
          ).map(([m, label]) => (
            <button
              key={m}
              aria-pressed={mode === m}
              onClick={() => setMode(m)}
              className={`min-h-11 rounded-lg text-sm font-semibold ${mode === m ? "bg-white text-emerald-700 shadow-sm" : "text-slate-600"}`}
            >
              {label}
            </button>
          ))}
        </div>

        {error && <p className="mb-3 text-sm text-rose-700">{error}</p>}
        {telegramMissing && <p className="mb-3 text-sm text-amber-800">Telegram isn&apos;t set up on the server yet (TELEGRAM_BOT_TOKEN).</p>}
        {roster.length === 0 && <Card className="text-center text-sm text-slate-600">No students in this batch yet.</Card>}
      </div>

      {mode === "whatsapp" && roster.length > 0 && (
        <ul className="space-y-2">
          {roster.map((s) => {
            const url = links?.[s.id];
            const wasSent = sent.includes(s.id);
            return (
              <li key={s.id}>
                <Card className="flex items-center justify-between gap-3 !py-3">
                  <div className="min-w-0">
                    <p className="truncate font-semibold text-slate-900">{s.name}</p>
                    <p className="truncate text-sm text-slate-500">
                      {s.parentName ?? "Parent"} · {displayPhone(s.parentPhone)}
                    </p>
                  </div>
                  {connected(s) ? (
                    <Badge tone="green">✓ Connected</Badge>
                  ) : url ? (
                    <a
                      href={whatsappLink(s.parentPhone, parentInvite({ parentName: s.parentName, studentName: s.name, centreName: data.centre.name, url }))}
                      target="_blank"
                      rel="noopener noreferrer"
                      onClick={() => markSent(s.id)}
                      className={`flex min-h-10 shrink-0 items-center rounded-xl px-3 text-sm font-semibold ${
                        wasSent ? "border border-slate-300 bg-white text-slate-600" : "bg-emerald-600 text-white active:bg-emerald-700"
                      }`}
                    >
                      {wasSent ? "Sent · resend" : "Send"}
                    </a>
                  ) : (
                    <span className="text-xs text-slate-400">{links ? "No link" : "Loading…"}</span>
                  )}
                </Card>
              </li>
            );
          })}
        </ul>
      )}

      {mode === "print" && roster.length > 0 && (
        <>
          <div className="mb-3 flex items-center justify-between gap-3 print:hidden">
            <label className="flex items-center gap-2 text-sm text-slate-700">
              <input type="checkbox" checked={onlyNew} onChange={(e) => setOnlyNew(e.target.checked)} className="h-5 w-5" />
              Only parents not yet connected
            </label>
            <Button className="min-h-10 shrink-0 px-4 text-sm" onClick={() => window.print()} disabled={!slips.length}>
              🖨 Print
            </Button>
          </div>
          <p className="mb-3 text-sm text-slate-600 print:hidden">Cut along the dotted lines and give each student their own slip to take home. Each QR code connects only that student&apos;s parent.</p>
          {slips.length === 0 ? (
            <Card className="text-center text-sm text-slate-600 print:hidden">Every parent in this batch is connected.</Card>
          ) : (
            <div className="grid grid-cols-2 gap-0 print:grid-cols-3">
              {slips.map((s) => (
                <div key={s.id} className="break-inside-avoid border border-dashed border-slate-400 bg-white p-3 text-center">
                  <p className="truncate text-sm font-bold text-slate-900">{s.name}</p>
                  <p className="truncate text-[11px] text-slate-500">
                    {data.centre.name} · {batch?.name}
                  </p>
                  {qrs[s.id] ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={qrs[s.id]} alt={`QR code to connect ${s.name}'s parent`} className="mx-auto my-2 h-32 w-32" />
                  ) : (
                    <div className="mx-auto my-2 h-32 w-32 rounded bg-slate-100" />
                  )}
                  <p className="text-[11px] leading-tight text-slate-700">Scan with your phone camera. Telegram opens: press START for {s.name}&apos;s attendance alerts.</p>
                  <p className="mt-1 text-[11px] leading-tight text-slate-700">फ़ोन कैमरे से स्कैन करें, Telegram खुलेगा: START दबाएँ।</p>
                </div>
              ))}
            </div>
          )}
        </>
      )}
    </div>
  );
}

export default function ConnectPage() {
  return (
    <Suspense fallback={null}>
      <ConnectBatch />
    </Suspense>
  );
}
