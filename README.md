# MarketPulse

**Build. Analyze. Prioritize. Convert.**

MarketPulse is a B2B sales and marketing intelligence platform built on the MERN stack and inspired by Demandbase. It helps a sales team see which prospect companies are interested in their product, score that interest from tracked website activity, and prioritize who to contact first.

> **Documentation policy:** this README documents only implemented and verified functionality. Planned work is listed under [Roadmap](#roadmap) and is never described as done. Items marked `VERIFY` must be checked against the code before this README is committed.

---

## Table of Contents

1. [Project Overview](#project-overview)
2. [Development Status](#development-status)
3. [Tech Stack](#tech-stack)
4. [Architecture](#architecture)
5. [Prerequisites](#prerequisites)
6. [Installation](#installation)
7. [Environment Variables](#environment-variables)
8. [Running the Application](#running-the-application)
9. [User Roles](#user-roles)
10. [API Reference](#api-reference)
11. [Database Overview](#database-overview)
12. [Intent Scoring Engine](#intent-scoring-engine)
13. [Testing](#testing)
14. [Security](#security)
15. [Development Workflow](#development-workflow)
16. [Roadmap](#roadmap)
17. [Author](#author)

---

## Project Overview

### Problem

A company selling ERP software to jewellery businesses has no central record of its prospects, cannot tell which companies are interested, and cannot prioritize its sales leads.

### Solution

MarketPulse provides one platform to:

- Keep a central database of prospect companies and their contacts.
- Track leads through a sales pipeline.
- Record website visitor activity from a demo website.
- Calculate a buying-intent score for every company on the backend.
- Show managers analytics built from real database records.

### Scope

This is an educational implementation of the core ideas behind account-based marketing platforms. It is not a copy of the commercial Demandbase product.

---

## Development Status

| Segment | Status |
|---|---|
| 0 - Backend setup | Implemented; Atlas connection done IP whitelist |
| 1A - Core authentication | Implemented; 7 automated checks passing |
| 1B - User management and profile | Implemented; 8 backend tests passing |
| 2 - Company management | Implemented; 4 automated checks passing |
| 3 - Activities and intent scoring | Implemented; 14 backend tests passing |
| 4 - Contacts and leads | Implemented; 6 audit checks passing |
| 5 - Dashboard analytics | Implemented; automated analytics tests passing |
| 6 - Frontend | Blue Obsidian dashboard and application UI implemented across auth, shell, analytics, companies, contacts, leads, activities, users and profile; lint and build passing (browser/live verification pending) |
| Profile and user management frontend | Implemented; lint and build passing |
| 7 - Docker, CI/CD and deployment | Pending |
| Campaigns | Implemented (backend + `/campaigns`, `/campaigns/:id`, and dashboard `activeCampaigns` / `campaignPerformance` UI); backend tests, lint and build passing (browser verification pending) |
| Tasks | Implemented (backend `/api/tasks` + `/tasks` UI with quick-add links on Company Details and Leads); backend tests, lint and build passing (browser verification pending) |
| Notifications and Socket.IO | Implemented; backend tests passing, browser verification pending |
| Demo website and activity tracking | Implemented; backend route checks passing, browser verification pending |
| AI extensions | Implemented; backend tests, lint and build passing (browser verification pending) |

Core freeze date: **13 December 2026**.

For the detailed segment table and design decisions, see [`docs/project.md`](docs/project.md).

---

## Tech Stack

| Layer | Technology |
|---|---|
| Frontend | React, JavaScript, Vite, React Router, Tailwind CSS, Axios, Socket.IO client |
| Backend | Node.js, Express.js, REST APIs, Socket.IO |
| Database | MongoDB Atlas, Mongoose |
| Authentication | JWT, bcrypt |
| Testing | Postman |
| Version control | Git, GitHub |
| Planned | Docker, CI/CD |

---

## Architecture

### Backend structure

```
backend/
├── config/        # database connection and configuration
├── models/        # Mongoose schemas
├── controllers/   # request handlers
├── routes/        # route definitions
├── middleware/    # auth, role checks, error handling
├── services/      # business logic
├── utils/         # helpers
├── app.js         # Express app setup
└── server.js      # server entry point
```

### Frontend structure

```
frontend/
├── .env.example   # optional VITE_API_BASE_URL override
├── vite.config.js # Vite + Tailwind CSS + /api and websocket proxies to localhost:5000
└── src/
    ├── api/       # Axios client, auth, notification, campaign, company, contact, lead, task, and user API modules
    ├── components/# Layout, NotificationBell, ProtectedRoute, toast, and reusable UI primitives
    ├── context/   # AuthContext, NotificationsProvider, and providers
    ├── pages/     # Dashboard, Companies, Contacts, Leads, Campaigns, Tasks, Notifications, Activities, Users, Profile, Login
    └── utils/     # localStorage auth helpers, lead statuses, and role guards
```

### Principles

- Route definitions are kept separate from business logic.
- All input is validated on the backend.
- Authorization is enforced by the backend, never only by the frontend.
- Errors are handled in one central place.
- Secrets live in environment variables and are never committed.
- Dashboard data comes from the database, never from hardcoded values.

---

## Prerequisites

- Node.js `VERIFY: version`
- npm
- A MongoDB Atlas cluster (the free M0 tier is enough) or a local MongoDB installation
- Git
- Postman (for API testing)

---

## Installation

```bash
git clone https://github.com/drishikaa09/marketpulse.git
cd marketpulse/backend
npm install
```

`VERIFY: repository URL and backend folder name.`

---

## Environment Variables

Copy the example file and fill in your own values:

```bash
cp .env.example .env
```

| Variable | Purpose |
|---|---|
| `PORT` | Port the server listens on |
| `MONGO_URI` | MongoDB Atlas connection string |
| `JWT_SECRET` | Secret used to sign and verify JWTs; provide at least 32 characters |
| `JWT_EXPIRES_IN` | JWT lifetime accepted by `jsonwebtoken` (defaults to `1d`) |
| `ADMIN_EMAIL` | Email used by `npm run seed:admin` when no admin exists |
| `ADMIN_PASSWORD` | Password used by `npm run seed:admin` when no admin exists |
| `TRACKING_KEY` | Shared secret required by the activity tracking endpoint |
| `DEMO_SEED_PASSWORD` | Password used only for demo users created by `npm run seed:demo`; never stored or printed by the script |
| `CORS_ORIGINS` | Comma-separated allowed browser origins for CORS (defaults to `http://localhost:5173`) |
| `ENABLE_DEMO_SITE` | Serve the JewelERP demo and enable tracking routes (defaults to `false`) |
| `GEMINI_API_KEY` | Optional key for Gemini AI features; omitted or failed calls use rule-based responses |
| `LLM_MODEL` | Optional Gemini model name (defaults to `gemini-3.8-flash`) |

| `VITE_API_BASE_URL` | Optional frontend override for API base URL (defaults to `/api` via Vite proxy) |
| `VITE_DEMO_SITE_URL` | Optional demo-site base URL opened from Company Details (defaults to `http://localhost:5000/demo`) |

Live Segment 4 check inputs (set only when running `npm run live:segment4`): `BASE_URL`, `REP_A_TOKEN`, `REP_B_TOKEN`, `REP_B_USER_ID`, `ADMIN_TOKEN`, `MANAGER_TOKEN`, `MARKETING_TOKEN`, `REP_A_COMPANY_ID`, `REP_B_COMPANY_ID`, `REP_A_LEAD_ID`, `REP_B_LEAD_ID`. These values are supplied by the caller and are never committed.

**Never commit `.env`.** Only `.env.example`, with placeholder values, belongs in Git.

To create the initial admin account, configure `ADMIN_EMAIL` and `ADMIN_PASSWORD` in `backend/.env`, then run `npm run seed:admin` from `backend/`. It does nothing if an admin already exists and never logs the password.

---

## Running the Application

```bash
# from the backend folder
npm run dev     # development (nodemon server.js)
npm start       # production (node server.js)

# from the frontend folder
npm run dev     # development server (proxies /api to http://localhost:5000)
npm run lint    # run oxlint
npm run build   # production build
```

---

## User Roles

| Role | Purpose |
|---|---|
| Admin (`admin`) | Manages users and roles; full access |
| Sales Manager (`sales_manager`) | Oversees representatives, assigns companies and leads, monitors sales |
| Sales Representative (`sales_representative`) | Works assigned companies and leads, updates progress |
| Marketing Manager (`marketing_manager`) | Manages campaigns and marketing analytics |

Role checks are enforced in backend middleware.

---

## API Reference

All protected endpoints require a valid JWT in the `Authorization: Bearer <token>` header.

Endpoint access and validation below are covered by automated backend tests.

### Health

| Method | Endpoint | Description | Access |
|---|---|---|---|
| GET | `/api/health` | Check API status | Public |

### Authentication

| Method | Endpoint | Description | Access | Status codes |
|---|---|---|---|---|
| POST | `/api/auth/register` | Register a user with the `sales_representative` role and receive a token | Public | 201, 400, 409 |
| POST | `/api/auth/login` | Log in and receive a token | Public | 200, 400, 401 |
| GET | `/api/auth/me` | Return the authenticated user | Any authenticated user | 200, 401 |

Registration does not accept a role assignment; protected user-management and profile endpoints are listed below.

### Users

| Method | Endpoint | Description | Access | Status codes |
|---|---|---|---|---|
| GET | `/api/users` | List users (`page` and `limit`; default 1 and 20, maximum limit 100) | Admin | 200, 400, 401, 403 |
| GET | `/api/users/me` | Get current user's profile | Any authenticated user | 200, 401 |
| PATCH | `/api/users/me` | Update own name only | Any authenticated user | 200, 400, 401 |
| PATCH | `/api/users/me/password` | Change password using current and new passwords | Any authenticated user | 200, 400, 401 |
| POST | `/api/users` | Create a user | Admin | 201, 400, 401, 403, 409 |
| GET | `/api/users/:id` | Get a user by ID | Admin | 200, 400, 401, 403, 404 |
| PUT | `/api/users/:id` | Update name, email, role, or active status | Admin | 200, 400, 401, 403, 404, 409 |
| PATCH | `/api/users/:id/deactivate` | Deactivate a user; accounts are not deleted | Admin | 200, 400, 401, 403, 404 |

Admins cannot demote or deactivate themselves or the last active admin. Passwords and password hashes are never included in user responses. Logout is client-side: discard the JWT; there is no server-side logout or token revocation endpoint.

### Activities and intent

| Method | Endpoint | Description | Access | Status codes |
|---|---|---|---|---|
| POST | `/api/activities` | Record an activity using `x-tracking-key` | Tracking key required; no JWT | 201, 200 duplicate, 400, 401, 404 |
| GET | `/api/activities` | List activities with optional company/event filters and pagination (reps scoped to assigned companies) | Any authenticated user (rep-scoped) | 200, 400, 401, 403 |
| GET | `/api/companies/:id/intent` | Get intent score, classification, and event-type breakdown (reps scoped to assigned companies) | Any authenticated user (rep-scoped) | 200, 400, 401, 403, 404 |
| GET | `/demo/` | Serve the JewelERP demonstration website and brochure | Public when `ENABLE_DEMO_SITE=true` | 200, 404 |
| POST | `/demo/track` | Record demo activity through the shared activity service with server-side tracking key | Public when enabled; key applied server-side | 201, 200 duplicate, 400, 401, 404 |

`GET /api/activities` defaults to page `1` and limit `10`; the maximum limit is `100`. Set `TRACKING_KEY` in `backend/.env`; never send activity `points` from a client. New events recompute the company's score from stored activity points and cap it at `100`. A company earns `repeated_visit` points only once per UTC calendar day; later same-day visits are stored with `0` points. Repeated event IDs return `200` with `duplicate: true`.

### Companies

| Method | Endpoint | Description | Access | Status codes |
|---|---|---|---|---|
| GET | `/api/companies` | List companies with pagination, search, filters, sorting, and archive control | Any authenticated user | 200, 400, 401 |
| POST | `/api/companies` | Create a company (`size` derived from `employeeCount`) | Admin, Sales Manager | 201, 400, 401, 403, 404, 409 |
| GET | `/api/companies/:id` | Get one company by ID | Any authenticated user | 200, 400, 401, 404 |
| PUT | `/api/companies/:id` | Update allowed company fields (`size` recomputed when `employeeCount` changes) | Admin, Sales Manager | 200, 400, 401, 403, 404, 409 |
| DELETE | `/api/companies/:id` | Archive a company (`isArchived: true`; no hard delete) | Admin | 200, 400, 401, 403, 404 |

`GET /api/companies` query parameters:
- `page` (default `1`), `limit` (default `10`, max `100`): returns `data`, `page`, `limit`, `total`, and `totalPages`.
- `search`: case-insensitive, regex-escaped match on `name`.
- `industry`, `location`, `size` (`small`, `medium`, `large`), `status` (`prospect`, `customer`, `inactive`): field filters.
- `sortBy` (`name`, `intentScore`, `annualRevenue`, `createdAt`; default `createdAt`) and `order` (`asc`, `desc`; default `desc`).
- `includeArchived`: set to `true` to include archived companies (excluded by default).
- `minIntentScore`: optional integer from `0` to `100`; returns companies at or above the score.

Allowed write fields are `name` (required on create), `website` (lowercased, unique when present), `industry`, `location`, `employeeCount` (integer >= 0), `annualRevenue` (number >= 0), `status` (`prospect`, `customer`, `inactive`; default `prospect`), and optional `assignedTo` (an active `sales_representative` user ID, or `null` to unassign). Clients cannot set `size`, `intentScore`, or `isArchived` directly.

### Demo site and AI endpoints

| Method | Endpoint | Description | Access |
|---|---|---|---|
| POST | `/api/ai/company-summary` | Summarize a company's activity, score breakdown, contacts and leads | Authenticated admin, sales_manager, sales_representative, marketing_manager (reps assigned-company scoped) |
| POST | `/api/ai/assistant` | Answer questions from in-scope companies and follow-ups | Authenticated admin, sales_manager, sales_representative |
| POST | `/api/ai/search` | Return companies using validated interpreted filters | Authenticated admin, sales_manager, sales_representative, marketing_manager (reps assigned-company scoped) |

Enable the site by setting `ENABLE_DEMO_SITE=true` in `backend/.env`, start the backend and open `/demo/`. AI endpoints allow 20 requests per user per hour. Set `GEMINI_API_KEY` optionally; missing keys or failed calls use rule-based responses. The model receives no contact email or phone values.

### Contacts

| Method | Endpoint | Description | Access | Status codes |
|---|---|---|---|---|
| GET | `/api/contacts` | List contacts; optionally filter by `companyId` and `search` (`firstName`, `lastName`, `email`) | Any authenticated user | 200, 400, 401, 403 |
| GET | `/api/contacts/:id` | Get one contact by ID | Any authenticated user (rep-scoped) | 200, 400, 401, 403, 404 |
| POST | `/api/contacts` | Create a contact for an existing company | Admin, Sales Manager, Sales Representative | 201, 400, 401, 403, 404 |
| PUT | `/api/contacts/:id` | Update `firstName`, `lastName`, `email`, `phone`, or `designation` (`companyId` protected) | Admin, Sales Manager, Sales Representative (rep-scoped) | 200, 400, 401, 403, 404 |
| DELETE | `/api/contacts/:id` | Delete a contact (`409` if referenced by a lead) | Admin, Sales Manager, Sales Representative (rep-scoped) | 200, 400, 401, 403, 404, 409 |

Sales representatives can list, view, create, edit, and delete contacts only for companies assigned to them. Marketing managers have read-only access to contacts. Contact fields are `firstName`, `lastName`, `email`, optional `phone` and `designation`, and required `companyId`.

### Leads

| Method | Endpoint | Description | Access | Status codes |
|---|---|---|---|---|
| GET | `/api/leads` | List leads; filters: `companyId`, `status`, `assignedTo` | Admin, Sales Manager, Sales Representative | 200, 400, 401, 403 |
| POST | `/api/leads` | Create a lead for an existing company and optional same-company contact | Admin, Sales Manager, Sales Representative | 201, 400, 401, 403, 404 |
| PUT | `/api/leads/:id` | Update contact, status, value, or follow-up date (`assignedTo`, `companyId`, and `createdBy` are protected) | Admin, Sales Manager, assigned Sales Representative | 200, 400, 401, 403, 404 |
| PUT | `/api/leads/:id/status` | Update lead status | Admin, Sales Manager, assigned Sales Representative | 200, 400, 401, 403, 404 |
| POST | `/api/leads/:id/notes` | Append a note attributed to the authenticated user | Admin, Sales Manager, assigned Sales Representative | 201, 400, 401, 403, 404 |

Lead statuses are `new` (default), `contacted`, `qualified`, `proposal`, `negotiation`, `converted`, and `lost`. Sales representatives may only view and manage their assigned leads; they are automatically assigned leads they create and cannot change ownership. Admins and Sales Managers may assign leads to active Sales Representatives. Lead `createdBy` and note authors are derived from the authenticated user.
Lead updates cannot change `companyId`, `assignedTo`, or `createdBy`. Admins and Sales Managers may assign an active Sales Representative when creating a lead; representatives are automatically assigned leads they create.

### Analytics

| Method | Endpoint | Description | Access |
|---|---|---|---|
| GET | `/api/analytics/dashboard` | Role-scoped dashboard metrics and chart data (includes `activeCampaigns` and `campaignPerformance` for admin, sales_manager, and marketing_manager) | Any authenticated role |

### Campaigns

| Method | Endpoint | Description | Access | Status codes |
|---|---|---|---|---|
| GET | `/api/campaigns` | List campaigns (`status`, `search`, `includeArchived`, `page`, `limit`) | Admin, Sales Manager, Marketing Manager (own) | 200, 400, 401, 403 |
| POST | `/api/campaigns` | Create a campaign (`draft`\|`active`\|`completed`, `createdBy` server-set) | Admin, Marketing Manager | 201, 400, 401, 403 |
| GET | `/api/campaigns/:id` | Get one campaign | Admin, Sales Manager, Marketing Manager (own) | 200, 400, 401, 403, 404 |
| PUT | `/api/campaigns/:id` | Update whitelisted campaign fields | Admin, Marketing Manager (own) | 200, 400, 401, 403, 404 |
| DELETE | `/api/campaigns/:id` | Archive a campaign (`isArchived: true`) | Admin, Marketing Manager (own) | 200, 400, 401, 403, 404 |
| GET | `/api/campaigns/:id/matches` | List matching non-archived companies with `alreadyAdded` flag | Admin, Sales Manager, Marketing Manager (own) | 200, 400, 401, 403, 404 |
| GET | `/api/campaigns/:id/companies` | List targeted companies in a campaign (paginated) | Admin, Sales Manager, Marketing Manager (own) | 200, 400, 401, 403, 404 |
| POST | `/api/campaigns/:id/companies` | Add `companyIds` or `addAllMatches: true` idempotently (`added`, `skipped`) | Admin, Marketing Manager (own) | 200, 400, 401, 403, 404, 409 |
| DELETE | `/api/campaigns/:id/companies/:companyId` | Remove a company from a campaign | Admin, Marketing Manager (own) | 200, 400, 401, 403, 404 |
| GET | `/api/campaigns/:id/analytics` | Aggregation metrics (`totalTargetedCompanies`, `totalContactsTargeted`, `enquiries`, `convertedLeads`, `conversionRate`) | Admin, Sales Manager, Marketing Manager (own) | 200, 400, 401, 403, 404 |

### Tasks

| Method | Endpoint | Description | Access | Status codes |
|---|---|---|---|---|
| GET | `/api/tasks` | List tasks (`status=pending\|in_progress\|completed\|overdue`, `assignedTo`, `companyId`, `leadId`, `page`, `limit`; sorted by `dueDate`) | Admin, Sales Manager, Sales Representative (own) | 200, 400, 401, 403 |
| POST | `/api/tasks` | Create a task (`createdBy` server-set; `assignedTo` must be an active `sales_representative`) | Admin, Sales Manager, Sales Representative (self + assigned company/lead) | 201, 400, 401, 403, 404 |
| GET | `/api/tasks/:id` | Get one task by ID | Admin, Sales Manager, Sales Representative (own) | 200, 400, 401, 403, 404 |
| PUT | `/api/tasks/:id` | Update whitelisted task fields (`createdBy` protected) | Admin, Sales Manager, Sales Representative (own) | 200, 400, 401, 403, 404 |
| PATCH | `/api/tasks/:id/status` | Update stored status (`pending`, `in_progress`, `completed`; manages `completedAt`) | Admin, Sales Manager, Sales Representative (own) | 200, 400, 401, 403, 404 |
| DELETE | `/api/tasks/:id` | Delete a task | Admin, Sales Manager, Sales Representative (own) | 200, 400, 401, 403, 404 |

Tasks return a computed `status` of `overdue` when `pending` or `in_progress` with `dueDate` in the past. Marketing managers receive `403` on all task endpoints.

### Notifications

| Method | Endpoint | Description | Access | Status codes |
|---|---|---|---|---|
| GET | `/api/notifications` | List the authenticated user's notifications, newest first (`page`, `limit`, optional `unread=true`) | Any authenticated user | 200, 400, 401 |
| GET | `/api/notifications/unread-count` | Get own unread notification count | Any authenticated user | 200, 401 |
| PATCH | `/api/notifications/:id/read` | Mark own notification read; foreign IDs return 404 | Any authenticated user | 200, 400, 401, 404 |
| PATCH | `/api/notifications/read-all` | Mark all own notifications read | Any authenticated user | 200, 401 |

Events include high-intent company threshold crossings, lead/task assignments, lead status changes, tasks due within 24 hours, and active campaign conversion goals. Socket.IO authenticates the JWT sent in handshake `auth.token` and emits `notification:new` only to the recipient's `user:<id>` room. `CORS_ORIGINS` controls socket CORS; no new environment variable is required. The frontend shows the latest five in the header and polls unread count every 60 seconds while disconnected.

---

## Database Overview

The design defines nine collections. Users, Companies, Contacts, Leads, Activities, Campaigns, CampaignAccounts, Tasks, and Notifications have Mongoose schemas.

| Collection | Purpose |
|---|---|
| Users | Application users, roles and hashed passwords |
| Companies | Prospect companies with industry, location, size, status and intent score |
| Contacts | People who work at the companies |
| Leads | Sales opportunities linked to a company and contact |
| Activities | Website activity events used for scoring |
| Campaigns | Marketing campaigns |
| CampaignAccounts | Companies attached to campaigns |
| Tasks | Follow-up tasks |
| Notifications | User notifications |

**Relationships**

- One company has many contacts.
- A company may be assigned to one sales representative.
- A lead references a company, may reference a contact, and may be assigned to a sales representative.
- Activities belong to a company or visitor identity.
- CampaignAccounts links campaigns and companies.
- Notifications belong to users.

An ER diagram will be added at `docs/er-diagram.md`.

---

## Intent Scoring Engine

Intent is calculated on the backend from recorded activities. The score is recomputed from all stored activity points after each new event and capped at `100`.

| Activity | Score |
|---|---|
| Homepage visit | +5 |
| Product page visit | +10 |
| Pricing page visit | +20 |
| Brochure download | +15 |
| Contact form submission | +30 |
| Repeated visit | +10 |

| Score | Classification |
|---|---|
| 0 - 39 | Low intent |
| 40 - 69 | Medium intent |
| 70 - 100 | High intent |

**Design decisions**

- The final score is `min(100, raw score)`.
- The repeated-visit bonus is counted once per company per UTC calendar day; later same-day repeated visits are stored with zero points.
- An `eventId` on each activity blocks exact duplicate events from being counted twice.
- Company size is derived from employee count: 1-50 Small, 51-250 Medium, 251+ Large.

---

## Testing

- Run backend authentication, user-management, company, activity, contacts, leads, task, campaign, and notification checks from `backend/` with `npm test` (`node --test`).
- Run the live Segment 4 HTTP check from `backend/` with `npm run live:segment4` after setting the live-check inputs listed above.
- Create the live Segment 4 fixtures and print the PowerShell variables with `npm run live:segment4:setup`, then run `npm run live:segment4`.
- Run frontend lint and build from `frontend/` with `npm run lint` and `npm run build`.
- Run demo seeding from `backend/` with `DEMO_SEED_PASSWORD` configured; use `npm run seed:demo`.
- Starting the API with `npm start` requires valid `MONGO_URI` and `JWT_SECRET` values in `backend/.env`.
- Postman collection: `VERIFY: path once exported`.

Automated checks (`npm test`, 41 tests) cover authentication, CORS origin checks, role permissions, user endpoint validation and access control, company CRUD and representative assignment, minimum-intent filtering, contact CRUD/search/lead-delete guards and company scoping, lead lifecycle/7-stage statuses/ownership/notes, campaign CRUD/ownership/matching/targeting/analytics, task CRUD/role scoping/protected fields/overdue computation/status filters, notification API scoping, notification event hooks and due-soon scheduling, recipient-room emission and socket JWT validation, dashboard aggregation and role scoping, activity tracking-key validation, demo tracking activation/validation/shared service, AI fallback/search-filter/scoping behavior, event deduplication, scoring and UTC repeated visits, self-service profile/password changes, and account deactivation. Endpoint tests stub database operations; persistence against a live MongoDB instance is not covered.

---

## Security

- Passwords are hashed with bcrypt and never stored in plain text.
- JWTs are validated on the backend for every protected route.
- Role-based access control is enforced server-side.
- Secrets are kept in environment variables and excluded from Git.
- Sensitive fields are not returned in API responses.

---

## Development Workflow

This project is planned and reviewed with ChatGPT and implemented with AI coding agents under repository rules.

- `docs/project.md` holds the project context, decisions and segment status.
- `AGENTS.md` holds the rules every coding agent must follow.
- Work is split into small segments, each with acceptance criteria.
- A segment is marked done only after its criteria are verified by running tests, not when an agent says it is finished.

### After every segment, update this README with

1. What was actually built.
2. Endpoints (method, path, permitted roles).
3. Verified run and test instructions.
4. Any new environment variables (names only, never values).
5. The status row for that segment.

Do not document planned features as completed. Do not rewrite unrelated sections.

---

## Roadmap

**Core (before 13 Dec 2026)**
- Activity tracking and intent scoring
- Contacts and leads
- Dashboard analytics
- Frontend foundation, companies, scoring views and dashboard
- Docker, CI/CD and deployment

**After the core freeze**
- AI extensions (account summaries, natural language search)

---

## Author

**Drishika Tiwari**
B.Tech CSE (Cloud Computing), Parul University
GitHub: [drishikaa09](https://github.com/drishikaa09)
