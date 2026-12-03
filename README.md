# Field Service Dispatch

A dispatch system for a home-services company. Dispatchers assign jobs to technicians without ever double-booking anyone, technicians update job status from the field, and every completed job leaves a permanent record of what was done and which parts were used.

**Live app:** https://field-dispatch-mu.vercel.app
**API health check:** https://field-dispatch-api.onrender.com/api/health

> The server runs on a free tier that sleeps when idle. The first request can take up to a minute. Open the health link first to wake it, then reload the app.

## Demo accounts
All accounts use the password `Password123!`.

| Role | Email |
|---|---|
| Dispatcher | dispatcher@demo.com |
| Technician | ravi@demo.com, meera@demo.com, arjun@demo.com, sana@demo.com |

## What it does
- **Accounts and roles:** email and password sign-in. Dispatcher and technician permissions are enforced on the server.
- **Jobs:** create, edit, archive and restore. Parts used are recorded per job.
- **Lifecycle:** Unassigned → Assigned → En Route → On Site → Completed. Illegal moves are refused with a reason. Completing needs a note and at least one part.
- **Assignment:** many technicians per job, many jobs per technician, and no overlapping windows for the same technician.
- **Job list:** server-side search, filters, sorting and pagination with a total count.
- **Bulk assign and CSV:** assign several jobs at once with a per-job result, and export a day's dispatch sheet.
- **Dashboard:** headline numbers, breakdowns by status and technician, and a 14-day completion chart.
- **Timeline:** every change is recorded and cannot be edited or deleted.
- **Running-late alerts:** badge in the navigation, dismissible, and returned if the job is rescheduled and runs late again.

## Tech stack
React (Vite) · Node.js and Express · MongoDB (Mongoose) · JWT authentication.
Hosted on Vercel (client), Render (server) and MongoDB Atlas (database).

## Run it locally
Requires Node 18+ and a MongoDB database (a free Atlas cluster works).

```bash
# Server
cd server
cp .env.example .env     # then fill in MONGODB_URI and JWT_SECRET
npm install
npm run seed             # creates demo users and jobs
npm run dev              # http://localhost:4000

# Client (in a second terminal)
cd client
npm install
npm run dev              # http://localhost:5173
```

Environment variables (`server/.env`): `PORT`, `MONGODB_URI`, `JWT_SECRET`, `CLIENT_ORIGIN`.
For a deployed client, set `VITE_API_URL` to the server's public URL.

## Documentation
- [`docs/architecture.md`](docs/architecture.md): components, request path, what was not built
- [`docs/schema.md`](docs/schema.md): tables, constraints, what breaks at 100x data
- [`docs/decisions.md`](docs/decisions.md): key decisions, including one reversed
- [`docs/plan.md`](docs/plan.md): build order and time spent
- [`docs/ai-prompts.md`](docs/ai-prompts.md): AI prompts used
- [`SUBMISSION.md`](SUBMISSION.md): links and demo credentials

## Known limitations
- The assignment lock protects a single server instance only.
- Restoring an archived job can create a double-booking.
- Dispatchers can also advance a job's status.