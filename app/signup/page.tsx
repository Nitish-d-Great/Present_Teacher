"use client";

import Link from "next/link";
import { useState } from "react";
import { AuthShell, PasswordToggle } from "@/components/AuthShell";
import { Button, Card, CheckField, ErrorText, Field } from "@/components/ui";
import { useStore } from "@/lib/store";
import type { Lang } from "@/lib/types";

export default function SignupPage() {
  const { signup } = useStore();
  const [form, setForm] = useState({ name: "", loginId: "", password: "", centreName: "", city: "", language: "both" as Lang, acceptTerms: false });
  const [showPw, setShowPw] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const set = (k: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) =>
    setForm((f) => ({ ...f, [k]: e.target.value }));

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!form.acceptTerms) return setError("Please tick the box to agree to the Terms of Use and Privacy Policy");
    setBusy(true);
    setError(await signup(form));
    setBusy(false);
  }

  return (
    <AuthShell title="Create your account" subtitle="14-day free trial. No card needed.">
      <Card>
        <form onSubmit={onSubmit} className="space-y-4">
          <Field label="Your name" value={form.name} onChange={set("name")} autoComplete="name" required />
          <Field
            label="Email or mobile number"
            hint="You'll use this to log in"
            value={form.loginId}
            onChange={set("loginId")}
            autoComplete="username"
            inputMode="email"
            placeholder="you@example.com or 98765 43210"
            required
          />
          <Field
            label="Password"
            hint="At least 8 characters"
            type={showPw ? "text" : "password"}
            value={form.password}
            onChange={set("password")}
            autoComplete="new-password"
            minLength={8}
            required
          />
          <PasswordToggle shown={showPw} onToggle={() => setShowPw((s) => !s)} />

          <div className="border-t border-slate-200 pt-4">
            <p className="mb-3 text-sm font-semibold text-slate-800">Your coaching centre</p>
            <div className="space-y-4">
              <Field
                label="Centre name"
                hint="Shown at the start of every message to parents"
                value={form.centreName}
                onChange={set("centreName")}
                placeholder="e.g. Sharma Classes"
                required
              />
              <Field label="City" value={form.city} onChange={set("city")} placeholder="e.g. Kanpur" />
              <label className="block">
                <span className="mb-1 block text-sm font-medium text-slate-700">Message language</span>
                <select
                  value={form.language}
                  onChange={set("language")}
                  className="min-h-12 w-full rounded-xl border border-slate-300 bg-white px-3 text-base"
                >
                  <option value="both">English + Hindi</option>
                  <option value="en">English</option>
                  <option value="hi">Hindi</option>
                </select>
              </label>
            </div>
          </div>

          <CheckField checked={form.acceptTerms} onChange={(acceptTerms) => setForm((f) => ({ ...f, acceptTerms }))}>
            I agree to the{" "}
            <Link href="/terms" target="_blank" className="font-medium text-emerald-700 underline">
              Terms of Use
            </Link>{" "}
            and{" "}
            <Link href="/privacy" target="_blank" className="font-medium text-emerald-700 underline">
              Privacy Policy
            </Link>
            , and I&apos;ll get parents&apos; permission before adding their details.
          </CheckField>

          <ErrorText>{error}</ErrorText>
          <Button type="submit" disabled={busy} className="w-full">
            {busy ? "Creating…" : "Create account"}
          </Button>
        </form>
      </Card>
      <p className="mt-6 text-center text-sm text-slate-600">
        Already have an account?{" "}
        <Link href="/login" className="font-semibold text-emerald-700">
          Log in
        </Link>
      </p>
    </AuthShell>
  );
}
