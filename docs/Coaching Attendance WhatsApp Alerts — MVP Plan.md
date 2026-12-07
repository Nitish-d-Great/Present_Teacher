# Coaching Attendance WhatsApp Alerts — MVP Plan

Dec 7, 2026 · @Nitish

## Summary

Build a simple web app that lets a coaching centre mark students in and out of class, and sends each parent an instant WhatsApp message: entered, not arrived, left early, class ended. The coaching centre pays a small monthly fee; parents install nothing.

The MVP has one job: prove that 10–20 coaching centres will use it every class day and pay about ₹499/month after a free trial. Everything not needed for that is deferred.

Product name: **Present Teacher**.

## Target customer and value

The first customer is a small-to-mid coaching centre in India with 30–300 students, run by an owner who also teaches. Start with school-tuition centres (classes 8–12, JEE/NEET foundation), since parents of school-age children care most about where their child is.

| Who | Problem today | What they get |
| --- | --- | --- |
| Coaching owner | Parents call to ask if the child reached class; no record of attendance; hard to stand out from rival centres | A sales point ("parents get live WhatsApp updates"), fewer calls, attendance records with no extra work |
| Tutor | Paper register or none | One-tap marking on the phone, under a minute per batch |
| Parent | Doesn't know if the child actually went to class or left early | Instant WhatsApp alerts, including when the child has NOT arrived |

The owner is buying trust and marketing, not an attendance tool. Many centres don't take attendance today; this gives them a reason to start.

## MVP scope

Version 1 covers setup, daily marking, parent alerts and basic records. Fees, payments and multi-teacher roles wait until centres use it daily.

**In v1**

- Tutor login with email + password or mobile number + password
- Batches (subject, days, timings) and students (name, parent name, parent WhatsApp number)
- Bulk student import from Excel/CSV (one-time entry; students are reused for all future attendance)
- One-tap In / Out early marking, and an End class button
- Automatic "not arrived" alert after a set delay (default 15 minutes)
- Parent opt-in on WhatsApp, with status per parent
- Undo / correction message for wrong taps
- Attendance history and a monthly summary per student
- Messages in English and Hindi, with the centre's name in each
- Admin panel for you: centres, usage, message counts, trial/paid status

**Out of v1 (later phases)**

- Fee tracking and fee reminders (the main upsell)
- Multiple teachers per centre with roles and permissions
- QR or tablet check-in at the door
- Homework, test scores and announcements to parents
- Parent app or portal
- In-app subscription billing (collect by UPI manually at first)
- Each centre on its own WhatsApp number (paid upgrade later)
- Native Android/iOS apps

## Functional requirements

The tutor app has six screens. The marking screen is used every class day and must be the fastest.

**1. Sign-up and login**

- Sign up and log in with email or mobile number, plus a password (minimum 8 characters); stay logged in for 30+ days
- Passwords stored only as a secure hash; repeated wrong attempts are slowed down
- Forgot password (v1): the admin resets it manually and shares a temporary password; self-service reset by email/WhatsApp comes later
- Centre profile: centre name (shown in every message), city, owner name, preferred message language
- 14-day free trial starts on sign-up

**2. Batches**

- Create, edit and archive a batch: subject or batch name, days of week, start and end time
- One student can be in several batches
- Holiday / class cancelled for a day, so no "not arrived" alerts go out

**3. Students**

- Add one by one or upload Excel/CSV (name, parent name, parent WhatsApp number, batches)
- Validate Indian mobile numbers; flag duplicates
- Each student is entered once and reused for every class; attendance only records events against the saved student
- Re-uploading an updated sheet: same name + parent number updates the existing student; new rows are added; students missing from the sheet are never deleted (only an explicit Archive removes them, keeping their history)
- Optional second parent number
- Show opt-in status: Confirmed / Pending / Not on WhatsApp

**4. Today (home) and marking screen**

- Home shows today's batches in time order, with a live count (e.g. 18/25 in)
- Open a batch: student list with large tap targets; tap = In (sends arrival message with the time)
- Long-press or menu on a marked student: Out early (sends early-exit message) or Undo
- End class button: confirmation, then sends "class ended" to every parent whose child is still In
- Not-arrived alert goes automatically X minutes after start (X set per centre, default 15, can be switched off)
- Works on a weak connection: taps queue and send when the network returns

**5. Records**

- Attendance by batch and date, and by student
- Monthly summary per student (attended / scheduled, late arrivals, early exits)
- Download as Excel/PDF; optional "send monthly summary to parents" button

**6. Settings**

- Message language (English, Hindi, both)
- Not-arrived delay and on/off
- Which messages to send (e.g. turn off "class ended")

**Parent side (WhatsApp only)**

- Opt-in message when a student is added; parent replies YES
- Parent can reply STOP to stop messages
- Replies from parents are forwarded to the centre's number or shown in the app (simple inbox can come later)

**Your admin panel**

- List of centres, trial/paid status, students, messages sent per month
- Switch a centre on/off for non-payment
- Message failure log

## User stories and acceptance criteria

A feature is done only when every acceptance check below passes on a real Android phone with a real WhatsApp number.

| # | As a… | I want to… | Done when |
| --- | --- | --- | --- |
| 1 | Tutor | sign up and log in with email or mobile number + password | Either identifier works with the same password; duplicate email/mobile rejected; session lasts 30 days; first login asks for centre name and city |
| 2 | Tutor | create a batch | Name, subject, days and start/end time saved; batch shows on Today on the right days only |
| 3 | Tutor | add students one by one or by CSV | Invalid or duplicate numbers are flagged before saving; CSV of 100 rows imports in under 10 seconds |
| 4 | Parent | confirm I want updates | Opt-in arrives within 1 minute of the student being added; replying YES sets status to Confirmed in the app |
| 5 | Tutor | mark a student In | One tap; button changes state instantly; parent gets the Arrived message with the correct time within 10 seconds |
| 6 | Tutor | mark a student Out early | Available only for students marked In; parent gets the Left early message; student excluded from Class ended |
| 7 | Tutor | undo a wrong tap | Undo within 10 minutes reverses the record; if a message already went, the Correction message is sent |
| 8 | Tutor | end the class | Confirmation dialog; Class ended goes only to parents of students still In; button disabled after use |
| 9 | Parent | know when my child hasn't arrived | Not arrived goes X minutes after start (default 15) for unmarked students; never sent twice; never on a cancelled day |
| 10 | Tutor | cancel today's class | No Not arrived alerts for that batch today; optional cancellation message later |
| 11 | Tutor | see attendance history | Filter by batch, student and month; numbers match the marking records exactly |
| 12 | Tutor | download a monthly report | Excel/PDF per batch or student with attended/scheduled, late and early exits |
| 13 | Parent | stop messages | Replying STOP sets status to Opted out; no further messages go to that number |
| 14 | You (admin) | see all centres and usage | Admin panel lists centres, students, messages this month, failures; admin login needs the authenticator code |
| 15 | Tutor | mark on a weak connection | Taps made offline are queued, shown as Pending, and sent with the original time when back online |

## WhatsApp message templates

Six templates, each in English and Hindi, submitted to Meta under the **utility** category (marketing costs about 7x more and may be rejected for this use). Words in {{braces}} are filled in per message.

| Template | English | Hindi |
| --- | --- | --- |
| Opt-in | {{centre}} will send you attendance updates for {{student}}. Reply YES to confirm. | {{centre}} आपको {{student}} की उपस्थिति की जानकारी भेजेगा। पुष्टि के लिए YES लिखें। |
| Arrived | {{centre}}: {{student}} entered the {{subject}} class at {{time}}. | {{centre}}: {{student}} {{time}} बजे {{subject}} की कक्षा में पहुँच गए। |
| Not arrived | {{centre}}: {{student}} has not arrived for {{subject}} (scheduled {{start}}). | {{centre}}: {{student}} {{subject}} की कक्षा ({{start}}) में अभी तक नहीं पहुँचे। |
| Left early | {{centre}}: {{student}} left the {{subject}} class early at {{time}}. | {{centre}}: {{student}} {{time}} बजे {{subject}} की कक्षा से जल्दी निकल गए। |
| Class ended | {{centre}}: {{subject}} class ended at {{time}}. | {{centre}}: {{subject}} की कक्षा {{time}} बजे समाप्त हुई। |
| Correction | {{centre}}: Please ignore the earlier message about {{student}}. It was sent by mistake. | {{centre}}: {{student}} के बारे में पिछला संदेश गलती से गया था, कृपया अनदेखा करें। |

Later templates: monthly attendance summary, holiday / class cancelled notice, fee reminder.

## How it works and tech stack

A tap in the tutor app reaches the parent's WhatsApp in a few seconds, through one backend and the official WhatsApp Business API.

1. Tutor taps a student's name in the web app on their phone.
2. The app saves the event (student, batch, In/Out, time) to the backend.
3. The backend picks the right template and language and calls the WhatsApp API.
4. WhatsApp delivers the message to the parent; the delivery status comes back by webhook and is logged.
5. A scheduler checks every minute for batches that started X minutes ago and sends "not arrived" for anyone unmarked.

| Part | Choice | Why |
| --- | --- | --- |
| Tutor app | Progressive web app (Next.js or React) | Works on any phone, add to home screen, no app store, instant updates |
| Hosting | Netlify (free tier, free .netlify.app address) | Free to start; serverless functions for the backend API |
| Database | Neon Postgres (free tier) | Free to start, standard Postgres; pick the nearest Asia region |
| Login | Email or mobile number + password (Auth.js credentials, bcrypt hashing) | Free; no third-party account needed; works for tutors without Gmail |
| Scheduler | Netlify scheduled functions, every minute | Not-arrived alerts and retries |
| WhatsApp | Meta WhatsApp Cloud API, connected directly | Official and ban-safe; no reseller fee; Meta's free test number for building |
| Payments (later) | Personal UPI first; Razorpay only if it grows | No company needed to start |

Build and demo on Meta's free test number (up to 5 recipient phones). For real pilots, register a fresh SIM on the Cloud API under your own Meta account; a reseller (AiSensy, Interakt, Wati) is only a fallback if Meta setup gets stuck.

## Data model

Eight Postgres tables in Neon. Every row except admin data carries a centre\_id, and every query filters by it, so one centre can never see another's students.

| Table | Key fields | Notes |
| --- | --- | --- |
| centres | id, name, city, language, not\_arrived\_delay\_min, alerts\_enabled (json), plan, trial\_ends\_at, status | One per coaching centre |
| users | id, centre\_id, email, phone, password\_hash, name, role (owner/tutor/admin), totp\_secret (admin only) | Tutors and you; email and phone each unique, at least one required |
| batches | id, centre\_id, name, subject, days\_of\_week, start\_time, end\_time, archived | e.g. Chemistry, Mon/Wed/Fri, 16:00–18:00 |
| students | id, centre\_id, name, parent\_name, parent\_phone, parent\_phone\_2, opt\_in\_status (pending/confirmed/opted\_out/no\_whatsapp), opt\_in\_at | Phone stored in E.164 (+91…) |
| batch\_students | batch\_id, student\_id | Many-to-many |
| sessions | id, batch\_id, date, status (scheduled/cancelled/ended), ended\_at, not\_arrived\_sent | One row per batch per day, created on first open or by the scheduler |
| attendance\_events | id, session\_id, student\_id, type (in/out\_early/undo), event\_time, recorded\_at, recorded\_by, client\_event\_id | client\_event\_id makes offline retries safe (no duplicates) |
| messages | id, centre\_id, student\_id, template, language, to\_phone, wa\_message\_id, status (queued/sent/delivered/read/failed), error, cost\_inr, created\_at | Full log for delivery and billing |

Indexes: sessions(batch\_id, date) unique; attendance\_events(session\_id, student\_id); messages(wa\_message\_id); students(centre\_id, parent\_phone).

## API, webhooks and scheduled jobs

All endpoints run as Netlify Functions and require a signed-in session, except the WhatsApp webhook, which checks Meta's signature instead.

| Method + path | Purpose |
| --- | --- |
| GET /api/me | Current user and centre |
| POST /api/centre | Create or update the centre profile and settings |
| GET / POST / PATCH /api/batches | List, create, edit, archive batches |
| GET / POST / PATCH /api/students | List, add, edit students; assign batches |
| POST /api/students/import | CSV upload with validation report |
| GET /api/today | Today's sessions with live counts |
| GET /api/sessions/:id | One session with each student's status |
| POST /api/sessions/:id/events | Mark in / out early / undo (accepts a batch of queued offline events) |
| POST /api/sessions/:id/end | End the class and send Class ended |
| POST /api/sessions/:id/cancel | Cancel today's class |
| GET /api/reports | Attendance by batch, student, month; Excel/PDF export |
| GET / POST /api/admin/\* | Admin panel data; requires admin role + authenticator code |
| GET /api/webhooks/whatsapp | Meta's one-time verification handshake |
| POST /api/webhooks/whatsapp | Delivery statuses, and parent replies (YES / STOP) |

**Scheduled jobs (Netlify scheduled functions)**

- Every minute: send Not arrived for sessions past start + delay; retry failed messages (up to 3 times)
- Daily at midnight IST: create tomorrow's sessions; close any session left open (no automatic message)
- Monthly: usage summary per centre for billing

## Code structure and dev setup

One Next.js repository on GitHub, deployed to Netlify on every push to main; a preview deploy for every branch.

```
Present_Teacher/
  app/                 pages: login, today, session/[id], batches, students, reports, settings, admin
  app/api/             route handlers (the endpoints above)
  lib/db.ts            Neon connection (serverless driver)
  lib/whatsapp.ts      send template, verify webhook signature
  lib/templates.ts     template names, languages, parameters
  lib/auth.ts          email/phone + password login, sessions, admin TOTP
  db/migrations/       SQL migrations (Drizzle ORM)
  netlify/functions/   scheduled jobs (not-arrived, retries, daily)
  public/manifest.json PWA manifest + icons
```

**Environment variables (set in Netlify, never in code)**

- DATABASE\_URL — Neon connection string
- AUTH\_SECRET — signs login sessions
- WA\_PHONE\_NUMBER\_ID, WA\_ACCESS\_TOKEN (permanent system-user token), WA\_APP\_SECRET, WA\_VERIFY\_TOKEN — WhatsApp
- ADMIN\_EMAILS — who can open the admin panel

**Suggested libraries:** Next.js + TypeScript, Tailwind CSS, Auth.js (credentials provider) + bcryptjs, Drizzle ORM + @neondatabase/serverless, otplib (admin 2FA), papaparse (CSV), exceljs (reports), a service worker for offline queueing.

**Local setup:** clone → npm install → copy .env.example to .env → run migrations against a Neon dev branch → npm run dev. Use a separate Neon branch for development so test data never touches live centres.

## Non-functional requirements

The app must be fast on a cheap Android phone, reliable on a weak connection, and careful with children's data.

- **Speed:** marking a student takes one tap; parent receives the message within 10 seconds in normal conditions.
- **Reliability:** failed messages retry automatically; every message's status (sent, delivered, failed) is logged; taps made offline queue and send later.
- **Devices:** works on low-end Android phones and Chrome; usable one-handed; large buttons.
- **Languages:** English and Hindi interface and messages; easy to add more (Marathi, Tamil, Bengali) later.
- **Privacy and DPDP Act:** students are minors, so collect only what's needed (name, parent number, batches); get the parent's opt-in before sending; let parents stop messages; publish a simple privacy policy and terms; keep data in India where possible; delete a centre's data on request.
- **Security:** each centre sees only its own students; email/mobile + hashed password; encrypted connections; admin access limited to you and protected by an authenticator app.
- **WhatsApp policy:** use only approved templates; never send promotional content through utility templates; keep the number's quality rating high to avoid limits or bans.

## Costs, pricing and unit economics

WhatsApp fees are the main running cost, at about ₹6 per student per month. Pricing per student keeps a margin of roughly 70% at every centre size.

**Running cost per student per month**

- WhatsApp utility message: ₹0.145 each in India from 1 Oct 2026 ([AiSensy pricing](https://aisensy.com/pricing))
- About 20 class days × 2 messages (arrived + class ended) = 40 messages ≈ **₹5.80**
- Not-arrived and early-exit alerts add a little; turning off "class ended" halves the cost

**Fixed monthly costs (approximate, early stage)**

| Item | Approx. cost / month |
| --- | --- |
| Hosting (Netlify free tier) | ₹0 |
| Database (Neon Postgres free tier) | ₹0 |
| Login (email/mobile + password) | ₹0 |
| Web address (free .netlify.app; a custom domain is optional, roughly ₹800–1,500 a year) | ₹0–100 |
| WhatsApp messages | per message, see above |

Free tiers should cover the pilot and the first few dozen centres; move to paid plans when usage limits are reached.

**Suggested pricing**

| Plan | Price | Students | Your WhatsApp cost |
| --- | --- | --- | --- |
| Free trial | ₹0 for 14 days | any | you absorb it |
| Starter | ₹499 / month | up to 30 | \~₹175 |
| Per student above 30 | ₹15 / student / month | 31+ | \~₹6 per student |

Example: a centre with 100 students pays ₹499 + 70 × ₹15 = ₹1,549 a month against about ₹580 in WhatsApp fees. Offer 2 months free on annual prepayment.

At 50 paying centres averaging ₹1,200/month, revenue is about ₹60,000/month with costs around ₹20,000.

## Requirements and setup time

This runs as a personal side project, with no company or GST registration. Setup takes 1–2 days; the rest is build time.

| Requirement | What for | Time |
| --- | --- | --- |
| Meta developer account (personal Facebook login) + WhatsApp Cloud API app | Sending messages | Same day |
| Meta's free test number (messages up to 5 phones you add) | Building and demos | Same day |
| Six message templates approved as utility | Every alert | Minutes to 48 hours |
| Netlify and Neon setup | Hosting, database, login | Same day |
| Free .netlify.app address + privacy policy page | The app; Meta asks for a privacy policy link | 1 day |
| Android phone for testing | Trying the tutor app | Same day |
| Fresh SIM never used on WhatsApp (when real tutors start) | The live sender number | 1 day |
| Card added to Meta billing | Paying about ₹0.145 per message | Same day |
| Sender display name approval | Name parents see | 1–3 days |

Without business verification, Meta limits how many new people the number can message per day (roughly a few hundred), which covers 3–5 centres. If tutors pay, collect by personal UPI and keep a record. Registering a business only becomes necessary if the project outgrows these limits.

## Build plan

About 8 weeks from today to the first paying centres, if one developer (or you with AI coding tools) works on it part-time.

1. **Week 1 — Validate and set up.** Show a clickable prototype to 10 coaching owners; set up the Meta developer account and free test number; submit the six templates; set up Netlify and Neon.
2. **Weeks 2–4 — Build the core.** Login, batches, students and CSV import, the marking screen, WhatsApp sending, delivery logging, not-arrived scheduler.
3. **Week 5 — Records and admin.** Attendance history, monthly summary, settings, your admin panel, privacy policy and terms.
4. **Weeks 6–7 — Free pilot.** 3–5 centres use it for real classes; watch every day; fix friction fast.
5. **Week 8 — Convert to paid.** Ask pilot centres to pay; collect by UPI; collect testimonials and parent reactions.
6. **Months 3–4 — Grow and add fees.** Sign 20–50 centres; build fee tracking and reminders as the first paid add-on.

**If you hire it out:** a freelance full-stack developer in India would likely quote roughly ₹1–3 lakh for this scope (approximate, varies widely). Keep the code and the Meta account in your name.

## Task breakdown

Tick these off as you go; each week ends with something you can show on a phone.

**Week 1 — Setup**

- [ ] Create GitHub repo, Next.js app, deploy to Netlify
- [ ] Create Neon project with dev and main branches; first migration
- [ ] Email/mobile + password sign-up and login working; centre profile on first login
- [ ] Meta developer account, WhatsApp Cloud API app, free test number, add 5 test phones
- [ ] Submit the six templates (English + Hindi)
- [ ] Send a hard-coded Arrived message to your own phone from the app

**Week 2 — Batches and students**

- [ ] Batches: create, edit, archive
- [ ] Students: add, edit, assign to batches, phone validation
- [ ] CSV import with error report
- [ ] Opt-in message on add; webhook handles YES and STOP

**Week 3 — Marking and alerts**

- [ ] Today screen with live counts
- [ ] Session screen: tap In, Out early, Undo with Correction message
- [ ] End class and Cancel class
- [ ] Not-arrived scheduled job
- [ ] Message log with delivery statuses from the webhook; retries

**Week 4 — Records, settings, offline**

- [ ] Attendance history and monthly summary; Excel/PDF export
- [ ] Settings: language, delay, which alerts to send
- [ ] Offline queue for taps (service worker + client\_event\_id)
- [ ] PWA install prompt, icons, Hindi interface strings

**Week 5 — Admin and polish**

- [ ] Admin panel with authenticator 2FA
- [ ] Privacy policy and terms pages
- [ ] Fresh SIM registered as the live number; display name approved
- [ ] Full QA pass (next section)

## Testing plan

A wrong message to a parent costs trust, so test the message paths more than anything else, on real phones.

- **Automated tests:** who gets Class ended (only students still In); Not arrived never sent twice or on a cancelled day; undo logic; CSV validation; one centre can never read another's data.
- **Dry run:** a full mock class with 5 family phones as parents: add, opt in, mark in, out early, undo, end, not arrived.
- **Weak network:** mark students in airplane mode, reconnect, check messages go once with the original times.
- **Phones:** a low-end Android (2–3 GB RAM) and an iPhone, in Chrome and Safari.
- **Hindi:** every template and screen read by a Hindi speaker for natural wording.
- **Failure cases:** parent number not on WhatsApp, parent replied STOP, Meta API down (messages queue and retry), wrong time zone (all times in IST).
- **Load:** a 200-student centre ending 5 batches at the same minute sends every message within 1 minute.
- **Before each release:** run the dry run again on the preview deploy before merging to main.

## Pilot and launch checklist

Run a 2-week free pilot with 3–5 centres, then ask them to pay.

**Before the pilot**

- [ ] Live number registered, display name approved, all templates approved
- [ ] Privacy policy and terms live; opt-in message tested
- [ ] Demo account with sample batches for sales visits
- [ ] One-page Hindi guide for tutors (how to mark, undo, end class)
- [ ] A WhatsApp support number for tutors

**Onboarding each centre (about 30 minutes, in person or on a call)**

- [ ] Create their account, centre name and settings
- [ ] Import students from their register or Excel
- [ ] Send opt-ins; tell parents in class to reply YES
- [ ] Mark the first class together
- [ ] Give them the poster and WhatsApp status image for parents

**During the pilot**

- [ ] Check the message log daily for failures
- [ ] Call each owner at day 3 and day 10
- [ ] Note every confusion and fix the top 3 each week
- [ ] Collect parent reactions (screenshots, with permission)

**Converting to paid**

- [ ] Show the owner their usage: classes marked, messages sent, opt-in rate
- [ ] Offer the plan; collect by UPI; send a simple receipt
- [ ] Ask for one referral

## Go-to-market and validation

Start in one city where you have people on the ground (Kanpur is a natural first choice) and sell in person; coaching owners buy from someone they've met.

- **Validation test:** show the prototype to 10 owners and ask "Would you pay ₹499/month after a free trial?" Go ahead if 3 or more say yes and give a phone number.
- **First customers:** walk into coaching clusters (e.g. Kakadeo in Kanpur), local contacts, family referrals.
- **Demo that sells:** during the visit, add the owner's own number as a parent and mark a test student in; the WhatsApp arriving on their phone is the pitch.
- **Give owners marketing material:** a poster and WhatsApp status image saying "Parents get live attendance updates on WhatsApp" for their admissions season.
- **Let parents sell it:** parents who like the alerts ask other centres for it; add a small "Powered by Present Teacher" line to the opt-in message.
- **Referral offer:** one month free for each centre an owner refers.
- **Timing:** admissions peak around March–June; aim to have the product ready and a few case studies by then.
- **A local sales partner:** later, pay a commission (e.g. first 2 months' fee) to someone in each city who visits centres.

## Success metrics

The pilot succeeds if centres keep marking every class without being reminded, and at least half agree to pay.

| Metric | Target during pilot |
| --- | --- |
| Classes marked / classes scheduled | 90% or more after week 1 |
| Parent opt-in rate | 80% or more of students |
| Message delivery rate | 98% or more delivered |
| Average time from tap to delivery | under 10 seconds |
| Pilot centres converting to paid | 50% or more |
| Paying centres still active after 3 months | 80% or more |
| Support calls per centre per week | 1 or fewer after week 1 |

## Support and operations

As a side project, keep running effort to about 15 minutes a day once the pilot settles.

- **Daily:** glance at the admin panel for failed messages and centres that marked nothing.
- **Support:** one WhatsApp number for tutors; reply within a few hours on weekdays; keep answers to common questions in a short FAQ.
- **Alerts to you:** email or WhatsApp to yourself if the failure rate passes 5% in an hour, or the scheduler stops running.
- **Backups:** Neon keeps point-in-time history; export a full backup weekly while on the free tier.
- **Meta health:** check the number's quality rating weekly; if it drops, pause and review which messages parents are blocking.
- **Billing:** at month end, send each centre its usage and amount due; collect by UPI; switch off centres more than 15 days overdue.
- **Data requests:** delete a centre's or a parent's data within 7 days of a request.

## Roadmap after v1

Add features in the order paying centres ask for them; fee reminders are the most likely first upsell.

1. **Fees (v1.1):** fee due dates per student, WhatsApp fee reminders, mark paid, monthly collection report. Charge as an add-on.
2. **Teams (v1.2):** several teachers per centre, owner vs teacher permissions, branch support.
3. **Faster check-in (v1.3):** QR code at the door scanned by a tablet or the tutor's phone.
4. **Academics (v2):** test scores, homework and announcements to parents; monthly report card on WhatsApp.
5. **Growth:** own-branding (centre's own WhatsApp number) as a premium plan; Telegram or SMS for parents without WhatsApp; more Indian languages.
6. **Schools (later):** morning roll call, absent / late / left-early alerts, bus pick-up and drop alerts, for budget private schools.

## Risks and mitigations

The biggest risk is tutors forgetting to mark attendance after the first week; the product must make marking quicker than skipping it.

| Risk | Mitigation |
| --- | --- |
| Tutors stop marking after the novelty wears off | One-tap marking; parents start expecting the message and call if it doesn't arrive, which keeps tutors using it; a daily reminder at batch start |
| Wrong message sent (tapped the wrong child) | Undo + automatic correction message |
| WhatsApp template rejected or number restricted | Utility wording with no promotion; keep a backup number ready; a reseller as fallback |
| WhatsApp prices rise | Per-student pricing passes cost through; option to switch off "class ended" |
| School ERPs or apps like Teachmint add the same feature | Focus on centres that don't use any app; win on simplicity, Hindi and in-person service |
| Data privacy complaint involving a minor | Opt-in, minimal data, privacy policy, data deletion on request |
| Owners won't pay after the trial | Validate price before building; show parent reactions and fewer phone calls as proof |

## Open decisions

- [x] Product name: Present Teacher
- [ ] WhatsApp sender name parents will see
- [ ] Build it yourself with AI coding tools, or hire a freelancer / small agency
- [ ] When (if ever) the project grows enough to need a registered business
- [ ] First city and who does the in-person visits there
- [ ] Whether to buy a custom domain before the first paying centre
- [ ] Final pricing: per-student model above, or simple flat plans
- [ ] Who handles day-to-day support calls from centres
