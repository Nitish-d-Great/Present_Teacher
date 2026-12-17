"use client";

import { useState } from "react";
import { useStore } from "@/lib/store";
import { Button, Card, ErrorText, Field, Sheet, displayPhone } from "@/components/ui";
import { MIN_PASSWORD_LENGTH } from "@/lib/validation";

/** Your own login: change your password, or add an email so you can reset a forgotten password. */
export function AccountSettings() {
  const { account, changePassword, changeEmail } = useStore();
  const [open, setOpen] = useState<"password" | "email" | null>(null);
  const [current, setCurrent] = useState("");
  const [next, setNext] = useState("");
  const [email, setEmail] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  if (!account) return null;

  const show = (which: "password" | "email") => {
    setCurrent("");
    setNext("");
    setEmail(account.email ?? "");
    setError(null);
    setOpen(which);
  };

  async function submit(run: () => Promise<string | null>) {
    setBusy(true);
    const err = await run();
    setBusy(false);
    setError(err);
    if (!err) setOpen(null);
  }

  return (
    <Card>
      <h2 className="mb-2 font-semibold text-slate-900">Your account</h2>
      <dl className="space-y-1 text-sm">
        <div className="flex justify-between gap-3">
          <dt className="text-slate-500">Email</dt>
          <dd className="truncate text-slate-800">{account.email ?? "Not added"}</dd>
        </div>
        {account.phone && (
          <div className="flex justify-between gap-3">
            <dt className="text-slate-500">Mobile</dt>
            <dd className="text-slate-800">{displayPhone(account.phone)}</dd>
          </div>
        )}
      </dl>
      {!account.email && (
        <p className="mt-2 rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-800">Add an email so you can reset your password if you forget it.</p>
      )}
      <div className="mt-3 grid grid-cols-2 gap-2">
        <Button variant="secondary" className="min-h-10 text-sm" onClick={() => show("email")}>
          {account.email ? "Change email" : "Add email"}
        </Button>
        <Button variant="secondary" className="min-h-10 text-sm" onClick={() => show("password")}>
          Change password
        </Button>
      </div>

      <Sheet open={open === "password"} onClose={() => setOpen(null)} title="Change password">
        <form className="space-y-4" onSubmit={(e) => (e.preventDefault(), submit(() => changePassword(current, next)))}>
          <Field label="Current password" type="password" value={current} onChange={(e) => setCurrent(e.target.value)} autoComplete="current-password" required />
          <Field
            label="New password"
            hint={`At least ${MIN_PASSWORD_LENGTH} characters`}
            type="password"
            value={next}
            onChange={(e) => setNext(e.target.value)}
            autoComplete="new-password"
            required
          />
          <ErrorText>{error}</ErrorText>
          <Button type="submit" className="w-full" disabled={busy}>
            {busy ? "Saving…" : "Change password"}
          </Button>
        </form>
      </Sheet>

      <Sheet open={open === "email"} onClose={() => setOpen(null)} title={account.email ? "Change email" : "Add email"}>
        <form className="space-y-4" onSubmit={(e) => (e.preventDefault(), submit(() => changeEmail(email, current)))}>
          <Field label="Email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" required />
          <Field
            label="Your password"
            hint="To confirm it's you"
            type="password"
            value={current}
            onChange={(e) => setCurrent(e.target.value)}
            autoComplete="current-password"
            required
          />
          <ErrorText>{error}</ErrorText>
          <Button type="submit" className="w-full" disabled={busy}>
            {busy ? "Saving…" : "Save email"}
          </Button>
        </form>
      </Sheet>
    </Card>
  );
}
