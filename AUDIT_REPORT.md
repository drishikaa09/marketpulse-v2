# MarketPulse audit

**Review date:** 13 December 2026. Source findings were checked against the repository. Live database and browser results below were provided by the project owner as verified on that date; the backend test suite was also run in this review. No application source was changed during this audit update. The company-read fix is present in the working tree and remains uncommitted.

## 1. Project requirements checklist

| Requirement | Status | Evidence |
|---|---|---|
| Central company, contact, lead and website activity records | Done | `backend/models/{Company,Contact,Lead,Activity}.js`; corresponding services |
| Four roles, backend RBAC and representative assignment scoping | Done | `backend/middleware/{authMiddleware,roleMiddleware}.js`; scoped services; company-read fix in `backend/controllers/companyController.js`, `backend/services/companyService.js` |
| Representative company list/detail limited to assigned companies | **Fixed** | `backend/controllers/companyController.js`, `backend/services/companyService.js`, regression test `backend/test/companyManagement.test.js`; reported live Rep A list total 1 and foreign detail 404 on 13 Dec 2026; fix uncommitted |
| MERN stack, JWT/bcrypt, charts and MongoDB/Mongoose | Done | `backend/package.json`, `frontend/package.json`, `backend/config/db.js`, `backend/models/User.js` |
| Backend structure, service separation, validation and centralized errors | Done | `backend/{app.js,server.js,routes,controllers,services,middleware,models,utils}`; `backend/middleware/errorMiddleware.js` |
| Nine data models with references and indexes | Done | Nine schemas under `backend/models`; model tests under `backend/test` |
| Intent points, cap, repeated-visit rule, deduplication and backend scoring | Done | `backend/services/activityService.js`; `backend/models/Activity.js`; `backend/test/activityScoring.test.js` |
| Employee-count company size derivation | Done | `backend/services/companyService.js`; `backend/test/companyManagement.test.js` |
| Auth, user, company, contact and lead functions | Done | `backend/routes`, controllers/services and automated tests |
| Role-scoped dashboard analytics | Done | `backend/services/analyticsService.js`; `backend/test/analytics.test.js` |
| Campaign CRUD, matching and analytics | Done | `backend/services/campaignService.js`; `backend/test/campaigns.test.js` |
| Task CRUD, scope and overdue behavior | Done | `backend/services/taskService.js`; `backend/test/tasks.test.js` |
| Notifications and authenticated Socket.IO | Done | `backend/services/{notificationService,notificationScheduler,socketService}.js`; `backend/utils/socketServer.js`; automated tests and browser test below |
| Demo ERP pages and tracked activity | Done | `backend/controllers/demoController.js`, `backend/app.js`, `demo-site`; automated and browser tests below |
| Optional Gemini AI and rule-based fallback | Done | `backend/services/{aiService,llmService}.js`; AI fallback tests and reported real Gemini/browser verification below |
| Frontend auth and main module pages | Done | `frontend/src/App.jsx`, `frontend/src/pages`, `frontend/src/components` |
| Responsive behavior across viewport sizes | Partial | UI code exists under `frontend/src`; no viewport-specific result supplied |
| Docker, CI/CD and cloud deployment | Missing | No configuration found in inspected repository; `docs/project.md` marks these pending |
| Postman collection/testing | Partial | Automated tests exist; no Postman collection found in repository inventory |

## 2. Rubric and score changes

| Category | Before | After | Reason for change (or unchanged score) |
|---|---:|---:|---|
| Feature completeness vs documentation (30) | 23 | 25 | +2: representative company read scope is fixed and covered by regression/live checks; Docker/CI/deployment and responsive verification remain gaps. |
| Runs correctly (15) | 10 | 14 | +4: owner reports backend connected to MongoDB; local frontend build/start passed in prior review and current backend tests pass. Dependency installation was not rerun. |
| Security and RBAC (15) | 10 | 13 | +3: company list/detail assignment scope is fixed; no live deployment security review was supplied. |
| Architecture and code quality (15) | 13 | 13 | Unchanged: service separation remains sound; three frontend purity warnings remain from the recorded lint run. |
| Integrations (10) | 7 | 10 | +3: owner reports demo tracking, real Gemini summary/assistant/search, and a rerun Socket.IO two-browser check passed. |
| Data model design (5) | 4 | 4 | Unchanged: nine schemas and references; notification entity target remains polymorphic without a schema ref. |
| Testing (5) | 4 | 5 | +1: 42/42 automated tests and 19/19 live Segment 4 checks are reported; company scope has a regression test. |
| Documentation quality (5) | 4 | 4 | Unchanged: README and `.env.example` are documented; MongoDB/admin setup still requires local configuration. |
| **Total** | **75/100** | **88/100** | **+13 points** based on the new scope fix and supplied runtime/live/browser evidence. |

## 3. Automated and live results

- **Automated, run in this review:** `cd backend; npm.cmd test` — 42 passed, 0 failed, 0 skipped, 0 cancelled.
- **Live, project-owner verified on 13 Dec 2026:** backend started and connected to MongoDB; `npm run live:segment4` — 19/19 passed.
- **Company scope, project-owner verified on 13 Dec 2026:** Rep A's list returned only Rep A's company (`total: 1`); direct GET for Rep B's company as Rep A returned 404, `Company not found`. Regression test is in `backend/test/companyManagement.test.js`.
- Live check results above were supplied by the owner and were not independently rerun in this review.

## 4. Manually verified on 13 Dec 2026

The following browser checks were reported as passed by the project owner:

1. Opened a company's details page.
2. Used “Open demo site as this company”.
3. Browsed Home, Product and Pricing.
4. Downloaded the brochure.
5. Submitted the contact form.
6. Returned to MarketPulse and checked the activity timeline.
7. Confirmed the intent score increased.
8. AI summary and sales assistant showed the AI-generated badge using a real Gemini call (`gemini-3.5-flash-lite`).
9. Used natural-language company search.
10. Used the assistant as Admin.
11. Used the assistant as Rep A and verified company isolation.
12. **Socket.IO two-browser notification test rerun today:** reported verified and working.

## 5. Top strengths

- Backend authorization now scopes company list and detail reads by representative assignment, with automated regression coverage and a reported live check.
- Intent scoring is explicit, capped, deduplicated and covered by automated tests.
- Business behavior is separated into services across the main modules.
- Gemini use is optional, has rule-based fallback, and exposes whether the AI or fallback produced a result.
- Owner-reported live and browser checks cover the principal integrations and user flows.

### Gemini model history

The project owner reported that `gemini-3.8-flash` returned HTTP 503 and `gemini-2.5-flash` returned HTTP 404 for new keys; Google's response recommended `gemini-3.5-flash-lite`. The reported cause was retired/unavailable models, not an application defect. The current implementation uses `gemini-3.5-flash-lite` by default, allows the optional `GEMINI_MODEL` override, retries once on HTTP 503/429, logs sanitized failure status/message, and retains rule-based fallback and `llm`/`rule-based` source labels (`backend/services/llmService.js`, `backend/.env.example`).

## 6. Gaps and risks, ordered by likely score impact

1. **Deployment readiness (+3–5):** Docker, CI/CD and cloud deployment remain pending/not configured.
2. **Responsive and browser coverage (+1–2):** supplied manual checks cover requested flows, but no cross-viewport verification or automated browser suite was reported.
3. **Frontend quality/performance (+1–2):** prior lint run had three purity warnings and production build warned about a minified chunk over 500 kB.
4. **Data integrity (+1):** notification `entityId` is polymorphic without a schema-level ref.
5. **API test tooling (+1):** no Postman collection was found in the repository inventory.

These are approximate rubric headroom estimates, not guaranteed grading changes.

## 7. Prioritized improvements

1. Decide whether Docker, CI/CD and hosting are assignment deliverables; implement and verify them if required.
2. Add responsive viewport checks and browser automation for the already manually verified user flows.
3. Resolve `frontend/src/pages/DashboardPage.jsx` purity warnings and split large frontend chunks.
4. Consider stronger validation of polymorphic notification targets and add an API collection/walkthrough.

## 8. Could not verify

- Responsive behavior across viewport sizes.
- Docker/CI/CD/cloud deployment; no such configuration was found.
- Whether an external evaluator awards the approximate point improvements listed above.
- No `backend/.env` file or API key was opened, printed, or logged during this update.
