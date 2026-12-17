"use client";

import { useCallback, useEffect, useState } from "react";
import QRCode from "qrcode";
import { getParentLinkAction } from "@/app/actions";
import { useStore } from "@/lib/store";
import type { ParentLinkInfo, Student } from "@/lib/types";
import { Button } from "@/components/ui";

/**
 * Helps the tutor connect a student's parent on Telegram: a personal link (send it on WhatsApp,
 * copy it, or show the QR code). When the parent taps it and presses Start, they're connected.
 */
export function ParentConnect({ student, centreName }: { student: Student; centreName: string }) {
  const { resetParentLink, disconnectParents, refresh, isOwner } = useStore();
  const [info, setInfo] = useState<ParentLinkInfo | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [qr, setQr] = useState<string | null>(null);
  const [showQr, setShowQr] = useState(false);
  const [copied, setCopied] = useState(false);

  const load = useCallback(async () => {
    const r = await getParentLinkAction(student.id);
    setInfo(r.data ?? null);
    setError(r.error ?? null);
    if (r.data?.url) setQr(await QRCode.toDataURL(r.data.url, { margin: 1, width: 240 }));
  }, [student.id]);

  // Reload when the student's connection status changes (e.g. after the parent presses Start).
  useEffect(() => {
    load().catch(() => setError("No connection to the server. Please try again."));
  }, [load, student.linkedParents, student.optIn]);

  // While the sheet is open and nobody is connected yet, check every 5 seconds so it updates by itself.
  useEffect(() => {
    if (student.linkedParents > 0) return;
    const t = window.setInterval(() => refresh().catch(() => {}), 5000);
    return () => window.clearInterval(t);
  }, [student.linkedParents, refresh]);

  if (error) return <p className="text-sm text-rose-700">{error}</p>;
  if (!info) return <p className="text-sm text-slate-500">Loading Telegram link…</p>;
  if (!info.url) return <p className="text-sm text-amber-800">Telegram isn&apos;t set up on the server yet (TELEGRAM_BOT_TOKEN).</p>;

  const active = info.parents.filter((p) => p.active);
  const invite =
    `Namaste${student.parentName ? ` ${student.parentName}` : ""}! ${centreName} will send ${student.name}'s attendance updates ` +
    `(arrived, not arrived, left early, class ended) on Telegram. Tap this link and press START to connect: ${info.url}`;
  const waNumber = student.parentPhone.replace(/^\+/, "");

  async function copy() {
    try {
      await navigator.clipboard.writeText(info!.url!);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      window.prompt("Copy this link:", info!.url!);
    }
  }

  return (
    <div className="space-y-3 rounded-xl bg-sky-50 p-3">
      <div>
        <p className="text-sm font-semibold text-slate-800">Parent alerts on Telegram</p>
        {active.length > 0 ? (
          <p className="text-sm text-emerald-800">
            ✓ Connected: {active.map((p) => p.name ?? "Parent").join(", ")}
          </p>
        ) : (
          <p className="text-sm text-slate-600">
            Not connected yet. Send the parent this link; when they tap it and press <strong>Start</strong>, they&apos;re connected.
          </p>
        )}
      </div>

      <a
        href={`https://wa.me/${waNumber}?text=${encodeURIComponent(invite)}`}
        target="_blank"
        rel="noopener noreferrer"
        className="flex min-h-12 w-full items-center justify-center rounded-xl bg-emerald-600 px-4 text-base font-semibold text-white active:bg-emerald-700"
      >
        Send link to parent on WhatsApp
      </a>
      <div className="grid grid-cols-2 gap-2">
        <Button variant="secondary" className="min-h-10 text-sm" onClick={copy}>
          {copied ? "Copied ✓" : "Copy link"}
        </Button>
        <Button variant="secondary" className="min-h-10 text-sm" onClick={() => setShowQr((s) => !s)}>
          {showQr ? "Hide QR code" : "Show QR code"}
        </Button>
      </div>
      {showQr && qr && (
        <div className="flex flex-col items-center gap-1 rounded-xl bg-white p-3">
          {/* eslint-disable-next-line @next/next/no-img-element -- generated data URL */}
          <img src={qr} alt={`QR code to connect ${student.name}'s parent on Telegram`} width={200} height={200} />
          <p className="text-xs text-slate-500">Parent scans this with their phone camera</p>
        </div>
      )}
      <a href={info.url} target="_blank" rel="noopener noreferrer" className="block break-all text-xs text-sky-700 underline">
        {info.url}
      </a>

      {isOwner && (
      <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs">
        <button
          className="font-medium text-slate-600 underline"
          onClick={() => {
            if (window.confirm("Make a new link? The old link will stop working (parents already connected stay connected).")) {
              resetParentLink(student.id).then(load);
            }
          }}
        >
          Make a new link
        </button>
        {active.length > 0 && (
          <button
            className="font-medium text-rose-700 underline"
            onClick={() => {
              if (window.confirm("Disconnect all parents of this student? They will stop getting messages.")) {
                disconnectParents(student.id).then(load);
              }
            }}
          >
            Disconnect parents
          </button>
        )}
      </div>
      )}
    </div>
  );
}
