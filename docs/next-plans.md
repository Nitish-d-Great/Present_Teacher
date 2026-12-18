# Present Teacher — next plans

These are features to build after the first version, in rough priority order within each section. The first version covers login, marking, reports, students, batches and Telegram alerts.

## 1. Must-haves before real centres use it (done)

- [x] **Settings screen.** Message language, the "Not arrived" delay (10, 15 or 30 minutes), and switching each alert type on or off. The app already supports all of these; only the screen is missing.
- [x] **Staff accounts.** An owner adds tutors, each with their own login. Tutors can only mark attendance; they can't delete students or see billing. Every mark records which tutor made it.
- [x] **Forgot password.** A reset by email or OTP. Right now the login screen just says "contact support".
  - Plan: an email reset link sent through Brevo, using a confirmed Gmail address as the sender. It's free for up to 300 emails a day, and it needs no domain and no AWS. Switch to a branded sender (such as `noreply@<domain>`) once a domain is bought.
  - SMS OTP in India needs DLT registration (TRAI), which means paperwork, days of waiting and a per-message cost, so it's left for later. OTP over WhatsApp is an option once WhatsApp sending is set up.
  - Accounts with only a mobile number: add an email to the account, or have the owner reset the password once staff accounts exist.
- [x] **Connect a whole class at once.** A printable sheet with each student's QR code, or one bulk WhatsApp share, so a tutor doesn't have to link 40 parents one at a time.
- [x] **Privacy policy and terms pages.** Needed before collecting parents' data, and required for WhatsApp approval later.

Also built while doing this section:

- [x] **Consent.** Owners agree to the terms at sign-up; the centre confirms it has parents' permission when adding or importing students; parents tap "I agree" in the Telegram bot before they're connected. Each agreement is saved with its time.
- [x] **Undo End class and Cancel class.** Parents are told after 2 minutes, with Undo until then; after that, Reopen class (same day) sends a short "please ignore" message.

## 2. Owner and admin tools (done)

- [x] **Owner dashboard.** Today's attendance across all batches, plus chronic absentees (for example, "missed 3 or more of the last 5 classes"). Built as two cards at the top of the owner's Today screen.
- [x] **Holidays.** Mark a date as a holiday for one batch or for all of them. Parents get one message, and no "Not arrived" alerts go out.
- [x] **Reschedule a class.** A one-off time change, with parents told the new time.
- [x] **Change a student's batch, or move them up a class,** while keeping their attendance history.
- [x] **Admin panel (for the Present Teacher team).** See every centre, its usage and its trial or paid status, and suspend a centre if needed. At /admin, for logins listed in the ADMIN_EMAILS setting.

## 3. Parent engagement (this is what makes centres pay)

- [ ] **Weekly or monthly summary to parents.** For example: "Aarav attended 18 of 20 classes this month".
- [ ] **Announcements.** The centre messages all the parents in a batch, for example "Test on Sunday" or "Bring your notebook".
- [ ] **Fee reminders.** Due date, amount and a payment link. Owners often value this feature most.
- [ ] **Test marks.** Enter scores for each test; parents get the result plus a rank or the class average.
- [ ] **Parent replies inbox.** At the moment the bot answers parent replies with a help message. Instead, show these replies to the centre.

## 4. Tutor speed

- [ ] **Offline marking.** Taps are saved on the phone and sent when the internet comes back.
- [ ] **Install as an app (PWA).** An icon on the home screen and full-screen use, with no app store needed.
- [ ] **QR or ID-card self check-in.** Students scan in at the door instead of the tutor tapping each name.
- [ ] **Search and keyboard shortcuts** for large batches of 60 or more students.
