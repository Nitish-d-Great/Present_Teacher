# Present Teacher

Present Teacher is a simple web app for coaching centres. Tutors mark attendance with one tap, and parents get instant WhatsApp alerts when their child arrives, hasn't arrived, leaves early or class ends.

The full product plan is in [docs/Coaching Attendance WhatsApp Alerts — MVP Plan.md](docs/Coaching%20Attendance%20WhatsApp%20Alerts%20—%20MVP%20Plan.md).

## Status

Demo build. The tutor screens work with sample data saved in the browser. WhatsApp messages are shown in an in-app log, not sent yet.

| Done | Not yet |
| --- | --- |
| Email or mobile + password login and sign-up | Neon database (data is per browser for now) |
| Today screen, one-tap marking, left early, undo, end/cancel class | Real WhatsApp sending (Meta Cloud API) |
| Students: add one, CSV import with re-upload rule | Attendance history and reports |
| Batches: create, edit, archive | Settings, admin panel, offline queue |
| Message log in English and Hindi | Server-side "not arrived" scheduler |

## Run it locally

Needs Node.js 20 or newer.

```bash
npm install
npm run dev
```

Open http://localhost:3000 and tap **Try the demo**. To test on a phone on the same Wi-Fi, run `npm run dev -- -H 0.0.0.0` and open `http://<your-computer's-IP>:3000`.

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
