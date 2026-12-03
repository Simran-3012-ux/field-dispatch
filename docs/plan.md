# Build Plan

## 1. Approach
The brief suggested about 12 hours over a week. I split the work into stages, built the server rules first (the riskiest part), added the interface second, and deployed and documented last. Each stage ended with a manual test and a commit, so the git history shows the order of work.

## 2. Sessions, order and time

| Stage | What was built | Requirements | Estimated | Actual |
|---|---|---|---|---|
| 0 | Repository, folders, empty docs files, GitHub link | - | 0.5 h | 1 |
| 1 | Express server, models, JWT login, role middleware, seed users | 1 | 1.5 h | 1.5 |
| 2 | Jobs CRUD, archive/restore, parts used, notes, timeline logging | 2, 3, 9 | 1.5 h | 1 |
| 3 | Assignment with overlap check and lock, status lifecycle, completion rules | 4, 5 | 2 h | 1.5 |
| 4 | Server-side job list: search, filters, sorting, pagination | 6 | 1 h | 3 |
| 5 | Bulk assign with per-job results, CSV dispatch sheet | 7 | 1 h | 1 |
| 6 | Dashboard statistics, running-late alerts with dismissal | 8, 10 | 1 h | 2 |
| 7 | React client: login, layout and badge, job list, job detail, alerts, dashboard, bulk | all | 3 h | 1 |
| 8 | Demo data seed with dates relative to today | hosting | 0.5 h | 2 |
| 9 | Deployment: Atlas, Render, Vercel, environment variables | hosting | 1 h | 1.5 |
| 10 | Documentation and submission file | required | 1.5 h | 2 |

## 3. Why this order
- **Server rules before screens.** The overlap check, status rules and immutable timeline are the core of the brief. Building them first meant I could test them with plain requests, without a UI hiding bugs.
- **Authentication first.** Every later route depends on knowing who is calling and their role.
- **Job list before bulk and dashboard.** Bulk assign and the dashboard reuse the same job and assignment logic.
- **Interface last.** Once the API was verified, the screens were thin wrappers around it.
- **Deployment before the final documents.** Deployment exposed real problems (see section 4), and those belong in the documents.

## 4. Where the estimate was wrong
- **Environment setup took longer than planned.** [FILL: describe, for example the database setup, the `"type": "module"` error, and git pushing from the wrong folder.]
- **Deployment surprises.** The server failed on Render because git stored `Users.js` with a capital letter while the code imported `users.js`. Windows ignores case, Linux does not. Fixing it also meant checking every other file name. I also had to fix CORS and the Vercel site protection before the live app worked.
- **The core rules took about as long as planned**, because the design was settled before coding.
- [FILL: anything else that took more or less time than expected.]

## 5. What I cut
- All stretch ideas (skills matching, route planning, photos, signatures and so on).
- Real-time updates. The alert badge polls every 30 seconds instead.
- An automated test suite. Behaviour was checked by hand against the API and the interface. The first tests I would add cover the overlap rule and the status transitions.
- Password reset, email verification and user management screens.
- A chart library. The 14-day chart uses plain CSS bars.

## 6. If I had more time
1. Automated tests for the overlap rule, status transitions and the alert-return rule.
2. Close the known gap: restoring an archived job can double-book a technician.
3. Restrict status changes to the assigned technician, if the company wants that.
4. Replace the in-memory lock with a transaction or slot collection for multi-server use.
5. A text index for search and cursor pagination.