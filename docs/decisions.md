Overlap rule is startA < endB && endA > startB, so back-to-back jobs are allowed.
Race condition: a per-technician lock makes "check, then insert" one step. It only protects a single server instance. With several servers I would use a database transaction instead.
Archived jobs are ignored in the overlap check, since archiving removes them from the queue.
Unassigned → Assigned happens only through assignment, never through the status route.
Removing the last technician sends an Assigned job back to Unassigned, but is refused once the job is En Route or On Site.
Known gap: restoring an archived job could create a double-booking. I'm noting it as a limitation