<div align="center">

# MarketPulse

### B2B sales intelligence that shows you which accounts are ready to buy

Track account activity, score buying intent, and act on it with campaigns, tasks, real-time alerts and an AI sales assistant.

![Node.js](https://img.shields.io/badge/Node.js-Express_5-339933?logo=nodedotjs&logoColor=white)
![React](https://img.shields.io/badge/React-19-61DAFB?logo=react&logoColor=black)
![MongoDB](https://img.shields.io/badge/MongoDB-Mongoose_9-47A248?logo=mongodb&logoColor=white)
![Socket.IO](https://img.shields.io/badge/Socket.IO-4-010101?logo=socketdotio&logoColor=white)
![Tests](https://img.shields.io/badge/automated_tests-42%2F42_passing-brightgreen)
![Live checks](https://img.shields.io/badge/live_API_checks-19%2F19_passing-brightgreen)

</div>

---

## Overview

MarketPulse is a full-stack MERN application for a fictional ERP vendor, **JewelERP**, that sells to jewellery businesses. Sales and marketing teams use it to manage target accounts, watch how those accounts behave on the vendor's website, and turn that behaviour into a ranked list of who to contact next.

Every website action (a pricing-page visit, a brochure download, a contact-form submission) is recorded as an activity and converted into points. The points roll up into a 0 to 100 **intent score** per company, so reps spend their time on the accounts most likely to buy.

The requirements this project was built against are in [`docs/project.md`](docs/project.md).

## Highlights

| | |
|---|---|
| **Role-based access control** | Four roles with enforced scope. A sales representative can only read companies assigned to them. |
| **Intent scoring engine** | Server-side scoring with duplicate protection, a once-per-day cap on repeat visits, and a 100-point ceiling. |
| **Live demo ERP website** | A tracked JewelERP site: visit it as a company and watch that company's intent score rise. |
| **Real-time notifications** | Socket.IO delivers saved notifications to the right user instantly, and they persist across refreshes. |
| **AI assistance with a safe fallback** | Company summaries, natural-language search and a sales assistant powered by Gemini, with rule-based answers when the model is unavailable. |
| **Campaigns, tasks and leads** | Target accounts by criteria, track campaign goals, schedule follow-ups, and move leads through seven stages. |
| **Role-scoped analytics** | A dashboard whose numbers and charts change with the viewer's role. |
| **Tested at two levels** | 42 automated backend tests plus 19 live API checks, with browser scenarios verified by hand. |

## Contents

[Features](#features) · [Tech stack](#tech-stack) · [Architecture](#architecture) · [Roles and access](#roles-and-access) · [Intent scoring](#intent-scoring) · [Real-time notifications](#real-time-notifications) · [Demo ERP tracking](#demo-erp-tracking) · [AI and fallback](#ai-assistance-and-fallback) · [Data model](#data-model) · [API reference](#api-reference) · [Getting started](#getting-started) · [Testing and verification](#testing-and-verification) · [Project structure](#project-structure) · [Guided tour](#guided-tour) · [Limitations](#limitations)

---

## Features

**Accounts and people**
- **Authentication and users.** Registration creates a `sales_representative`. Login issues a JWT, and `/api/auth/me` restores the session. Users can edit their own profile and password, and admins manage users and roles.
- **Companies.** Search, filter, sort, paginate, create, edit and archive. Representatives see only their assigned companies (another company's detail returns 404). Admins and sales managers can create and update; only admins archive.
- **Contacts and leads.** Contact CRUD and search, plus lead creation, status changes and authored notes, all with company and owner scope checks.

**Intelligence**
- **Activities and intent.** Eight accepted event types are stored and scored on the server. The activity list and intent report respect representative assignment.
- **Analytics.** Dashboard metrics and charts are aggregated in MongoDB and scoped to the viewer's role.
- **AI extensions.** Company summaries, natural-language search and a sales assistant, with a rule-based fallback.

**Execution**
- **Campaigns.** Create, edit and archive campaigns, match target companies against criteria, add or remove accounts, and view campaign analytics.
- **Tasks.** CRUD, status changes, filters and a computed `overdue` status.
- **Notifications.** A per-user inbox, read and unread endpoints, authenticated Socket.IO rooms, event-driven alerts and a 15-minute due-soon scan.

**Demo**
- **JewelERP demo site.** Static pages served at `/demo` when enabled. Tracking goes through the same activity service as the rest of the app.

## Tech stack

| Layer | Technology |
|---|---|
| Frontend | React 19, React Router 7, Vite 8, Tailwind CSS 4, Recharts, Axios, Socket.IO client |
| Backend | Node.js, Express 5, Mongoose 9, REST APIs |
| Database | MongoDB |
| Auth | JWT, bcryptjs |
| Real-time | Socket.IO 4 |
| AI | Google Gemini (optional), rule-based fallback |
| Testing | Node.js built-in test runner (`node --test`) |

## Architecture

```mermaid
flowchart LR
  Browser["React + Vite client"] -->|"REST + JWT"| API["Express API"]
  Browser <-->|"Socket.IO (JWT handshake)"| IO["Socket.IO server"]
  API --> Services["Controllers and services"]
  Services --> Mongo[("MongoDB via Mongoose")]
  Services -->|"saved notifications"| IO
  IO --> Rooms["Private user rooms"]
  Demo["JewelERP demo site"] -->|"POST /demo/track"| API
  Services -.->|"optional"| Gemini["Gemini API"]
  Services -.->|"fallback"| Rules["Rule-based responses"]
```

The backend is layered: **routes** declare permissions, **controllers** handle HTTP, **services** hold business rules and scope checks, and **models** define the data. Express middleware and route mounting live in [`backend/app.js`](backend/app.js). MongoDB connection, the HTTP server, Socket.IO and the scheduler start in [`backend/server.js`](backend/server.js).

Access control is enforced twice. The frontend hides what a role cannot use, but the backend middleware and services are the real gatekeepers.

## Roles and access

Requests carry `Authorization: Bearer <token>`. The API resolves the active user from the token on every request. Registration rejects any supplied role, and passwords are bcrypt-hashed and stripped from all user output.

```mermaid
flowchart TD
  Request --> JWT{"Valid token and active user?"}
  JWT -->|"No"| E401["401 Unauthorized"]
  JWT -->|"Yes"| Role{"Route permits this role?"}
  Role -->|"No"| E403["403 Forbidden"]
  Role -->|"Yes"| Scope{"Resource in user's scope?"}
  Scope -->|"No"| ScopeErr["403 or 404, depending on the service"]
  Scope -->|"Yes"| Validate["Validate input and protected fields"]
  Validate -->|"Invalid"| E400["400 Bad Request"]
  Validate -->|"Valid"| Handler["Controller and business service"]
```

| Capability | Admin | Sales Manager | Sales Rep | Marketing Manager |
|---|:---:|:---:|:---:|:---:|
| Company list and detail | Yes | Yes | Assigned only (others return 404) | Yes |
| Company create and update | Yes | Yes | No | No |
| Company archive | Yes | No | No | No |
| User administration | Yes | No | No | No |
| Own profile and password | Yes | Yes | Yes | Yes |
| Contact read | Yes | Yes | Assigned accounts | Yes |
| Contact write | Yes | Yes | Assigned accounts | No |
| Lead read and create | Yes | Yes | Assigned scope | No |
| Lead update, status, notes | Yes | Yes | Assigned leads | No |
| Dashboard | Yes | Yes | Scoped | Yes (lead metrics omitted) |
| Campaign read | Yes | Yes | No | Own campaigns |
| Campaign write | Yes | No | No | Own campaigns |
| Tasks | Yes | Yes | Own, scope-limited | No |
| Notifications | Own only | Own only | Own only | Own only |
| AI summary and search | Yes | Yes | Assigned scope | Yes |
| AI assistant | Yes | Yes | Assigned scope | No |

Field-level write rules and ownership checks live in the feature services. Protected fields such as a lead's owner and creator cannot be changed through general update endpoints. Demo tracking uses a tracking key rather than user authentication.

## Intent scoring

Each tracked event is worth a fixed number of points. The rules are defined in [`backend/services/activityService.js`](backend/services/activityService.js).

| Event | Points |
|---|---:|
| `homepage_visit` | 5 |
| `product_page_visit` | 10 |
| `pricing_page_visit` | 20 |
| `brochure_download` | 15 |
| `contact_form_submission` | 30 |
| `repeated_visit` | 10, once per company per UTC day (later ones that day score 0) |

A company's score is recomputed from its stored activity points and capped at 100. Scores of 0 to 39 are labelled Low, 40 to 69 Medium and 70 to 100 High. The label is derived for display and is not stored. Company size is derived from employee count: 1 to 50 Small, 51 to 250 Medium, 251 and above Large.

```mermaid
flowchart TD
  Input["Tracking input"] --> Validate["Validate company, event type, eventId, date"]
  Validate --> Duplicate{"eventId already exists?"}
  Duplicate -->|"Yes"| ReturnDup["Return duplicate, no change"]
  Duplicate -->|"No"| Repeat{"Repeat visit already scored today (UTC)?"}
  Repeat -->|"Yes"| Zero["0 points"]
  Repeat -->|"No"| Score["Configured points"]
  Zero --> Store["Save activity"]
  Score --> Store
  Store --> Sum["Recompute company total"]
  Sum --> Cap["Cap at 100 and save"]
  Cap --> Cross{"Crossed the 70 threshold?"}
  Cross -->|"Yes"| Notify["Create high-intent notifications"]
  Cross -->|"No"| Done["Return result"]
  Notify --> Done
```

## Real-time notifications

Notifications are saved to MongoDB first and then pushed over Socket.IO, so nothing is lost if the user is offline. Each user joins a private room after the server verifies their token.

```mermaid
sequenceDiagram
  participant Browser
  participant Socket as Socket.IO server
  participant DB as MongoDB
  participant Service as Notification service
  Browser->>Socket: Connect with auth token
  Socket->>DB: Verify JWT and active user
  Socket->>Socket: Join private room for the user
  Service->>DB: Save notification
  Service->>Socket: Emit notification:new to the recipient room
  Socket-->>Browser: notification:new
  Browser->>Browser: Update inbox and unread bell badge
```

Notification types cover high-intent accounts, lead assignment and status changes, task assignment and due-soon reminders, and campaign goals reached. A scan for due-soon tasks runs every 15 minutes. Browser and socket origins are controlled with `CORS_ORIGINS`.

## Demo ERP tracking

Set `ENABLE_DEMO_SITE=true` to serve the JewelERP demo site at `/demo`. Open it from any company's detail page with **Open demo site as this company**, and every action you take is attributed to that company.

```mermaid
sequenceDiagram
  participant Visitor
  participant Site as JewelERP demo site
  participant API as Express demo route
  participant Activity as Activity service
  participant DB as MongoDB
  Visitor->>Site: Open a page or submit the form
  Site->>API: POST /demo/track with event, company and IDs
  API->>API: Validate allowed fields and event type
  API->>Activity: Apply tracking key and forward the event
  Activity->>DB: Deduplicate eventId and save scored activity
  Activity->>DB: Recompute capped company intent score
  API-->>Site: Created or duplicate result
```

The endpoint accepts `companyId`, `eventType`, `pageUrl`, `sessionId` and `eventId`. The tracking key is applied on the server, never in browser code. The brochure download is a text placeholder asset.

## AI assistance and fallback

| Feature | What it does |
|---|---|
| Company summary | Summarises a company's activity, intent, contacts and leads |
| Natural-language search | Turns a sentence such as "jewellery companies in Mumbai with high intent" into supported filters |
| Sales assistant | Answers questions like "Which companies should I contact today?" within the user's scope |

Gemini is optional. When `GEMINI_API_KEY` is set, the backend calls Gemini's `generateContent` endpoint using the model in `GEMINI_MODEL` (default `gemini-3.5-flash-lite`). A 503 or 429 response is retried once after a short delay. If the key is missing, the call still fails, or the output cannot be parsed, the service falls back to rule-based logic.

Every response states its source, and the UI shows an **AI** or **Rule-Based** badge so it is always clear which one produced the answer. Search is restricted to a whitelist of supported filters, contact email and phone are excluded from model input, and AI calls are limited to 20 per user per hour. The assistant respects the same company scope as the rest of the app, so a representative only sees their assigned accounts.

## Data model

Nine Mongoose schemas, linked by references rather than relational foreign keys. Schema definitions and indexes are in [`backend/models`](backend/models).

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

<details>
<summary><b>Schema details</b></summary>

| Schema | Fields and notable constraints |
|---|---|
| User | name, unique lowercase email, bcrypt password, role enum, active flag |
| Company | name, unique sparse website, industry, location, employeeCount, annualRevenue, derived size, status, intentScore, archive flag, optional assigned user |
| Contact | first and last name, email, phone, designation, required company reference |
| Lead | required company, optional contact, seven statuses, value, follow-up date, authored notes, optional assignee, creator |
| Activity | required company, unique eventId, event type, page, session, metadata, occurrence time, points |
| Campaign | targeting criteria, dates and status, converted-lead goal, archive flag, creator |
| CampaignAccount | campaign, company and user references; unique campaignId + companyId index |
| Task | title, due date, status, assignee, creator, optional company and lead, completion and due-notice dates |
| Notification | recipient, type, title, message, entity type and id, read state and time |

Lead statuses: `new`, `contacted`, `qualified`, `proposal`, `negotiation`, `converted`, `lost`. Stored task statuses: `pending`, `in_progress`, `completed`. The API can also report a computed `overdue`.

</details>

## API reference

All paths start with `/api` except the demo route. "Authenticated" means any active signed-in user. Exact route middleware is in [`backend/routes`](backend/routes).

<details>
<summary><b>Auth and users</b></summary>

| Method | Path | Access |
|---|---|---|
| GET | `/api/health` | Public |
| POST | `/api/auth/register`, `/api/auth/login` | Public (registration creates a representative) |
| GET | `/api/auth/me` | Authenticated |
| GET, PATCH | `/api/users/me` | Authenticated |
| PATCH | `/api/users/me/password` | Authenticated |
| GET, POST | `/api/users` | Admin |
| GET, PUT | `/api/users/:id` | Admin |
| PATCH | `/api/users/:id/deactivate` | Admin |

</details>

<details>
<summary><b>Companies, contacts and leads</b></summary>

| Method | Path | Access |
|---|---|---|
| GET | `/api/companies` | Authenticated; representatives see assigned companies only |
| POST | `/api/companies` | Admin, sales manager |
| GET | `/api/companies/:id` | Authenticated; representatives get 404 for unassigned companies |
| GET | `/api/companies/:id/intent` | Authenticated; assigned scope for representatives |
| PUT | `/api/companies/:id` | Admin, sales manager |
| DELETE | `/api/companies/:id` | Admin (archives the company) |
| GET, POST | `/api/contacts` | Read: all roles. Create: admin, sales manager, sales rep |
| GET, PUT, DELETE | `/api/contacts/:id` | Read: all roles. Write: admin, sales manager, sales rep |
| GET, POST | `/api/leads` | Admin, sales manager, sales rep |
| PUT | `/api/leads/:id`, `/api/leads/:id/status` | Admin, sales manager, assigned rep |
| POST | `/api/leads/:id/notes` | Admin, sales manager, assigned rep |

</details>

<details>
<summary><b>Activities, analytics and AI</b></summary>

| Method | Path | Access |
|---|---|---|
| POST | `/api/activities` | Tracking key |
| GET | `/api/activities` | Authenticated; assigned scope for representatives |
| GET | `/api/analytics/dashboard` | Authenticated; role-scoped response |
| POST | `/api/ai/company-summary`, `/api/ai/search` | Admin, sales manager, sales rep, marketing manager |
| POST | `/api/ai/assistant` | Admin, sales manager, sales rep |
| POST | `/demo/track` | Available when the demo site is enabled |

</details>

<details>
<summary><b>Campaigns, tasks and notifications</b></summary>

| Method | Path | Access |
|---|---|---|
| GET | `/api/campaigns`, `/:id`, `/:id/matches`, `/:id/companies`, `/:id/analytics` | Admin, sales manager, marketing manager (own campaigns only) |
| POST | `/api/campaigns` | Admin, marketing manager |
| PUT, DELETE | `/api/campaigns/:id` | Admin or the owning marketing manager (delete archives) |
| POST, DELETE | `/api/campaigns/:id/companies`, `/:companyId` | Admin or the owning marketing manager |
| GET, POST | `/api/tasks` | Admin, sales manager, sales rep |
| GET, PUT, DELETE | `/api/tasks/:id` | Admin, sales manager, sales rep |
| PATCH | `/api/tasks/:id/status` | Admin, sales manager, sales rep |
| GET | `/api/notifications`, `/api/notifications/unread-count` | Authenticated; own only |
| PATCH | `/api/notifications/:id/read`, `/api/notifications/read-all` | Authenticated; own only |

</details>

## Getting started

### Prerequisites

Node.js with npm, and a reachable MongoDB instance (a local install or a free Atlas cluster). The backend waits for MongoDB before it starts listening.

### 1. Backend

```powershell
cd backend
npm ci
Copy-Item .env.example .env
# Edit .env locally: set MONGO_URI and a strong JWT_SECRET
npm run dev
```

### 2. Frontend

In a second terminal:

```powershell
cd frontend
npm ci
npm run dev
```

Vite proxies `/api` and `/socket.io` to `http://localhost:5000`. Open the URL that Vite prints.

### 3. First admin account

Public registration always creates a sales representative. To create an admin, set `ADMIN_EMAIL` and `ADMIN_PASSWORD` in `backend/.env` and run:

```powershell
cd backend
npm run seed:admin
```

This writes to the database named in `MONGO_URI`.

### Environment variables

Copy `backend/.env.example` and replace the placeholders. **Never commit a real `.env` file.**

| Variable | Purpose |
|---|---|
| `PORT` | HTTP port (defaults to 5000) |
| `MONGO_URI` | MongoDB connection string |
| `JWT_SECRET` | Secret used to sign tokens |
| `JWT_EXPIRES_IN` | Token lifetime |
| `ADMIN_EMAIL`, `ADMIN_PASSWORD` | Used by the admin seed script |
| `TRACKING_KEY` | Authorises demo-site tracking events |
| `DEMO_SEED_PASSWORD` | Used by the demo seed script |
| `CORS_ORIGINS` | Comma-separated allowed browser origins |
| `ENABLE_DEMO_SITE` | Set to `true` to serve `/demo` and `/demo/track` |
| `GEMINI_API_KEY` | Optional. Enables live Gemini responses |
| `GEMINI_MODEL` | Optional. Defaults to `gemini-3.5-flash-lite` |

To build the frontend for production, run `npm run build` inside `frontend`. No cloud deployment is configured in this repository.

## Testing and verification

Automated results and manual checks are reported separately.

### Automated

| Check | Result |
|---|---|
| `cd backend && npm test` | 42 passed, 0 failed |
| `cd frontend && npm run build` | Passes (reports a large-chunk size warning) |
| `cd frontend && npm run lint` | Exits 0 with 3 React purity warnings in `DashboardPage.jsx` |

The 42 backend tests cover authentication, role middleware, CORS, companies (including representative scoping), contacts, leads and ownership protection, activities and scoring, analytics, campaigns, tasks, notifications, Socket.IO authentication and delivery, AI fallbacks, search filter whitelisting, and demo-site configuration.

### Live API checks

A script exercises the running API with real tokens for each role. It validates cross-representative read, update, status and note restrictions, protected company, owner and creator fields, role access for admin, sales manager and marketing manager, and error handling for invalid or missing IDs and statuses.

```powershell
cd backend
npm run live:segment4:setup | Select-String '^\$env:' | ForEach-Object { Invoke-Expression $_.Line }
npm run live:segment4
```

The setup step creates test records, so run it against a development database only. Result on 13 Dec 2026: **19 of 19 checks passed**.

### Manual browser verification (13 Dec 2026)

Verified by the author in the running application:

- Opened a company's detail page and launched the demo site as that company.
- Browsed Home, Product and Pricing, downloaded the brochure and submitted the contact form.
- Confirmed the activities appeared on the company timeline and the intent score increased.
- Generated an AI summary and used the sales assistant. The UI showed the AI badge for a real Gemini call.
- Used natural-language company search.
- Used the assistant as Admin and as a sales representative, and confirmed the representative only saw their own companies.
- Ran the Socket.IO notification test with two browser sessions (Admin in a normal window, Rep A in Incognito): the notification arrived live, the bell badge updated, and it was still there after a refresh.
- Confirmed that a sales representative requesting another rep's company receives a 404.

## Project structure

```text
marketpulse/
├── backend/
│   ├── config/  controllers/  middleware/  models/  routes/
│   ├── scripts/  services/  test/  utils/
│   ├── app.js          Express app, middleware and route mounting
│   └── server.js       MongoDB, HTTP, Socket.IO and scheduler startup
├── frontend/
│   └── src/            api/  components/  context/  pages/  utils/
├── demo-site/          Static JewelERP pages and tracking script
├── docs/               Project requirements and screenshots
├── AUDIT_REPORT.md     Evidence-based self-audit
└── README.md
```

## Guided tour

1. Register and sign in as a sales representative.
2. As an admin, open **Users** to assign roles, then open **Companies** and assign accounts to representatives.
3. Open a company to see its contacts, leads, activities and intent score.
4. Click **Open demo site as this company**, browse Pricing, download the brochure and submit the contact form. Return to the company and watch the timeline and score update.
5. Click **Generate AI summary**, then try the sales assistant on the dashboard and the natural-language search on the Companies page.
6. As a marketing manager, create a campaign and add matching companies. As a sales manager, review its analytics.
7. Use two browser sessions to see notifications arrive in real time.

## Limitations

- No Docker, CI/CD or cloud deployment is configured. `docs/project.md` marks these as pending.
- Responsive behaviour across screen sizes has not been verified.
- The frontend build emits a bundle-size warning and lint reports three purity warnings.
- The demo brochure is a text placeholder.
- Live Gemini responses depend on Google's model availability. The rule-based fallback keeps every AI feature working when the model is unavailable.

## Self-audit

An evidence-based review of this project scored **88 out of 100**, with category scores and file-level evidence in [`AUDIT_REPORT.md`](AUDIT_REPORT.md).

---

<div align="center">

Built by [Drishika Tiwari](https://github.com/drishikaa09)

</div>
