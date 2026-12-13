# MarketPulse

A MERN sales intelligence application for a fictional ERP vendor serving jewellery businesses. It manages B2B accounts, contacts, leads, website activity, buying intent, campaigns, tasks, notifications, analytics and optional AI assistance. The repository's requirements are in [`docs/project.md`](docs/project.md).

This README documents the implementation found in the repository. Automated results and browser verification are separated under [Verification](#verification) and [Manual verification](#manual-verification).

## Contents

- [Implemented modules](#implemented-modules)
- [Technology and architecture](#technology-and-architecture)
- [Authentication and permissions](#authentication-and-permissions)
- [Data model](#data-model)
- [API reference](#api-reference)
- [Intent scoring](#intent-scoring)
- [Integrations](#integrations)
- [Environment configuration](#environment-configuration)
- [Local setup](#local-setup)
- [Verification](#verification)
- [Manual verification](#manual-verification)
- [Directory structure](#directory-structure)
- [Demo walkthrough](#demo-walkthrough)
- [Known limitations](#known-limitations)

## Implemented modules

- **Authentication and users:** registration creates a `sales_representative`; login issues a JWT; `/api/auth/me` restores identity. Users can edit their profile/password. Admin APIs manage users and roles.
- **Companies:** list, search, filter, sort, paginate, view, create, update and archive companies. Sales representatives see only assigned companies in list/detail reads; a request for another company's detail returns 404. Admins and sales managers retain full read access. Admins and sales managers create/update; only admins archive.
- **Contacts and leads:** validated contact CRUD/search and lead listing/creation/update/status/notes with company and owner scope checks.
- **Activities and intent:** accepted website event types are stored and scored on the server; activity list and account intent report respect representative assignment.
- **Analytics:** dashboard metrics and charts are aggregated from MongoDB with role-scoped results.
- **Campaigns:** create/edit/archive, match target companies, add/remove companies, and campaign analytics. Sales managers read; admins and owning marketing managers write.
- **Tasks:** CRUD and status changes, representative scoping, filters and computed overdue status.
- **Notifications and Socket.IO:** user-scoped inbox/read endpoints, authenticated user rooms, event notifications and a 15-minute due-soon scan.
- **Demo ERP:** static JewelERP pages at `/demo` when enabled; demo tracking uses the shared activity service. The brochure asset is a text placeholder.
- **AI extensions:** company summaries, natural-language search and a sales assistant. Gemini is optional; rule-based fallback is used when the model is unavailable or returns unusable output.

## Technology and architecture

| Area | Implementation |
|---|---|
| Frontend | React 19, JavaScript, React Router 7, Vite 8, Tailwind CSS 4, Recharts, Axios, Socket.IO client |
| Backend | Node.js, Express 5, REST APIs, Mongoose 9 |
| Database | MongoDB |
| Authentication | JWT and bcryptjs |
| Real-time | Socket.IO 4 |
| Tests | Node built-in test runner (`node --test`) |

```mermaid
flowchart LR
  Browser[React and Vite browser] -->|REST plus JWT| API[Express API]
  Browser <-->|Socket.IO JWT handshake| IO[Socket.IO]
  API --> Services[Controllers and services]
  Services --> Mongo[(MongoDB via Mongoose)]
  IO --> Rooms[Private user rooms]
  Services -->|saved notifications| Rooms
  Demo[JewelERP static site] -->|POST /demo/track| API
  Services -->|optional HTTPS request| Gemini[Gemini API]
  Services -->|fallback| Rules[Rule-based responses]
```

Express middleware and mounts are in [`backend/app.js`](backend/app.js); MongoDB, HTTP, Socket.IO and scheduler startup are in [`backend/server.js`](backend/server.js). Routes, controllers, business services, middleware, models and utilities are separated. Frontend guards control navigation; backend middleware and services enforce access.

## Authentication and permissions

Requests use `Authorization: Bearer <token>`. The API resolves the active user from the JWT. Registration rejects a supplied role and creates a representative; admin user creation supports role assignment. Passwords are bcrypt-hashed, excluded from normal selection and removed from user JSON output.

| Capability | Admin | Sales Manager | Sales Representative | Marketing Manager |
|---|---|---|---|---|
| Company list/detail | Yes | Yes | Assigned companies only; other details return 404 | Yes |
| Company create/update | Yes | Yes | No | No |
| Company archive | Yes | No | No | No |
| User administration | Yes | No | No | No |
| Own profile/password | Yes | Yes | Yes | Yes |
| Contact read | Yes | Yes | Assigned accounts | Yes |
| Contact write | Yes | Yes | Assigned accounts | No |
| Lead read/create | Yes | Yes | Assigned scope | No |
| Lead update/status/notes | Yes | Yes | Assigned leads | No |
| Dashboard | Yes | Yes | Scoped | Yes, lead metrics omitted |
| Campaign read | Yes | Yes | No | Own campaigns |
| Campaign write | Yes | No | No | Own campaigns |
| Tasks | Yes | Yes | Own/scope-limited | No |
| Notifications | Own only | Own only | Own only | Own only |
| AI summary/search | Yes | Yes | Assigned scope | Yes |
| AI assistant | Yes | Yes | Assigned scope | No |

Specific write fields and ownership checks are enforced in feature services. Campaign managers are read-only; representatives cannot access campaigns. Demo tracking is a tracking-key route, not a user-authenticated API.

```mermaid
flowchart TD
  Request --> JWT{Valid bearer token and active user?}
  JWT -->|No| E401[401]
  JWT -->|Yes| Role{Route permits role?}
  Role -->|No| E403[403]
  Role -->|Yes| Scope{Resource in user scope?}
  Scope -->|No| ScopeError[403 or 404 per service]
  Scope -->|Yes| Validate[Validate input and protected fields]
  Validate -->|Invalid| E400[400]
  Validate -->|Valid| Handler[Controller and business service]
```

## Data model

The nine schemas are `User`, `Company`, `Contact`, `Lead`, `Activity`, `Campaign`, `CampaignAccount`, `Task` and `Notification`. These are Mongoose references, not relational foreign keys.

```mermaid
erDiagram
  USER ||--o{ LEAD : creates
  USER ||--o{ LEAD : assigned_to
  USER ||--o{ COMPANY : assigned_to
  COMPANY ||--o{ CONTACT : has
  COMPANY ||--o{ LEAD : has
  CONTACT o|--o{ LEAD : optional_contact
  COMPANY ||--o{ ACTIVITY : records
  USER ||--o{ CAMPAIGN : creates
  CAMPAIGN ||--o{ CAMPAIGN_ACCOUNT : includes
  COMPANY ||--o{ CAMPAIGN_ACCOUNT : targeted
  USER ||--o{ CAMPAIGN_ACCOUNT : added_by
  USER ||--o{ TASK : assigned_to
  USER ||--o{ TASK : creates
  COMPANY o|--o{ TASK : optional_company
  LEAD o|--o{ TASK : optional_lead
  USER ||--o{ NOTIFICATION : receives
```

| Schema | Fields and notable constraints |
|---|---|
| User | name, unique lowercase email, bcrypt password, role enum, active flag |
| Company | name, unique sparse website, industry/location, employeeCount, annualRevenue, derived size, status, intentScore, archive flag, optional user assignment |
| Contact | first/last name, email, phone, designation, required company reference |
| Lead | required company, optional contact, seven statuses, value, follow-up, authored notes, optional assignee, creator |
| Activity | required company, unique eventId, event type, page/session/metadata, occurrence time, points |
| Campaign | targeting criteria, dates/status, converted-lead goal, archive flag, creator |
| CampaignAccount | campaign/company/user references; unique campaignId+companyId index |
| Task | title, due date/status, assignee/creator, optional company/lead, completion and due-notice dates |
| Notification | recipient, type/title/message, entity type/id, read state/time |

See schema source and indexes in [`backend/models`](backend/models).

## API reference

Paths below include the `/api` prefix except demo routes. `Authenticated` means any active signed-in role unless narrower access is stated. Exact route middleware is in [`backend/routes`](backend/routes); validation and scope behavior is in the matching controllers/services.

| Method | Path | Access |
|---|---|---|
| GET | `/api/health` | Public |
| POST | `/api/auth/register`, `/api/auth/login` | Public; registration creates representative |
| GET | `/api/auth/me` | Authenticated |
| GET, PATCH | `/api/users/me` | Authenticated |
| PATCH | `/api/users/me/password` | Authenticated |
| GET, POST | `/api/users` | Admin |
| GET, PUT | `/api/users/:id` | Admin |
| PATCH | `/api/users/:id/deactivate` | Admin |
| GET | `/api/companies` | Authenticated; representative sees assigned companies only |
| POST | `/api/companies` | Admin, sales_manager |
| GET | `/api/companies/:id` | Authenticated; representative gets 404 for unassigned company |
| GET | `/api/companies/:id/intent` | Authenticated; assigned scope for representative |
| PUT | `/api/companies/:id` | Admin, sales_manager |
| DELETE | `/api/companies/:id` | Admin; implementation archives |
| GET, POST | `/api/contacts` | Read all roles; create admin, sales_manager, sales_representative |
| GET, PUT, DELETE | `/api/contacts/:id` | Read all roles; write admin, sales_manager, sales_representative |
| GET, POST | `/api/leads` | Admin, sales_manager, sales_representative |
| PUT | `/api/leads/:id`, `/api/leads/:id/status` | Admin, sales_manager, assigned representative |
| POST | `/api/leads/:id/notes` | Admin, sales_manager, assigned representative |
| POST | `/api/activities` | Tracking key |
| GET | `/api/activities` | Authenticated; representative assigned scope |
| GET | `/api/analytics/dashboard` | Authenticated; role-scoped response |
| GET | `/api/campaigns` and `/:id`, `/:id/matches`, `/:id/companies`, `/:id/analytics` | Admin, sales_manager, marketing_manager (marketing scope is own) |
| POST | `/api/campaigns` | Admin, marketing_manager |
| PUT, DELETE | `/api/campaigns/:id` | Admin or owning marketing manager |
| POST, DELETE | `/api/campaigns/:id/companies` and `/:companyId` | Admin or owning marketing manager |
| GET, POST | `/api/tasks` | Admin, sales_manager, sales_representative |
| GET, PUT, DELETE | `/api/tasks/:id` | Admin, sales_manager, sales_representative |
| PATCH | `/api/tasks/:id/status` | Admin, sales_manager, sales_representative |
| GET | `/api/notifications`, `/api/notifications/unread-count` | Authenticated; own only |
| PATCH | `/api/notifications/:id/read`, `/api/notifications/read-all` | Authenticated; own only |
| POST | `/api/ai/company-summary`, `/api/ai/search` | Admin, sales_manager, sales_representative, marketing_manager |
| POST | `/api/ai/assistant` | Admin, sales_manager, sales_representative |
| POST | `/demo/track` | Demo enabled; key applied server-side |

Campaign deletion is soft archive. Lead status values are `new`, `contacted`, `qualified`, `proposal`, `negotiation`, `converted`, and `lost`. Persisted task statuses are `pending`, `in_progress`, `completed`; API results can report computed `overdue`.

## Intent scoring

The authoritative rules are in `backend/services/activityService.js`:

| Activity | Points |
|---|---:|
| `homepage_visit` | 5 |
| `product_page_visit` | 10 |
| `pricing_page_visit` | 20 |
| `brochure_download` | 15 |
| `contact_form_submission` | 30 |
| `repeated_visit` | 10 once per company per UTC day; later such events that day get 0 |

The globally unique `eventId` prevents exact duplicate processing. Company score is recomputed from stored activity points and capped at 100. Size derives from employee count (1–50 small, 51–250 medium, 251+ large); zero or missing count yields no derived size. The specification labels scores 0–39 Low, 40–69 Medium and 70–100 High. No classification field is stored; high-intent notification logic detects crossing 70.

```mermaid
flowchart TD
  Input[Tracking input] --> Validate[Validate company, type, eventId, date]
  Validate --> Duplicate{eventId exists?}
  Duplicate -->|Yes| ReturnDup[Return duplicate]
  Duplicate -->|No| Repeat{Repeated event already scored today UTC?}
  Repeat -->|Yes| Zero[0 points]
  Repeat -->|No| Score[Configured points]
  Zero --> Store[Save activity]
  Score --> Store
  Store --> Sum[Recompute company total]
  Sum --> Cap[Cap at 100 and save]
  Cap --> Cross{Crossed 70 threshold?}
  Cross -->|Yes| Notify[Create high-intent notifications]
  Cross -->|No| Done[Return]
  Notify --> Done
```

## Integrations

### Gemini and fallback

`backend/services/llmService.js` calls Gemini `generateContent` when `GEMINI_API_KEY` is set. The optional `GEMINI_MODEL` selects the model; the default is `gemini-3.5-flash-lite`. HTTP 503 and 429 responses are retried once after a short delay. If the key is missing, the request fails after retry, or model output cannot be parsed, the service uses the rule-based fallback. Responses identify their source as `llm` or `rule-based`, which the UI labels as AI-generated or rule-based. Search results are restricted to supported filters. Summary model input excludes contact email and phone. AI calls are limited to 20 per user per hour.

### JewelERP demo tracking

Set `ENABLE_DEMO_SITE=true` to mount static pages and `/demo/track`. The endpoint accepts companyId, eventType, pageUrl, sessionId and eventId; the server applies `TRACKING_KEY` then calls the shared activity service. The brochure is `demo-site/assets/jewelerp-brochure.txt`, a text placeholder.

```mermaid
sequenceDiagram
  participant Visitor
  participant Site as JewelERP demo site
  participant API as Express demo route
  participant Activity as Activity service
  participant DB as MongoDB
  Visitor->>Site: Open page or submit form
  Site->>API: POST /demo/track with event, company and IDs
  API->>API: Validate allowed fields and event type
  API->>Activity: Apply server tracking key and forward event
  Activity->>DB: Deduplicate eventId and save scored activity
  Activity->>DB: Recompute capped company intent
  API-->>Site: Created or duplicate result
```

### Socket.IO

```mermaid
sequenceDiagram
  participant Browser
  participant Socket as Socket.IO
  participant DB as MongoDB
  participant Service as Notification service
  Browser->>Socket: Connect with auth.token
  Socket->>DB: Verify JWT and active user
  Socket->>Socket: Join user:<id>
  Service->>DB: Save notification
  Service->>Socket: Emit notification:new to recipient room
  Socket-->>Browser: notification:new
```

REST and socket origins use `CORS_ORIGINS`. Notification event types cover high intent, lead assignment/status, task assignment/due-soon and campaign goal reached. Due-soon scan runs every 15 minutes in `server.js`; tests disable its timer.

```mermaid
flowchart LR
  Trigger[Business event] --> Notify[Notification service]
  Notify --> Save[Persist notification]
  Save --> Emit[Emit notification:new]
  Emit --> Room[user:<recipient id>]
  Room --> Client[Authenticated client]
```

## Environment configuration

Copy `backend/.env.example` to `backend/.env` and replace placeholders locally. Never commit real credentials.

| Name | Purpose |
|---|---|
| `PORT` | HTTP port; code defaults to 5000 |
| `MONGO_URI` | MongoDB connection string |
| `JWT_SECRET` | JWT signing secret |
| `JWT_EXPIRES_IN` | Token lifetime |
| `ADMIN_EMAIL`, `ADMIN_PASSWORD` | Admin seed script configuration |
| `TRACKING_KEY` | Tracking authorization key |
| `DEMO_SEED_PASSWORD` | Demo seed script configuration |
| `CORS_ORIGINS` | Comma-separated allowed browser origins |
| `ENABLE_DEMO_SITE` | Mount demo pages/tracking when `true` |
| `GEMINI_API_KEY` | Optional Gemini key |
| `GEMINI_MODEL` | Optional model name; defaults to `gemini-3.5-flash-lite` |

Only variable names are listed here; use the checked-in example for placeholder values and defaults.

## Local setup

Requires Node.js/npm and reachable MongoDB. The server waits for MongoDB before it listens.

```powershell
cd backend
npm ci
Copy-Item .env.example .env
# Edit .env locally: set MONGO_URI and a strong JWT_SECRET
npm run dev
```

In a second terminal:

```powershell
cd frontend
npm ci
npm run dev
```

Vite proxies `/api` and `/socket.io` to `http://localhost:5000`. Open the URL printed by Vite. Public registration creates a representative. Admin-only flows require an admin account; `npm run seed:admin` writes to the configured database and requires `ADMIN_EMAIL` and `ADMIN_PASSWORD`.

Production frontend build: `cd frontend; npm run build`. No production host or cloud deployment is configured in the inspected repository.

## Verification

Automated test/build/lint results are separate from manual checks below.

| Command/check | Observed result |
|---|---|
| `cd backend; npm.cmd test` | 42 passed, 0 failed, 0 skipped, 0 cancelled |
| `cd frontend; npm.cmd run build` | Passed; warning that minified JS chunk exceeds 500 kB |
| `cd frontend; npm.cmd run lint` | Exit 0; 3 React purity warnings in `DashboardPage.jsx` |
| `cd frontend; npm.cmd run dev -- --host 127.0.0.1` | Started at `http://127.0.0.1:5173/`, then stopped |
| Port 5000 precheck | No listener found |
| Backend and MongoDB | Project owner reports backend started and connected to MongoDB on 13 Dec 2026 |
| `npm run live:segment4` | Project owner reports 19/19 passed on 13 Dec 2026 |
| Company assignment scope | Project owner reports Rep A list contained only Rep A's company (`total: 1`) and Rep B company detail returned 404 for Rep A on 13 Dec 2026; automated regression test is in `backend/test/companyManagement.test.js` |

PowerShell blocked `npm.ps1` due to execution policy; commands used `npm.cmd`. No dependencies were installed. Test output includes dotenv's generic injection status, not secret values.

## Manual verification

The following browser scenarios were reported as passed by the project owner on 13 Dec 2026:

- Opened a company's details page, opened the demo site as that company, and browsed Home, Product and Pricing.
- Downloaded the brochure, submitted the contact form, then checked the MarketPulse activity timeline and confirmed the intent score increased.
- Used AI summary and sales assistant; the UI showed the AI-generated badge for a real Gemini call using `gemini-3.5-flash-lite`.
- Used natural-language company search and the assistant as Admin.
- Used the assistant as Rep A and verified company isolation.
- **Socket.IO two-browser notification test was rerun today and reported working.**

These live and browser results were supplied by the project owner and were not independently reproduced in this test run.

## Directory structure

```text
backend/ config, controllers, middleware, models, routes, scripts, services, test, utils
  app.js, server.js
frontend/src/ api, components, context, pages, utils
demo-site/ static JewelERP pages and tracking script
docs/project.md project requirements and segment notes
```

## Demo walkthrough

1. Register a representative and sign in.
2. Review dashboard and companies; admins/sales managers can create accounts and assign reps.
3. Open company details and inspect contacts, leads, activities and intent.
4. Create contacts, progress leads and schedule tasks.
5. As marketing manager, create a campaign and add matching companies; sales managers can inspect campaigns.
6. Optionally enable `/demo`, track supported events, then review notifications.
7. Optionally set Gemini configuration to try summary, search and assistant features.

This walkthrough describes available functionality; it is not a record of manual execution.

## Known limitations

- Docker, CI/CD, deployment and some frontend segments are marked pending in `docs/project.md`; no deployment configuration was found.
- Responsive behavior across viewport sizes remains unverified.
- Lint emitted three purity warnings; bundle build emitted a chunk-size warning.
- Demo brochure is a text placeholder; database seeding was not run.

**Audit score:** 88/100. See [`AUDIT_REPORT.md`](AUDIT_REPORT.md) for category scores, prior score comparison and evidence.
