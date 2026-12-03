# Architecture

## 1. Overview

Field Service Dispatch is a three-tier web application:

- **Browser client:** a React single-page application (built with Vite).
- **API server:** a Node.js / Express application exposing a JSON API under `/api`.
- **Database:** MongoDB, accessed through Mongoose.

```mermaid
flowchart LR
    subgraph Browser["Browser (Vercel)"]
        UI["React SPA<br/>screens, forms"]
    end
    subgraph Server["API server (Render)"]
        MW["Middleware<br/>authenticate, requireRole"]
        RT["Routes"]
        SV["Services<br/>overlap check, lifecycle,<br/>list, bulk, alerts, dashboard"]
        MD["Models (Mongoose)"]
        MW --> RT --> SV --> MD
    end
    DB[("MongoDB Atlas<br/>users, jobs, assignments,<br/>partuseds, events")]

    UI -- "HTTPS + JSON<br/>Bearer JWT" --> MW
    MD --> DB
```

## 2. Components and where each runs

| Component | Technology | Responsibility | Runs on |
|---|---|---|---|
| Client | React, React Router, Vite | Screens, forms, calling the API. Holds no business rules. | Vercel (static hosting) |
| API server | Node.js, Express | Authentication, authorisation, business rules, validation | Render (free web service) |
| Database | MongoDB, Mongoose | Persistent storage | MongoDB Atlas (free tier) |

During local development, the Vite dev server proxies `/api` to `localhost:4000`, so no CORS configuration is needed. In production the client calls the server's public URL (`VITE_API_URL`), and the server allows only the client's origin (`CLIENT_ORIGIN`). All secrets (database URI, JWT secret) are environment variables and are never committed.

## 3. Server structure

| Layer | Folder | Role |
|---|---|---|
| Entry | `app.js`, `index.js` | Builds the Express app, connects to the database, starts listening |
| Middleware | `middleware/` | `authenticate` (verifies the token, loads the user), `requireRole`, and a central `errorHandler` |
| Routes | `routes/` | Thin HTTP handlers: read the request, call a service, return JSON |
| Services | `services/` | Business rules: assignment and overlap check, status lifecycle, job list query, bulk assign, CSV sheet, alerts, dashboard, event logging |
| Models | `models/` | Mongoose schemas for users, jobs, assignments, parts used and events |
| Utilities | `utils/` | Timezone helpers, a per-key lock, and an HTTP error class |

Rules live in services, not in routes, so that single assignment and bulk assignment share exactly one implementation of the overlap rule.

## 4. How the pieces communicate

- **Client to server:** JSON over HTTPS. Every request carries a JWT in the `Authorization` header. A single `api()` function in the client attaches the token, converts server error messages into exceptions, and redirects to the login page on a 401.
- **Server to database:** Mongoose queries and aggregations. The server is the only component that talks to the database.
- **Authentication:** email and password are checked with bcrypt; the server issues a JWT (12-hour expiry). On every request the user is reloaded from the database, so role changes and deletions take effect immediately.
- **Errors:** services throw an `HttpError` with a status code and a human-readable message. The error handler turns it into `{ "error": "..." }`, which the client displays.
- **Live updates:** none. The alert badge polls `/api/alerts/count` every 30 seconds.

## 5. Request path: assigning a technician to a job

This action touches every layer. A dispatcher selects a technician on a job's detail page and clicks **Assign**.

1. **Client.** `JobDetail` calls `api('/jobs/:id/assignments', { method: 'POST', body: { technicianId } })`. The helper adds the `Authorization` header.
2. **Transport.** The request reaches Express. `cors` checks the origin and `express.json()` parses the body.
3. **Authentication.** `router.use(authenticate)` verifies the JWT and loads the user from the database. Failure returns 401.
4. **Authorisation.** `requireRole('dispatcher')` rejects technicians with 403. This check runs on the server regardless of what the interface shows.
5. **Route handler.** The handler calls `assignTechnician(jobId, technicianId, user)`.
6. **Lock.** The service acquires an in-memory lock keyed by technician (`tech:<id>`), so concurrent assignments of the same technician run one at a time.
7. **Validation (inside the lock).** The service loads the job and technician and refuses the request if:
   - the job is not found, is archived, or is Completed;
   - the technician does not exist;
   - the technician is already actively assigned to this job;
   - the technician has another active, non-archived job whose window overlaps this one (`startA < endB && endA > startB`).
   Each refusal is an `HttpError(409, ...)` that names the conflicting job.
8. **Writes.** The service creates the `assignments` row and appends an `assigned` event to the timeline. If the job was Unassigned, it becomes Assigned and a `status_changed` event is appended.
9. **Response.** The route returns 201 with the job. On any thrown error, the error handler returns the status code and message.
10. **Client.** On success, the page reloads the job (`GET /api/jobs/:id`), so the technician list, status and timeline are shown exactly as stored. On failure, the server's message appears in red.

Bulk assignment follows the same path, but loops over the selected jobs, calls the same `assignTechnician` function for each, and collects a per-job result (assigned, or refused with the reason) instead of failing the whole batch.

```mermaid
sequenceDiagram
    actor D as Dispatcher
    participant C as React client
    participant A as Express API
    participant S as assignTechnician service
    participant DB as MongoDB

    D->>C: click Assign
    C->>A: POST /api/jobs/:id/assignments (JWT)
    A->>A: authenticate, requireRole(dispatcher)
    A->>S: assignTechnician(job, tech, user)
    S->>S: acquire lock tech:<id>
    S->>DB: load job and technician
    S->>DB: find overlapping jobs for technician
    alt conflict found
        S-->>A: HttpError 409 (names conflicting job)
        A-->>C: 409 { error }
        C-->>D: red message
    else no conflict
        S->>DB: insert assignment, append events, set status Assigned
        S-->>A: job
        A-->>C: 201 { job }
        C->>A: GET /api/jobs/:id (reload)
        C-->>D: updated page
    end
```

## 6. Cross-cutting concerns

- **Authorisation is enforced on the server.** The client hides controls for convenience only. Technicians are restricted to their own jobs by the server; a job that is not theirs returns 404.
- **Server-side querying.** Search, filtering, sorting and pagination run in a MongoDB aggregation. The browser never receives the full job list.
- **History is append-only.** No route exists to edit or delete a timeline event, and model hooks block those operations.
- **Time.** Scheduled times are interpreted in Asia/Kolkata and stored as UTC dates (`startAt`, `endAt`).
- **Derived state.** "Running late" is computed on each request, not stored or scheduled.

## 7. Known limitations

- The assignment lock protects a single server instance only.
- Restoring an archived job may create a double-booking, because archived jobs are excluded from the overlap check.
- Dispatchers may also advance a job's status, in addition to the assigned technician.
- The free-tier server may sleep when idle, so the first request after a pause can take about a minute.
- Immutability of events can be bypassed by direct database access (used deliberately by the seed script).

## 8. What was deliberately not built

- **Stretch features:** skill matching, route optimisation, customer tracking, photo attachments, recurring contracts, stock deduction, signatures, timesheets and customer notifications.
- **Real-time updates (websockets):** polling is simpler and sufficient for an alert badge.
- **Automated test suite:** behaviour was verified manually against the API and the interface; the highest-value tests to add would cover the overlap rule and the status transitions.
- **Password reset, email verification and user management screens:** accounts are created by the seed script.
- **Refresh tokens and token revocation:** a single 12-hour token is used.
- **Rate limiting and audit of failed logins.**
- **Multi-instance support:** this would need a transaction or slot collection instead of the in-memory lock.
- **Cursor pagination and a text index:** acceptable at the current data size (see `schema.md`).
- **Notifications of dismissals in the timeline:** the brief does not list them.