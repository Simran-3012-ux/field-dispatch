# Submission

## Links
- **GitHub repository:** https://github.com/Simran-3012-ux/field-dispatch
- **Live application:** https://field-dispatch-mu.vercel.app
- **API health check:** https://field-dispatch-api.onrender.com/api/health

## Demo credentials
All accounts use the password `Password123!`.

| Role | Email |
|---|---|
| Dispatcher | dispatcher@demo.com |
| Technician | ravi@demo.com |
| Technician | meera@demo.com |
| Technician | arjun@demo.com |
| Technician | sana@demo.com |

## Please note
- **Slow first load.** The server runs on Render's free tier, which sleeps when idle. The first request after a pause can take up to about a minute. Open the API health link above first to wake it, then reload the app.
- **Demo data.** The database is seeded with about 35 jobs, with dates relative to the day the seed was run. It covers late jobs, unassigned jobs, completed jobs, archived jobs and a job with two technicians.
- **Time zone.** Scheduled times are interpreted in Asia/Kolkata (UTC+05:30).

## Where to look
- `docs/architecture.md`: components, request path, what was not built
- `docs/schema.md`: tables, constraints, what breaks at 100x data
- `docs/decisions.md`: key decisions, including one reversed
- `docs/plan.md`: build order and time spent
- `docs/ai-prompts.md`: AI prompts used, including ones that went wrong

## Known limitations
- The assignment lock protects a single server instance only.
- Restoring an archived job can create a double-booking.
- Dispatchers can also advance a job's status, in addition to the assigned technician.
- "Today" figures in the demo data drift as days pass unless the seed is re-run.