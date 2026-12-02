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