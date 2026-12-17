import type { Metadata } from "next";
import { LegalPage, SupportEmail } from "@/components/LegalPage";

export const metadata: Metadata = { title: "Privacy Policy · Present Teacher" };

export default function PrivacyPage() {
  return (
    <LegalPage title="Privacy Policy">
      <p>
        Present Teacher helps coaching centres mark attendance and tell parents when their child arrives, hasn&apos;t arrived, leaves
        early, or when a class ends or is cancelled. This policy explains what information we handle, why, and the choices you have. It
        is written to follow India&apos;s Digital Personal Data Protection Act, 2023.
      </p>

      <h2>Who is responsible for what</h2>
      <ul>
        <li>
          <strong>The coaching centre</strong> decides which students and parents to add and why. For student and parent information,
          the centre is the &quot;data fiduciary&quot; and is responsible for having the parent&apos;s permission to use it.
        </li>
        <li>
          <strong>Present Teacher</strong> stores and processes that information only to run the service for the centre, as its
          &quot;data processor&quot;. For the accounts of centre owners and tutors, Present Teacher is responsible directly.
        </li>
      </ul>

      <h2>What we collect</h2>
      <ul>
        <li>
          <strong>Centre owners and tutors:</strong> name, email address and/or mobile number, a password (stored only as a secure
          one-way hash), the centre&apos;s name and city, and settings.
        </li>
        <li>
          <strong>Students:</strong> name and the batches they attend. We don&apos;t ask for date of birth, address, photos or school
          records.
        </li>
        <li>
          <strong>Parents:</strong> name and mobile number(s) as entered by the centre. When a parent connects on Telegram: their
          Telegram chat ID and the name shown on their Telegram account.
        </li>
        <li>
          <strong>Attendance:</strong> when each student was marked In or Left early, by which tutor, and which classes ended or were
          cancelled.
        </li>
        <li>
          <strong>Messages:</strong> a copy of every alert sent to a parent and whether it was delivered, so the centre can see what
          went out.
        </li>
        <li>
          <strong>Consent records:</strong> when a centre owner agreed to these terms, when a centre confirmed it has a parent&apos;s
          permission to add a student (and who confirmed it), and when a parent agreed to receive alerts on Telegram.
        </li>
        <li>
          <strong>Security records:</strong> failed login attempts, used to stop password guessing.
        </li>
      </ul>

      <h2>How we use it</h2>
      <ul>
        <li>To let the centre mark attendance and see reports.</li>
        <li>To send parents the alerts the centre has switched on.</li>
        <li>To keep accounts secure and to send password reset emails.</li>
      </ul>
      <p>We don&apos;t sell information, show advertising, or use it for any other purpose.</p>

      <h2>Children&apos;s information</h2>
      <p>
        Most students are under 18. Their information is used only to tell their parents about attendance. Before a student is added, the
        centre confirms it has the parent&apos;s permission. Parents then choose whether to receive alerts themselves: when they open
        the centre&apos;s link on Telegram, the bot explains what will be sent and what is kept, and connects them only after they tap
        &quot;I agree&quot;. They can stop at any time. We don&apos;t track students or build profiles
        of them.
      </p>

      <h2>Services we use</h2>
      <p>To run Present Teacher, information is handled by these providers, only as needed:</p>
      <ul>
        <li>Neon: database hosting (servers in Singapore)</li>
        <li>Netlify: website hosting</li>
        <li>Telegram: delivering alerts to parents who connected</li>
        <li>Brevo: sending password reset emails</li>
      </ul>
      <p>When WhatsApp alerts are added, Meta (WhatsApp) will deliver those messages too. We&apos;ll update this policy first.</p>

      <h2>How long we keep it</h2>
      <ul>
        <li>Attendance and message history are kept while the centre uses Present Teacher, so it can see past reports.</li>
        <li>When a centre archives a student, their history is kept for the centre&apos;s records but they no longer appear in lists.</li>
        <li>When a centre closes its account, we delete its students, parents, attendance and messages within 90 days.</li>
      </ul>

      <h2>Your choices and rights</h2>
      <ul>
        <li>
          <strong>Parents:</strong> send <strong>/stop</strong> to the Present Teacher bot on Telegram at any time to stop all alerts.
          To see, correct or delete your or your child&apos;s information, ask the coaching centre, or write to us.
        </li>
        <li>
          <strong>Owners and tutors:</strong> you can change your password and email in Settings. To get a copy of your centre&apos;s
          data or close your account, write to us.
        </li>
      </ul>

      <h2>Security</h2>
      <p>
        Information is sent over encrypted connections (HTTPS). Passwords are stored as one-way hashes. Each centre can only see its
        own students and records.
      </p>

      <h2>Contact and grievances</h2>
      <p>
        For questions, requests or complaints about your information, write to <SupportEmail />. We aim to reply within 7 days.
      </p>

      <h2>Changes</h2>
      <p>If we change this policy, we&apos;ll update the date at the top and tell centre owners about important changes.</p>
    </LegalPage>
  );
}
