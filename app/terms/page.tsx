import type { Metadata } from "next";
import Link from "next/link";
import { LegalPage, SupportEmail } from "@/components/LegalPage";

export const metadata: Metadata = { title: "Terms of Use · Present Teacher" };

export default function TermsPage() {
  return (
    <LegalPage title="Terms of Use">
      <p>
        These terms apply when a coaching centre, its owner or its tutors use Present Teacher. By creating an account or logging in, you
        agree to them.
      </p>

      <h2>The service</h2>
      <p>
        Present Teacher lets a centre record attendance and send attendance alerts to parents who have chosen to receive them. New
        centres get a free trial. Paid plans and their prices will be shown in the app before any charge.
      </p>

      <h2>Your account</h2>
      <ul>
        <li>The person who creates the centre is its owner and is responsible for everyone they add as a tutor.</li>
        <li>Keep passwords private. Tell us straight away if you think someone else has used your account.</li>
        <li>You must give correct information when you sign up.</li>
      </ul>

      <h2>Student and parent information</h2>
      <ul>
        <li>
          You may add only students who attend your centre, and parents&apos; details only with their knowledge and permission. You are
          responsible for having that permission.
        </li>
        <li>Use the information only to run your classes and inform parents, never for anything else.</li>
        <li>
          How we handle this information is described in our <Link href="/privacy" className="font-medium text-emerald-700 underline">Privacy Policy</Link>.
        </li>
      </ul>

      <h2>Messages to parents</h2>
      <ul>
        <li>Alerts go only to parents who connected themselves. Don&apos;t send parents messages they didn&apos;t ask for.</li>
        <li>
          Alerts depend on the internet, Telegram and other services, so we can&apos;t promise every message arrives at once or at all.
          Don&apos;t rely on Present Teacher as the only way to check a child is safe.
        </li>
      </ul>

      <h2>Acceptable use</h2>
      <p>Don&apos;t use Present Teacher to break the law, to harass anyone, or to try to access other centres&apos; information.</p>

      <h2>Ending your use</h2>
      <p>
        You can stop using Present Teacher at any time; write to us to close your account. We may suspend a centre that breaks these
        terms, after telling the owner where we reasonably can.
      </p>

      <h2>Liability</h2>
      <p>
        We work to keep Present Teacher running and accurate, but it is provided &quot;as is&quot;. To the extent the law allows,
        we aren&apos;t liable for indirect losses, and our total liability is limited to the amount the centre paid us in the 3
        months before the claim.
      </p>

      <h2>Law</h2>
      <p>These terms are governed by the laws of India.</p>

      <h2>Contact</h2>
      <p>
        Questions about these terms: <SupportEmail />.
      </p>
    </LegalPage>
  );
}
