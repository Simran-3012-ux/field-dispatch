Overlap rule is startA < endB && endA > startB, so back-to-back jobs are allowed.
Race condition: a per-technician lock makes "check, then insert" one step. It only protects a single server instance. With several servers I would use a database transaction instead.
Archived jobs are ignored in the overlap check, since archiving removes them from the queue.
Unassigned → Assigned happens only through assignment, never through the status route.
Removing the last technician sends an Assigned job back to Unassigned, but is refused once the job is En Route or On Site.
Known gap: restoring an archived job could create a double-booking. I'm noting it as a limitation

One list endpoint for both roles. The server decides the scope (a technician is forced to their own assigned jobs). A client can't ask for more, even by passing a technician id.
Priority and status sort by rank, not alphabetically, using $indexOfArray in an aggregation, because "Emergency" isn't alphabetically after "High".
Tie-breaker on _id so pagination is stable when many jobs have the same sort value.
Offset pagination (skip/limit). It's simple, but gets slower with very deep pages. At 100x the data I would switch to cursor pagination. Note this in schema.md too.
Search uses an escaped, case-insensitive regex. It can't use an index, so it's fine at this size, but at scale I would add a text index or Atlas Search.
Archived jobs are hidden by default, shown only with ?archived=true.

"Late" is computed at request time, not stored or scheduled. There is no cron job to fail, and the answer can never be stale.
A dismissal stores the endAt it applied to. The alert is hidden only while endAt equals that value, so any reschedule brings it back with no extra code. Known edge: rescheduling back to the exact same end time keeps it dismissed.
The dashboard "running late" number includes dismissed jobs; the badge doesn't. A dismissal means "I've seen this", not "this job isn't late".
Technicians see alerts for their own jobs but can't dismiss. Dismiss is dispatcher-only, and one dismissal applies to everyone.
The dashboard is dispatcher-only. Technicians land on their own job list.
All 14 days are filled in on the server, with 0 for empty days, so the chart never has gaps.
"Today" and chart days use Asia/Kolkata, the same fixed zone as scheduling.
Completed counts include archived jobs, because a completion is a historical fact, while the other counts exclude archived jobs.
Dismissals aren't written to the timeline. The brief doesn't list them, and I kept the timeline to what it specifies

Filters live in React state and every change re-asks the server. The browser never holds the full job list.
Search is debounced by 300 ms to avoid a request per keystroke.
Any filter change resets to page 1, otherwise you could land on a page that no longer exists.
A "cancelled" flag in the fetch effect stops a slow old response from overwriting a newer one.
The alert badge polls every 30 seconds instead of using websockets. It's simple and good enough, and I'd note live push as a "not built" item.
Hiding the technician dropdown is only cosmetic. The server enforces the technician's scope

Buttons are hidden by role and status, but the server is the real gate. The UI only avoids showing actions that would be refused.
After every action the page reloads the job from the server instead of patching local state. It costs one extra request, but the screen can never disagree with the database.
One JobForm for create and edit, so validation hints can't drift apart.
The timeline is display-only. There is no edit or delete control, and no such route exists on the server.
The next status is shown as a single button, so the UI never offers an illegal move. The server still rejects one if called directly.
