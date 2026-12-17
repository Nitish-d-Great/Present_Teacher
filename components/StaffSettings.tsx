"use client";

import { useCallback, useEffect, useState } from "react";
import * as actions from "@/app/actions";
import { useStore } from "@/lib/store";
import { Badge, Button, Card, ErrorText, Field, Sheet, displayPhone } from "@/components/ui";
import type { StaffMember } from "@/lib/types";

// No 0/O or 1/l/I, so a password read out over the phone isn't mistyped.
const ALPHABET = "abcdefghjkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789";
function newPassword(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(10));
  return Array.from(bytes, (b) => ALPHABET[b % ALPHABET.length]).join("");
}

type Shared = { name: string; loginId: string; password: string };

/** The login details the owner sends to a tutor, with copy and WhatsApp buttons. */
function ShareDetails({ shared, onDone }: { shared: Shared; onDone: () => void }) {
  const [copied, setCopied] = useState(false);
  const loginUrl = `${window.location.origin}/login`;
  const text = `Hi ${shared.name}, your Present Teacher login:\n${loginUrl}\nLogin: ${shared.loginId}\nPassword: ${shared.password}\nPlease keep this private.`;
  return (
    <div className="space-y-3">
      <p className="text-sm text-slate-700">Send these login details to {shared.name}. The password isn&apos;t shown again.</p>
      <pre className="whitespace-pre-wrap rounded-xl bg-slate-100 p-3 text-sm text-slate-800">{text}</pre>
      <div className="grid grid-cols-2 gap-2">
        <Button
          variant="secondary"
          onClick={async () => {
            await navigator.clipboard.writeText(text).catch(() => {});
            setCopied(true);
          }}
        >
          {copied ? "Copied ✓" : "Copy"}
        </Button>
        <a href={`https://wa.me/?text=${encodeURIComponent(text)}`} target="_blank" rel="noopener noreferrer">
          <Button variant="secondary" className="w-full">
            WhatsApp
          </Button>
        </a>
      </div>
      <Button className="w-full" onClick={onDone}>
        Done
      </Button>
    </div>
  );
}

export function StaffSettings() {
  const { account, addTutor, resetTutorPassword, removeTutor } = useStore();
  const [staff, setStaff] = useState<StaffMember[] | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [adding, setAdding] = useState<{ name: string; loginId: string; password: string } | null>(null);
  const [resetting, setResetting] = useState<{ member: StaffMember; password: string } | null>(null);
  const [shared, setShared] = useState<Shared | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    const r = await actions.getStaffAction().catch(() => ({ error: "No connection to the server. Please try again.", data: undefined }));
    setStaff(r.data ?? null);
    setLoadError(r.error ?? null);
  }, []);
  useEffect(() => {
    load();
  }, [load]);

  const loginIdOf = (m: StaffMember) => m.email ?? (m.phone ? displayPhone(m.phone) : "");
  const close = () => {
    setAdding(null);
    setResetting(null);
    setShared(null);
    setError(null);
  };

  return (
    <Card>
      <div className="mb-1 flex items-center justify-between gap-2">
        <h2 className="font-semibold text-slate-900">Staff</h2>
        <Button
          variant="secondary"
          className="min-h-10 px-3 text-sm"
          onClick={() => {
            setError(null);
            setAdding({ name: "", loginId: "", password: newPassword() });
          }}
        >
          + Add tutor
        </Button>
      </div>
      <p className="text-sm text-slate-600">Tutors can mark attendance, end or cancel a class, and add students. Only you can change batches, settings and staff.</p>

      {loadError && <ErrorText>{loadError}</ErrorText>}
      {!staff && !loadError && <p className="py-3 text-sm text-slate-500">Loading…</p>}
      {staff && (
        <ul className="mt-2 divide-y divide-slate-100">
          {staff.map((m) => (
            <li key={m.id} className="flex items-center justify-between gap-3 py-3">
              <div className="min-w-0">
                <p className="truncate font-medium text-slate-900">
                  {m.name || "—"} {m.id === account?.id && <span className="text-sm font-normal text-slate-500">(you)</span>}
                </p>
                <p className="truncate text-sm text-slate-500">{loginIdOf(m)}</p>
              </div>
              {m.role === "owner" ? (
                <Badge tone="green">Owner</Badge>
              ) : (
                <div className="flex shrink-0 gap-3 text-sm">
                  <button
                    className="font-medium text-emerald-700 underline"
                    onClick={() => {
                      setError(null);
                      setResetting({ member: m, password: newPassword() });
                    }}
                  >
                    New password
                  </button>
                  <button
                    className="font-medium text-rose-700 underline"
                    onClick={async () => {
                      if (!window.confirm(`Remove ${m.name}? They will be logged out and can't log in again. Their past marks are kept.`)) return;
                      const err = await removeTutor(m.id);
                      if (err) window.alert(err);
                      load();
                    }}
                  >
                    Remove
                  </button>
                </div>
              )}
            </li>
          ))}
        </ul>
      )}

      <Sheet open={!!adding || (!!shared && !resetting)} onClose={close} title={shared ? "Login details" : "Add tutor"}>
        {shared ? (
          <ShareDetails shared={shared} onDone={close} />
        ) : (
          adding && (
            <form
              className="space-y-4"
              onSubmit={async (e) => {
                e.preventDefault();
                setBusy(true);
                const err = await addTutor(adding);
                setBusy(false);
                setError(err);
                if (!err) {
                  setShared({ name: adding.name.trim(), loginId: adding.loginId.trim(), password: adding.password });
                  setAdding(null);
                  load();
                }
              }}
            >
              <Field label="Tutor's name" value={adding.name} onChange={(e) => setAdding({ ...adding, name: e.target.value })} required />
              <Field
                label="Email or mobile number"
                hint="They log in with this"
                value={adding.loginId}
                onChange={(e) => setAdding({ ...adding, loginId: e.target.value })}
                autoComplete="off"
                required
              />
              <Field
                label="Password"
                hint="Made up for you. You can change it."
                value={adding.password}
                onChange={(e) => setAdding({ ...adding, password: e.target.value })}
                autoComplete="off"
                required
              />
              <ErrorText>{error}</ErrorText>
              <Button type="submit" className="w-full" disabled={busy}>
                {busy ? "Adding…" : "Add tutor"}
              </Button>
            </form>
          )
        )}
      </Sheet>

      <Sheet open={!!resetting} onClose={close} title={shared ? "Login details" : `New password for ${resetting?.member.name ?? ""}`}>
        {shared ? (
          <ShareDetails shared={shared} onDone={close} />
        ) : (
          resetting && (
            <form
              className="space-y-4"
              onSubmit={async (e) => {
                e.preventDefault();
                setBusy(true);
                const err = await resetTutorPassword(resetting.member.id, resetting.password);
                setBusy(false);
                setError(err);
                if (!err) setShared({ name: resetting.member.name, loginId: loginIdOf(resetting.member), password: resetting.password });
              }}
            >
              <Field
                label="New password"
                hint="Their old password stops working."
                value={resetting.password}
                onChange={(e) => setResetting({ ...resetting, password: e.target.value })}
                autoComplete="off"
                required
              />
              <ErrorText>{error}</ErrorText>
              <Button type="submit" className="w-full" disabled={busy}>
                {busy ? "Saving…" : "Set new password"}
              </Button>
            </form>
          )
        )}
      </Sheet>
    </Card>
  );
}
