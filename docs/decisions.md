# Design Decisions

This document records the principal design decisions made during development, the alternatives that were considered, and the reasoning behind each choice. Known limitations are stated explicitly.

## Contents
1. Key decisions
2. Decision reversed during development
3. Supporting decisions: assignment and lifecycle
4. Supporting decisions: job list
5. Supporting decisions: alerts and dashboard
6. Supporting decisions: frontend
7. Supporting decisions: demonstration data

---

## 1. Key decisions

### 1.1 Per-technician lock for the double-booking check
- **Decision:** A per-technician in-memory lock makes "check for overlap, then insert the assignment" a single, uninterrupted step.
- **Rejected:** A MongoDB transaction; no concurrency protection.
- **Rationale:** Without protection, two simultaneous requests could both pass the overlap check and double-book a technician. Transactions require a replica set and are unavailable on a standalone local MongoDB. The lock works in every environment and is straightforward to reason about.
- **Trade-offs:** The lock protects a single server instance only. A multi-instance deployment would require a transaction or a unique "slot" collection.

### 1.2 "Running late" is computed, not stored
- **Decision:** A job is late when its status is not Completed and its `endAt` is in the past. This is evaluated on every request.
- **Rejected:** A scheduled (cron) task that sets a `late` flag.
- **Rationale:** A scheduled task can fail, run late or drift from reality, and free hosting tiers may sleep. A computed value cannot become stale and requires no additional infrastructure.
- **Trade-offs:** The condition is evaluated on each list and count query. This is inexpensive at the current scale, and `endAt` is indexed.

### 1.3 Alert dismissal records the window it applied to
- **Decision:** The field `lateDismissedForEndAt` stores the `endAt` value at the time of dismissal. The alert is hidden only while that value equals the job's current `endAt`.
- **Rejected:** A boolean `dismissed` flag.
- **Rationale:** A boolean would require additional logic to clear it on every reschedule. Comparing `endAt` values causes the alert to return automatically when the window changes and passes again, as the brief requires.
- **Known edge case:** Rescheduling a job back to the exact same end time leaves the alert dismissed.

### 1.4 Technicians receive 404, not 403, for jobs that are not theirs
- **Decision:** A job not assigned to the requesting technician is reported as "Job not found".
- **Rejected:** 403 Forbidden.
- **Rationale:** A 403 response confirms that the job exists. A 404 reveals nothing about other technicians' jobs.
- **Note:** Actions a technician may never perform (creating jobs, assigning, bulk assignment) return 403, because the existence of those endpoints is not sensitive.

### 1.5 Fixed timezone (Asia/Kolkata)
- **Decision:** `startAt` and `endAt` are stored as UTC dates. The entered date and start time are interpreted in Asia/Kolkata (UTC+05:30).
- **Rejected:** A per-user or per-job timezone.
- **Rationale:** The business operates in one region and India observes no daylight saving, so a fixed offset is safe. A per-job timezone would add a field and many edge cases without benefit.

### 1.6 Timeline events are append-only, enforced in two layers
- **Decision:** No edit or delete routes exist for events, and model hooks block every update and delete path.
- **Rejected:** Relying on the user interface alone, or on model hooks alone.
- **Rationale:** The brief requires that no one, including dispatchers, can alter the timeline. The absence of routes is the primary guarantee; the hooks are a second layer.
- **Known limitation:** The raw database driver can bypass the hooks. The seed script does so deliberately to clear demonstration data. In production, update and delete privileges on this collection would also be revoked from the application's database user.

---

## 2. Decision reversed during development

### Overlap protection: from transactions to a lock
- **Initial plan:** Wrap the overlap check and the insert in a MongoDB transaction, the standard remedy for race conditions.
- **Finding:** A standalone local MongoDB does not support transactions, and the same code needed to run in every environment without a replica set.
- **Revised decision:** Use the per-technician lock described in 1.1.
- **Justification:** The application runs as a single server instance, so the lock is sufficient. The limitation is documented and the upgrade path is defined.
- **Lesson:** Confirm what the environment supports before building on a feature, and document trade-offs rather than concealing them.

---

## 3. Supporting decisions: assignment and lifecycle
- The overlap rule is `startA < endB && endA > startB`, so back-to-back jobs are permitted.
- Archived jobs are excluded from the overlap check, because archiving removes a job from the dispatch queue.
- The transition Unassigned → Assigned occurs only through assignment, never through the status route.
- Removing the last technician returns an Assigned job to Unassigned. The removal is refused once the job is En Route or On Site.
- Rescheduling a job that already has technicians runs the overlap check for each of them, so an edit cannot cause a double-booking.
- **Known gap:** Restoring an archived job may create a double-booking. This is recorded as a limitation.

## 4. Supporting decisions: job list
- A single list endpoint serves both roles. The server determines the scope, so a technician is restricted to their own jobs even if a technician identifier is supplied.
- Priority and status are sorted by rank rather than alphabetically, using `$indexOfArray` in an aggregation, because "Emergency" does not follow "High" alphabetically.
- `_id` is used as a tie-breaker so that pagination remains stable when many jobs share a sort value.
- Offset pagination (`skip`/`limit`) is used for simplicity. It slows with very deep pages; at 100x the data, cursor pagination would be adopted. This is also noted in `schema.md`.
- Text search uses an escaped, case-insensitive regular expression. It cannot use an index, which is acceptable at this size; at scale, a text index or Atlas Search would be added.
- Archived jobs are hidden by default and shown only with `?archived=true`.

## 5. Supporting decisions: alerts and dashboard
- The dashboard "running late" figure includes dismissed jobs; the navigation badge does not. A dismissal means "acknowledged", not "no longer late".
- Technicians can view alerts for their own jobs but cannot dismiss them. Dismissal is restricted to dispatchers, and one dismissal applies to all users.
- The dashboard is available to dispatchers only. Technicians land on their own job list.
- All 14 days of the chart are filled in on the server, with zero for empty days, so the chart has no gaps.
- "Today" and the chart days are calculated in Asia/Kolkata, consistent with scheduling.
- Completed counts include archived jobs, because a completion is a historical fact. Other counts exclude archived jobs.
- Dismissals are not written to the timeline, because the brief does not list them among its events.

## 6. Supporting decisions: frontend
- Filter state is held in React, and every change requests fresh data from the server. The browser never holds the full job list.
- Search input is debounced by 300 ms to avoid one request per keystroke.
- Any filter change resets pagination to page 1, to prevent navigating to a page that no longer exists.
- A cancellation flag in the fetch effect prevents a slow, outdated response from overwriting a newer one.
- The alert badge polls every 30 seconds rather than using websockets. This is simple and sufficient; live push is listed as not built.
- Controls are hidden according to role and job status, but the server is the authoritative gate. Hiding the technician filter is cosmetic only.
- After every action, the job is reloaded from the server rather than patched locally, so the screen cannot diverge from the database at the cost of one additional request.
- A single `JobForm` component serves creation and editing, so validation cannot diverge between them.
- The timeline is display-only. No edit or delete control exists in the interface, and no corresponding route exists on the server.
- Only the next legal status is offered as a button. The server still rejects any illegal move made directly.

## 7. Supporting decisions: demonstration data
- Seed dates are relative to the current day, so the demonstration always shows a populated dashboard and current late alerts.
- The seed clears events using the raw driver, because the model hooks deliberately block deletion. It is a development tool and is never exposed through the API.
- The seed generates a realistic timeline for each job (creation, assignment, status changes, parts, completion).
- Deliberate edge cases are included: overlapping unassigned jobs, a dismissed alert, a multi-technician job and archived jobs.