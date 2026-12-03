# Database Schema

The application uses MongoDB (via Mongoose). Collections are described below as tables for readability. Every collection also has an `_id` (ObjectId) primary key.

**Note on enforcement.** MongoDB itself enforces only the unique indexes. Field types, required fields, enums and format checks are enforced by the Mongoose schemas in the application layer. No MongoDB-side JSON schema validation is configured.

## 1. Tables

### 1.1 `users`
| Column | Type | Notes |
|---|---|---|
| name | String | required |
| email | String | required, unique, stored lowercase |
| passwordHash | String | required, bcrypt hash; never returned by the API |
| role | String | `dispatcher` or `technician` |
| createdAt, updatedAt | Date | automatic |

### 1.2 `jobs`
| Column | Type | Notes |
|---|---|---|
| customerName | String | required |
| siteAddress | String | required |
| description | String | required |
| priority | String | `Low`, `Medium`, `High`, `Emergency`; default `Medium` |
| status | String | `Unassigned`, `Assigned`, `En Route`, `On Site`, `Completed`; default `Unassigned`; indexed |
| scheduledDate | String | `YYYY-MM-DD`, required |
| startTime | String | `HH:mm`, required |
| durationMin | Number | 15 to 1440, required |
| startAt | Date | derived from date and start time (Asia/Kolkata); indexed |
| endAt | Date | derived: `startAt` + duration; indexed |
| archived | Boolean | default false; indexed |
| completionNote | String | set on completion |
| completedAt | Date | set on completion |
| lateDismissedForEndAt | Date | the `endAt` for which the late alert was dismissed |
| createdBy | ObjectId → users | |
| createdAt, updatedAt | Date | automatic |

### 1.3 `assignments`
| Column | Type | Notes |
|---|---|---|
| job | ObjectId → jobs | required, indexed |
| technician | ObjectId → users | required, indexed |
| active | Boolean | default true; set to false on unassignment (row is kept) |
| assignedBy | ObjectId → users | required |
| removedBy | ObjectId → users | set on unassignment |
| removedAt | Date | set on unassignment |
| createdAt, updatedAt | Date | automatic |

### 1.4 `partuseds` (model `PartUsed`)
| Column | Type | Notes |
|---|---|---|
| job | ObjectId → jobs | required, indexed |
| partName | String | required |
| quantity | Number | required, minimum 1 |
| recordedBy | ObjectId → users | required |
| createdAt, updatedAt | Date | automatic |

### 1.5 `events` (the timeline)
| Column | Type | Notes |
|---|---|---|
| job | ObjectId → jobs | required, indexed |
| type | String | `created`, `status_changed`, `assigned`, `unassigned`, `note`, `completed`, `part_added`, `archived`, `restored`, `rescheduled` |
| actor | ObjectId → users | who performed the action |
| data | Mixed (JSON) | type-specific details, e.g. `{from, to}` or `{text}` |
| createdAt | Date | default now |

## 2. Relationships

| Relationship | Kind | How it is stored |
|---|---|---|
| job ↔ technician | **Many-to-many** | `assignments` is the join collection. A job may have many technicians, and a technician many jobs. |
| job → parts used | One-to-many | `partuseds.job` |
| job → events | One-to-many | `events.job` |
| user → parts recorded | One-to-many | `partuseds.recordedBy` |
| user → events performed | One-to-many | `events.actor` |
| user → jobs created | One-to-many | `jobs.createdBy` |

Assignments are kept as rows and deactivated (`active = false`) rather than deleted, so assignment history is preserved.

## 3. Constraints: database versus application

### Enforced by the database (unique indexes)
- `users.email` is unique.
- `assignments (job, technician)` is unique **where `active` is true**, so the same technician cannot be actively assigned to the same job twice.

### Enforced by the application
- **Schema checks (Mongoose):** required fields, enums, number ranges, and the date and time formats.
- **Overlap rule:** a technician cannot hold two active, non-archived jobs whose windows overlap (`startA < endB && endA > startB`). This needs a query across jobs, so it cannot be a simple index. A per-technician lock makes check and insert one step.
- **Status lifecycle:** only legal transitions are accepted, and completion requires a note and at least one part.
- **Roles and scope:** role checks on each route, and technicians limited to their own jobs.
- **Immutable timeline:** no edit or delete routes, plus model hooks that block updates and deletes of events.
- **Field whitelisting:** clients may set only the job detail fields. Status, archived and similar fields cannot be sent from a request.

## 4. Deliberate denormalisation
- **`jobs.startAt` and `jobs.endAt`:** derived from date, start time and duration. They allow overlap and late checks to be indexed range queries. They are recalculated on every save, so edits must use `save()`, not `findOneAndUpdate`.
- **`jobs.status`:** stored on the job, although it could be rebuilt from events. This keeps list filtering and sorting fast.
- **`jobs.completionNote` and `jobs.completedAt`:** also recorded in the `completed` event, so the job record can be read without scanning events.
- **`events.data`:** stores names (e.g. `technicianName`) and a snapshot of the parts at completion. History therefore stays readable even if a user is renamed later.
- **`jobs.lateDismissedForEndAt`:** keeps alert state on the job itself, avoiding a separate alerts collection.

## 5. What would break first at 100x the data
1. **Text search.** The case-insensitive regex over customer name and address cannot use an index and scans every job. A text index or Atlas Search would be needed.
2. **Offset pagination.** `skip` becomes slow on very deep pages. Cursor-based pagination would replace it.
3. **Technician filters.** The list first loads all of a technician's job ids and then filters with `$in`. A technician with a very large history would make this slow. A direct join or an embedded technician-id field on the job would fix it.
4. **Dashboard aggregations.** The per-technician count uses `$lookup` across all assignments on every dashboard load. These counts would need to be cached or maintained incrementally.
5. **Indexes.** Only single-field indexes exist. Common queries (status plus date, archived plus `endAt`) would need compound indexes.
6. **The in-memory lock.** It protects one server instance only. Multiple instances would need a transaction or a unique "slot" collection.
7. **`events` growth.** The collection grows without limit and is only indexed by job. Archiving old events or partitioning by date would eventually be required.