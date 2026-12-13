
# MarketPulse — Project Context

## 1. Overview
MarketPulse is an AI-assisted B2B sales and marketing intelligence platform inspired by Demandbase.
- Project: Individual B.Tech CSE Cloud Computing project.
- Client scenario: ERP software provider selling to jewellery businesses.
- Goal: Identify interested companies, calculate buying intent and prioritize sales opportunities.
- Priority: Working, tested core application before the Demandbase campus drive (16–18 Dec 2026).
- Core freeze: 13 Dec 2026.
- AI extensions are post-drive work, not part of the core freeze.

## 2. Problem
The business lacks centralized prospect information and cannot reliably identify interested companies or prioritize sales opportunities. MarketPulse centralizes accounts, contacts, leads and website activities, then calculates buying intent.

## 3. Users and Roles
- Admin: User management, role assignment and application-wide access.
- Sales Manager: Manage representatives, assign accounts/leads and monitor sales.
- Sales Representative: Access assigned accounts/leads, update progress and record interactions.
- Marketing Manager: Manage campaigns, audiences and marketing analytics.
- Stored role values: `admin`, `sales_manager`, `sales_representative`, `marketing_manager`.

Backend APIs must enforce role permissions.

## 4. Technology Stack
- Frontend: React, JavaScript, React Router, Tailwind CSS or Bootstrap (final choice to be verified).
- Backend: Node.js, Express.js, REST APIs.
- Database: MongoDB Atlas, Mongoose.
- Authentication: JWT and bcrypt.
- Charts: Recharts or Chart.js (final choice to be verified).
- Real-time notifications: Socket.IO.
- Additional planned technologies: Docker, CI/CD.
- Testing: Postman.
- Version control: Git and GitHub.

Do not introduce dependencies without approval.

## 5. Architecture and Folder Structure
Use the existing repository architecture. Do not reorganize it without approval.

Backend architecture:
- config/
- models/
- controllers/
- routes/
- middleware/
- services/
- utils/
- app.js
- server.js

Frontend architecture: Document the actual existing structure after inspection. Do not invent directories.

Principles:
- Keep business logic in backend services.
- Keep route definitions separate from business logic.
- Validate input on the backend.
- Centralize error handling.
- Use database-backed analytics.
- Keep secrets in environment variables.
- Avoid unnecessary duplication.

## 6. Database Collections

The specification defines nine collections.

| Collection | Purpose and key information |
|---|---|
| Users | User identity, email, hashed password, role and profile. |
| Companies | Name, website, industry, location, employeeCount, revenue, size, status, intentScore and optional assigned sales representative. |
| Contacts | First name, last name, email, phone, designation and required company reference. |
| Leads | Company reference, optional contact reference, assigned representative, creator, status, value, notes and follow-up date. |
| Activities | Company/visitor reference, event type, page, timestamp, sessionId, eventId and metadata. |
| Campaigns | Name, description, target criteria, dates, status and creator reference. |
| CampaignAccounts | Campaign reference and associated company references. |
| Tasks | Assigned user, company/lead references, due date and task status. |
| Notifications | Recipient, notification event/content and read status. |

Use existing Mongoose schemas as the source of truth for implemented fields. Verify exact field names, validation, indexes and references before modifying schemas.

Relationships:
- One company can have multiple contacts.
- A company may be assigned to one active sales representative.
- Leads reference companies and may reference contacts; lead assignment and creation are tied to authenticated users.
- Activities are associated with companies or visitor identities.
- CampaignAccounts connects campaigns and companies.
- Tasks can reference users, companies or leads.
- Notifications are associated with users.

## 7. Intent Scoring Rules

Base activity scores:
- Homepage visit: +5
- Product page visit: +10
- Pricing page visit: +20
- Brochure download: +15
- Contact form submission: +30
- Repeated visit: +10

Classification:
- 0–39: Low Intent
- 40–69: Medium Intent
- 70–100: High Intent

Implementation decisions already made:
- Company size is derived from employeeCount:
  - 1–50: Small
  - 51–250: Medium
  - 251+: Large
- Final score = min(100, raw score).
- Repeated-visit +10 is counted once per company per day.
- eventId prevents exact duplicate event processing.
- Scoring is calculated on the backend.
- Do not silently change these rules.

## 8. Decisions and Reasons

| Decision | Reason |
|---|---|
| Backend-first development | Verify business logic before frontend integration. |
| Module-by-module implementation | Reduce integration risk and agent usage. |
| Backend-driven scoring | Maintain one authoritative score. |
| Score capped at 100 | Follow specification's normalization requirement. |
| Daily repeated-visit bonus | Avoid repeatedly rewarding the same daily behaviour. |
| eventId deduplication | Prevent duplicate event processing. |
| Employee-count-derived size | Avoid inconsistent manually entered classifications. |
| Company assignment uses `Company.assignedTo` | Scope representative contact access and validate representative lead creation. |
| Lead statuses are `new`, `contacted`, `qualified`, `proposal`, `negotiation`, `converted`, and `lost` (default `new`) | Adopted lifecycle stages (expanded from 5 to 7 in Segment 7A). |
| Campaigns, tasks, notifications and Socket.IO implemented after the core deadline; AI extensions deferred | Protect the pre-drive core deadline. |
| Minimal agent prompts | Preserve limited Antigravity usage. |

## 9. Segment Status

| Segment | Status |
|---|---|
| 0 — Backend setup | Implemented; Atlas connection pending IP whitelist |
| 1A — Core authentication | Implemented; 6 automated checks passing |
| 1B — User management and profile | Implemented; 8 backend tests passing |
| 2 — Company management | Implemented; 4 automated checks passing |
| 3 — Activities and intent scoring | Implemented; 14 backend tests passing |
| 4 — Contacts and leads | Implemented; 6 audit checks passing |
| 5 — Dashboard analytics | Pending |
| 6A — Frontend foundation and authentication | Implemented with layout and Companies page (Segment 5A); lint and build passing |
| 6B — Dashboard frontend | Implemented; lint and build passing |
| 6C — Activity and intent frontend | Pending |
| 6D — Contacts and leads frontend | Implemented; lint and build passing |
| 7A — Docker | Pending |
| 7B — CI/CD | Pending |
| 7C — Deployment | Pending |
| Post-drive — Campaigns | Implemented (backend + frontend + dashboard integration); backend tests, lint and build passing |
| Post-drive — Tasks | Implemented (backend + frontend); backend tests, lint and build passing |
| Post-drive — Notifications and Socket.IO | Implemented; backend tests passing, browser verification pending |
| Demo website and activity tracking | Implemented; backend tests passing |
| Post-drive — AI extensions | Implemented; backend tests, lint and build passing |

## Segment 4

| Method | Path | Who can call |
|---|---|---|
| GET | `/api/contacts` | Admin, sales_manager, sales_representative, marketing_manager |
| POST | `/api/contacts` | Admin, sales_manager, sales_representative |
| GET | `/api/leads` | Admin, sales_manager, sales_representative |
| POST | `/api/leads` | Admin, sales_manager, sales_representative |
| PUT | `/api/leads/:id` | Admin, sales_manager, assigned sales_representative |
| PUT | `/api/leads/:id/status` | Admin, sales_manager, assigned sales_representative |
| POST | `/api/leads/:id/notes` | Admin, sales_manager, assigned sales_representative |

- Reps can access only companies assigned to `Company.assignedTo` and only their assigned leads.
- Reps cannot create leads/contacts for unassigned companies or change lead owner, creator, or company.
- Admin and sales_manager can access all contacts and leads.
- Marketing_manager may list contacts but cannot create contacts or access leads.
- Lead statuses: `new` (default), `contacted`, `qualified`, `proposal`, `negotiation`, `converted`, `lost`.
- Run `cd backend && npm run live:segment4:setup`, paste its PowerShell variables, then run `npm run live:segment4`.

## Analytics

| Method | Path | Access |
|---|---|---|
| GET | `/api/analytics/dashboard` | All authenticated roles |

- Admin and sales_manager receive all non-archived company, contact, and lead analytics.
- Sales representatives receive only assigned-company, assigned-contact, and assigned-lead data.
- Marketing managers receive company, contact, industry, and high-intent data; lead metrics and lead charts are omitted.
- `metrics` contains company, contact, lead, intent, pipeline, conversion, and campaign totals.
- `charts` contains status, industry, monthly generation, high-intent company, sales-rep performance, and campaign performance arrays.
- Lead status chart zero-fills all seven statuses accepted by the Lead model.
- Archived companies are excluded. Campaign metrics and performance arrays are populated from non-archived campaigns in role scope (omitted for `sales_representative`).

## Campaigns (Segment 8A)
| Method | Path | Access |
|---|---|---|
| GET / POST | `/api/campaigns` | Read: `admin`, `sales_manager`, `marketing_manager` (own); Create: `admin`, `marketing_manager` |
| GET / PUT / DELETE | `/api/campaigns/:id` | Read: `admin`, `sales_manager`, `marketing_manager` (own); Edit/Archive: `admin`, `marketing_manager` (own) |
| GET | `/api/campaigns/:id/matches` | `admin`, `sales_manager`, `marketing_manager` (own); paginated matches + `alreadyAdded` |
| GET / POST / DELETE | `/api/campaigns/:id/companies` (`/:companyId` for DELETE) | Read: `admin`, `sales_manager`, `marketing_manager` (own); Add/Remove: `admin`, `marketing_manager` (own) |
| GET | `/api/campaigns/:id/analytics` | `admin`, `sales_manager`, `marketing_manager` (own) |

- Roles & safety: `sales_representative` gets `403` on all campaign endpoints; `sales_manager` is read-only; `createdBy`, `isArchived`, `_id`, and timestamps are rejected (`400`) on writes; `DELETE /api/campaigns/:id` soft-archives (`isArchived: true`); adding companies to `completed` or archived campaigns returns `409`; `POST .../companies` is idempotent (`added`, `skipped`).
- Analytics: `totalTargetedCompanies` (`CampaignAccount`), `totalContactsTargeted` (contacts at targeted companies), `enquiries` (`contact_form_submission` activities between `startDate` and `min(endDate end-of-day UTC, now)`), `convertedLeads` (`converted` leads at targeted companies), `conversionRate` (% of distinct targeted companies with >= 1 converted lead, `0` when none targeted).
- Dashboard integration: `metrics.activeCampaigns` and `charts.campaignPerformance` (up to 6 newest non-archived in-scope campaigns) included for `admin`, `sales_manager`, and `marketing_manager`; omitted for `sales_representative`.

## Tasks
| Method | Path | Access |
|---|---|---|
| GET / POST | `/api/tasks` | `admin`, `sales_manager`, `sales_representative` (own tasks; `marketing_manager` gets `403`) |
| GET / PUT / DELETE | `/api/tasks/:id` | `admin`, `sales_manager`, `sales_representative` (own tasks) |
| PATCH | `/api/tasks/:id/status` | `admin`, `sales_manager`, `sales_representative` (own tasks) |

- Model & status: `title`, `dueDate`, `assignedTo` (active `sales_representative`), server-set `createdBy`, optional `description`, `companyId`, `leadId`, and `completedAt`; stored `status` is `pending | in_progress | completed`, computed API `status` is `overdue` when `pending`/`in_progress` and `dueDate` is in the past; `GET /api/tasks` filters by `status` (including `overdue`), `assignedTo` (managers), `companyId`, `leadId`, paginated and sorted by `dueDate`.
- Scoping & UI: reps can create/manage tasks only for themselves and assigned companies/leads; protected/unknown fields return `400`; `/tasks` provides status tabs, quick status/complete actions, and prefill links from Company Details and Leads.

## Notifications and real-time
- Authenticated endpoints: `GET /api/notifications` (newest-first pagination; optional `unread=true`), `GET /api/notifications/unread-count`, `PATCH /api/notifications/:id/read`, and `PATCH /api/notifications/read-all`. Every query is scoped to the authenticated user; foreign notification IDs return `404`.
- Events: company intent crossing 70, lead assignment/status changes, task assignment/due within 24 hours, and an active campaign reaching its converted-lead goal.
- Recipients: assigned representatives for company/lead/task events, active sales managers for high-intent company events, and the campaign creator for campaign goals. The actor is not notified for their own lead/task assignments or lead status changes.
- Socket.IO authenticates the JWT from handshake `auth.token` using REST token verification and active-user checks. Each authenticated socket joins only `user:<id>`; saved notifications emit as `notification:new` to that room.
- The task due-soon scan runs every 15 minutes from `server.js`, marks each successful notification, and is disabled in tests. No new environment variable is required; socket CORS uses `CORS_ORIGINS`.

## Segment 7A (Backend Gaps)
- Contacts: added `GET /api/contacts/:id`, `PUT /api/contacts/:id` (`firstName`, `lastName`, `email`, `phone`, `designation` only), `DELETE /api/contacts/:id` (`409` if referenced by a lead), and `search` query on `GET /api/contacts`; reps are scoped to assigned companies and `marketing_manager` is read-only.
- Activities & intent: `GET /api/activities` and `GET /api/companies/:id/intent` enforce assigned-company scoping (`403`) for `sales_representative`.
- Lead statuses: added `proposal` and `negotiation` (7 stages total).
- CORS: `CORS_ORIGINS` env var (comma-separated, defaults to `http://localhost:5173`).

## Demo website
- JewelERP pages are served from `/demo` only when `ENABLE_DEMO_SITE=true` (default off); the brochure is a text placeholder.
- `POST /demo/track` accepts company, event, page URL, session and event IDs, then calls the shared activity service with the tracking key applied server-side.
- Enable in `backend/.env` and start the backend; tracked visits use the existing event types, deduplication and scoring rules.

## AI features
- `POST /api/ai/company-summary` and `/api/ai/search` allow authenticated admin, sales manager, sales representative and marketing manager users; `/api/ai/assistant` allows the first three roles.
- Representatives are restricted to assigned companies; AI requests are limited to 20 per user per hour, and contact emails/phone numbers are excluded from model input.
- Set `GEMINI_API_KEY` optionally and `LLM_MODEL` to select a Gemini model; unavailable or failed model calls use rule-based responses. Run backend tests and frontend lint/build to verify.

## 10. Working Rules
- Understand before implementing.
- Follow existing architecture and conventions.
- Never invent endpoints, requirements or libraries.
- Inspect relevant files before editing.
- Make minimal, scoped changes.
- Test before claiming completion.
- Update README.md with verified facts after every segment.
- The student must understand and be able to explain every major implementation decision.
