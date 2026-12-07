# Present Teacher

Present Teacher is a simple web app for coaching centres. Tutors mark attendance with one tap, and parents get instant WhatsApp alerts when their child arrives, hasn't arrived, leaves early or class ends.

The full product plan is in [docs/Coaching Attendance WhatsApp Alerts — MVP Plan.md](docs/Coaching%20Attendance%20WhatsApp%20Alerts%20—%20MVP%20Plan.md).

## Status

The tutor screens run on a Neon Postgres database with server-side login. WhatsApp messages are saved as "queued" and shown in an in-app log; real sending comes next.

| Done | Not yet |
| --- | --- |
| Email or mobile + password login (30-day session, lockout after 5 wrong tries) | |
| Today screen, one-tap marking, left early, undo, end/cancel class | Real WhatsApp sending (Meta Cloud API) |
| Reports: by student and by class, monthly summary, Excel download, print/PDF | |
| Students: add one, CSV import with re-upload rule | |
| Batches: create, edit, archive | Settings, admin panel, offline queue |
| Message log in English and Hindi | Server-side "not arrived" scheduler |

## Run it locally

Needs Node.js 20 or newer.

```bash
npm install
npm run dev
```

Copy `.env.example` to `.env`, set `DATABASE_URL` (use the Neon **dev** branch) and `AUTH_SECRET` (`openssl rand -base64 32`), then run `npm run db:migrate` once.

Open http://localhost:3000 and tap **Try the demo** (creates a shared demo centre with sample data). To test on a phone on the same Wi-Fi, run `npm run dev -- -H 0.0.0.0` and open `http://<your-computer's-IP>:3000`.

## Commands

| Command | What it does |
| --- | --- |
| `npm run dev` | Start the app for development |
| `npm test` | Run the automated tests |
| `npm run lint` | Check code style |
| `npm run build` | Production build |
| `npm run db:generate` | Create a SQL migration from `db/schema.ts` |
| `npm run db:migrate` | Apply migrations to the database in `DATABASE_URL` |

## Settings

Copy `.env.example` to `.env` and fill it in. Never commit `.env`.

## Code layout

```
app/            screens: login, signup, today, session/[batchId], students, batches, messages
components/     shared UI pieces
lib/            attendance rules, message templates, CSV import, IST time helpers, demo data store
db/             database schema (Drizzle) and SQL migrations
docs/           product plan
```
