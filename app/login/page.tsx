"use client";

import Link from "next/link";
import { useState } from "react";
import { AuthShell, PasswordToggle } from "@/components/AuthShell";
import { LegalLinks } from "@/components/LegalPage";
import { Button, Card, ErrorText, Field } from "@/components/ui";
import { useStore } from "@/lib/store";

export default function LoginPage() {
  const { login, loginDemo } = useStore();
  const [loginId, setLoginId] = useState("");
  const [password, setPassword] = useState("");
  const [showPw, setShowPw] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(await login(loginId, password));
    setBusy(false);
  }

  return (
    <AuthShell title="Present Teacher" subtitle="Attendance with instant alerts for parents">
      <Card>
        <form onSubmit={onSubmit} className="space-y-4">
          <Field
            label="Email or mobile number"
            value={loginId}
            onChange={(e) => setLoginId(e.target.value)}
            autoComplete="username"
            inputMode="email"
            placeholder="you@example.com or 98765 43210"
            required
          />
          <Field
            label="Password"
            type={showPw ? "text" : "password"}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            autoComplete="current-password"
            required
          />
          <PasswordToggle shown={showPw} onToggle={() => setShowPw((s) => !s)} />
          <ErrorText>{error}</ErrorText>
          <Button type="submit" disabled={busy} className="w-full">
            {busy ? "Logging in…" : "Log in"}
          </Button>
          <p className="text-center text-sm">
            <Link href="/forgot-password" className="font-medium text-emerald-700">
              Forgot your password?
            </Link>
          </p>
        </form>
      </Card>

      <p className="mt-6 text-center text-sm text-slate-600">
        New coaching centre?{" "}
        <Link href="/signup" className="font-semibold text-emerald-700">
          Create an account
        </Link>
      </p>

      <div className="mt-8 border-t border-slate-200 pt-6">
        <Button
          variant="secondary"
          className="w-full"
          disabled={busy}
          onClick={async () => {
            setBusy(true);
            const err = await loginDemo();
            if (err) setError(err);
            setBusy(false);
          }}
        >
          Try the demo (sample centre)
        </Button>
      </div>
      <LegalLinks className="mt-8" />
    </AuthShell>
  );
}
