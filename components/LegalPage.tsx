import Link from "next/link";

export const LEGAL_UPDATED = "17 December 2026";

/** Where people write to about privacy or the terms. Set NEXT_PUBLIC_SUPPORT_EMAIL. */
export function SupportEmail() {
  const email = process.env.NEXT_PUBLIC_SUPPORT_EMAIL;
  return email ? (
    <a href={`mailto:${email}`} className="font-medium text-emerald-700 underline">
      {email}
    </a>
  ) : (
    <span>the Present Teacher support email (coming soon)</span>
  );
}

export function LegalPage({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="min-h-dvh bg-white">
      <article className="mx-auto max-w-2xl px-5 py-10 text-[15px] leading-relaxed text-slate-700 [&_h2]:mt-8 [&_h2]:mb-2 [&_h2]:text-lg [&_h2]:font-bold [&_h2]:text-slate-900 [&_li]:mt-1 [&_p]:mt-3 [&_ul]:mt-2 [&_ul]:list-disc [&_ul]:pl-5">
        <Link href="/login" className="text-sm font-medium text-emerald-700">
          ← Present Teacher
        </Link>
        <h1 className="mt-4 text-2xl font-bold text-slate-900">{title}</h1>
        <p className="!mt-1 text-sm text-slate-500">Last updated {LEGAL_UPDATED}</p>
        {children}
        <p className="!mt-10 border-t border-slate-200 pt-4 text-sm text-slate-500">
          <Link href="/privacy" className="underline">
            Privacy Policy
          </Link>{" "}
          ·{" "}
          <Link href="/terms" className="underline">
            Terms of Use
          </Link>
        </p>
      </article>
    </div>
  );
}

/** Small "Terms · Privacy" links for the bottom of the login and signup screens. */
export function LegalLinks({ className = "" }: { className?: string }) {
  return (
    <p className={`text-center text-xs text-slate-500 ${className}`}>
      <Link href="/terms" className="underline">
        Terms
      </Link>{" "}
      ·{" "}
      <Link href="/privacy" className="underline">
        Privacy
      </Link>
    </p>
  );
}
