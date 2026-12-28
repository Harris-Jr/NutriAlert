# NutriAlert Zambia — Phase 1

Nutrition, food-safety and consumer-awareness app for Zambia, built from the Phase 1 concept proposal.

```
nutrialert/
├── apps/
│   ├── backend/   NestJS API · Prisma · PostgreSQL · JWT auth · Nodemailer · SMS · AI vision
│   ├── mobile/    Expo (SDK 58) app → Android app, iOS app and the PWA (one codebase)
│   ├── admin/     Vite + React admin panel for editors, translators and reviewers
│   └── landing/   Astro marketing site (static, SEO-ready)
└── packages/
    └── shared/    Types, validation schemas, languages, roles and app text shared by all apps
```

## Redesign and local setup

The tab order is **Home · Scan · Learn**. The two-line menu opens Alerts and Settings. Choose System, Dark or Light directly in Settings. Expand a row to change language, default scan mode, learning interests or privacy and notification preferences. Profile contains sign-in, progress, export and account management. Guest interests are stored on this device. Signed-in users have separate preferences.

Install from the root with `npm ci`. For a new test database, copy the example environment files as shown below. Generate a separate random JWT secret with `node -e "console.log(require('node:crypto').randomBytes(48).toString('hex'))"`. Choose your own SEED_ADMIN_PASSWORD of at least 12 characters. The seed never changes an existing administrator password. If upgrading an existing installation, keep your private environment files, back up the database and run the seed once to add missing English interface keys. Before seeding, run `npm run db:deploy -w @nutrialert/backend` to add the optional feedback column.

Run the API, mobile app and landing page in separate terminals. For browser testing, press **w** in Expo. The landing site links to http://localhost:8081 by default. Use HTTPS for camera access away from localhost. Use a fresh development build for the new Expo camera and gradient modules. Allow only your deployed origins in CORS_ORIGINS.

Before publishing, replace SITE_URL, PUBLIC_WEB_APP_URL and PUBLIC_CONTACT_EMAIL. Set store links only when the listings are live. The Home, Scan and Learn images in apps/landing/public/screens are actual guest-mode PWA captures with preview lessons. The food photography is illustrative. Review the privacy template, translations and sample content. The mock provider returns demonstration results even for a real photograph. Do not use these results for nutrition decisions.


## Local AI without per-scan API fees

From the repository root run `npm run ai:install` once. This checks for Ollama first. On Windows it uses WinGet if needed. On Linux or WSL it downloads the official Ollama distribution to your home directory under .nutrialert, without sudo. Install curl, tar and zstd first if missing. Keep Node and Ollama in the same WSL distribution. On macOS or machines without WinGet use the [Ollama installer](https://ollama.com/download) first.

On later starts run `npm run ai:local` to select local settings. This starts Ollama if needed, downloads qwen3-vl:4b-instruct once (about 3.3 GB) and selects local inference for scans and questions. Keep that terminal open if it started the service. Restart Nest after changing settings. The ZIP excludes weights and credentials.

The helper changes AI_PROVIDER, OLLAMA_MODEL and ADMIN_QUIZ_PROVIDER in apps/backend/.env. It preserves other settings and creates a private configuration with a random JWT secret if none exists. Fill in database URLs and the first admin password before seeding. For manual setup run `ollama serve`, then `ollama pull qwen3-vl:4b-instruct` in another terminal and configure these values.

```dotenv
AI_PROVIDER=ollama
OLLAMA_MODEL=qwen3-vl:4b-instruct
```

Use `qwen3-vl:2b` for a lighter test after pulling that variant. The app still sends the photo to your backend. Only the model runs locally on that server. Use non-sensitive test photos. If Ollama fails, the API reports an error without switching to a cloud provider. The optional `mock` mode gives labelled examples. Validate recognition and portion errors against known examples before relying on the estimates. The model does not supply verified food composition data.

## Draft a question

In the admin Question bank, start a new question, choose a seeded topic, difficulty and type, then select **Draft with local Qwen**. Check the answer key, feedback for every choice, explanation and source section against the original publication. Confirm your review after the last edit and save as a draft, then use the usual verification and publication steps. Changing the saved answer key clears old choice feedback across languages. Existing questions continue to use their shared explanation. No model runs when a learner answers.

Keep ADMIN_QUIZ_PROVIDER=ollama for school or mixed-audience deployments. Gemini is optional only for a separately deployed private adult staff authoring tool. Review the [Gemini terms](https://ai.google.dev/gemini-api/terms) and restrict access at the deployment boundary first. The server also checks the authoring role and an explicit adult staff ID allowlist. Set the four required staff settings described in apps/backend/.env.example on that server only. Approved editors can select Gemini in New question and confirm they are 18+ before each request. Qwen remains the default for every editor, including when Gemini is configured. Editors outside the allowlist only see the local option. The confirmation is an additional check after independent age verification. No birth dates are collected. Never put a key in the browser. Only the bundled lesson and fixed authoring instructions are sent. No ages, account details, learner responses or photos are included. If eligibility is uncertain keep Gemini off.

### Check your installation

- Run `ollama list` and confirm `qwen3-vl:4b-instruct`. On a CPU, the first photo may take more than a minute. Keep a single Ollama server running. If requests fail, check free memory, the installed tag and whether Nest can reach 127.0.0.1:11434. A Docker container has its own loopback address. The simplest setup runs Node and Ollama together outside Docker, with PostgreSQL in Docker.
- Run `npm run build:backend` and then `node scripts/ai-check.mjs` for offline checks of staff restrictions, provider routing and response validation. This uses test doubles and does not call Google.
- For a live test, seed the test database and open the admin question bank. Select Balanced meals, draft a question and expand the lesson. Reject unclear questions or unsupported claims. Verify that the saved item is a draft and is absent from public quizzes until reviewed.
- Test a non-sensitive photo of a known meal. Compare the identified items to the original and adjust portions manually. Food identification and portion estimation can be wrong.

## Learning content and review

The English lessons in apps/backend/src/quiz/lessons.ts are original adaptations of [WHO Healthy diet](https://www.who.int/news-room/fact-sheets/detail/healthy-diet), [WHO Five Keys](https://www.who.int/docs/default-source/food-safety/five-keys-to-safer-food-poster/5keys-en.pdf) and [Zambia’s Food Safety Act No. 7 of 2019](https://pbo.parliament.gov.zm/node/8206), Part III, sections 7–10. Local examples illustrate the source material. No endorsement or live recall feed is implied.

Run `npm run build:shared` and `npm run db:seed` with your database and seed credentials configured. The development environment example enables `SEED_PREVIEW=true` for an isolated demo database. It displays lessons awaiting review, with no reviewer attribution, and loads approximate foods and draft ingredient examples. Keep this database separate from production. On a fresh production database or with preview disabled the lessons, quiz questions and educational notice are queued for review. No placeholder nutrition rows are created in that mode. Import reviewed local composition and ingredient data separately.

Re-running the seed adds missing items without overwriting editor changes or changing existing publication states. On older databases, archive outdated sample items in the admin console. Turning preview off does not remove existing preview data. Use separate production and demo databases.

## Myths & facts ("Did you know?" and "Myth Buster")

Short evidence cards appear on Learn (one of each per day) and under **Learn → Myths & facts**. They will also feed the thrice-weekly reminders.

- **Where the content lives:** `apps/backend/prisma/seed-data/facts.json`. Nothing is written into the app code. It holds 200 entries from the client's Food Myths & Evidence Bank (EB-101 to EB-300) and 44 entries researched for launch, each with its sources.
- **Adding more:** append entries to the JSON file and run `npm run db:seed`, or create cards in the admin under **Myths & facts**. The seed only adds new cards (matched by `slug`), so a reviewer's edits are never overwritten.
- **Review before publishing:** seeded cards start as *in review* (or as published previews when `SEED_PREVIEW=true` on a demo database). A reviewer checks each card against its sources. They can publish one at a time or select several and choose **Approve English and publish**, which records each approval in the activity log. A card with no source cannot be published.
- **Evidence-bank entries** carry a review note: their sources were matched by topic from the bank's source list and must be confirmed. Entries 1–100 were not in the supplied PDF and can be added the same way when the client sends them.
- **Translations** use the same translate-and-verify workflow as guides.

## Health worker (clinical) verification

Clinical tools (growth assessments, MUAC, the F-75/F-100 reference) will only open for verified health workers. Clinical access is separate from staff roles: an admin or reviewer does not get it automatically.

1. **The health worker applies** in the app under **Settings → Health worker access**. They need a confirmed phone number or email. They give their name as registered, profession, council (HPCZ or NMCZ), registration number, workplace and, optionally, their practising certificate expiry, and agree to the check.
2. **An administrator checks** the registration under **Health workers** in the admin: on the council's published register, by contacting the council, or by seeing the current practising certificate. They record which method they used.
3. **Approval lasts until a set date,** usually the certificate's expiry and never more than 13 months. Practising certificates are renewed yearly, so access is re-checked each year. A rejection or revocation gives the person a reason they can act on.
4. **Safeguards:** admins can't approve their own request, a new approval replaces older ones, and expiry and revocation take effect on the next request. Every step is in the activity log without the registration details. The person's data export includes their requests. Deleting an account deletes them.

Clinical endpoints are protected with `ClinicalGuard` (`apps/backend/src/clinical/clinical.module.ts`). The app can call `GET /clinical/access` to decide whether to show clinical tools.

## What's in Phase 1

| Concept feature | Where |
|---|---|
| 4.1 Learning hub (guides with sources, Markdown, offline cache) | API `content` · app **Learn** tab · admin **Guides / Topics** |
| 4.2 Quizzes: multiple choice, true/false, timed, by topic & difficulty, instant explanations, 21 starter questions, target of about 400 reviewed questions with CSV import | API `quiz` · app **Learn → Quizzes & challenges** · admin **Question bank** |
| 4.3 Meal photo → estimated kcal with range, portion adjustment, food swap | API `scans/food` · app **Scan → Meal** · admin **Food table** |
| 4.4 Label scanner: text recognition, ingredient explanations, added sugar / sodium / saturated fat / allergens / additives, retake or type manually | API `scans/label` · app **Scan → Label** · admin **Ingredients** |
| 4.5 Alerts with source & date, official vs educational, push notifications, official feed queue | API `alerts` · app **Menu → Alerts** · admin **Alerts / Official feeds** |
| 4.6 Profile & progress, optional account (phone or email), weak-topic suggestions | API `auth`, `me`, `quiz/progress` · app **Menu → Settings → Profile** |
| Section 5 safeguards | Review/verify workflow, sources on every guide, disclaimers, photos deleted by default, data export and account deletion, activity log |

### Languages and verified translations

English, Ichibemba, Chinyanja and Chitonga. Languages can be added in the admin panel.

Every piece of text (guides, questions with their answer options, alerts, topics, ingredient explanations, food names and all app interface text) has a version per language with a status:

`draft → submitted for review → verified` (or `rejected` with a note)

- Users only see a translation once a **reviewer verifies it**. Until then the app shows English and says so.
- Any edit sends the text back to draft, so verified text can't change silently.
- A reviewer can't verify text they wrote themselves (admins excepted). Every action is in the activity log.
- "Machine draft from English" creates a first draft with AI, clearly flagged, for a human to correct and verify.
- Content can only be **published** once its English version is verified. Editing the English text of live content takes it back to review.

### Roles

| Role | Can |
|---|---|
| USER | Use the app |
| TRANSLATOR | Write Bemba / Nyanja / Tonga versions |
| EDITOR | Write and edit English content, import questions and foods |
| REVIEWER | Verify or reject text, publish (the "qualified personnel" from the concept) |
| ADMIN | Everything, including people, roles, languages and feeds |

---

## Run it locally

Requirements: **Node 22+**, and PostgreSQL (Docker, a local install, or a free Supabase project).

```bash
npm install                                   # installs every app and builds the shared package

# 1. Database (pick one)
docker compose up -d                          # local Postgres on :5432
#   …or create a free Supabase project and copy its connection strings

# 2. Backend
npm run ai:install                          # configure the resulting .env, then use a second terminal
npm run db:deploy -w @nutrialert/backend      # applies committed migrations
npm run db:seed                               # languages, first admin, sources, sample content
npm run dev:backend                           # http://localhost:4000/api

# 3. Admin panel
cp apps/admin/.env.example apps/admin/.env
npm run dev:admin                             # http://localhost:5173  (sign in with SEED_ADMIN_EMAIL / SEED_ADMIN_PASSWORD)

# 4. App
cp apps/mobile/.env.example apps/mobile/.env
npm run dev:mobile                            # press a = Android, i = iOS simulator, w = web/PWA

# 5. Landing page
cp apps/landing/.env.example apps/landing/.env
npm run dev:landing                           # http://localhost:4321
```

In development, emails and SMS codes are printed in the backend console, and the camera uses local Ollama by default.

**Testing on a real phone:** set `EXPO_PUBLIC_API_URL` to your computer's network address (e.g. `http://192.168.1.20:4000/api`). On the Android emulator use `http://10.0.2.2:4000/api`. The camera, secure storage and notifications need a development build (`npx expo run:android`) or an EAS build rather than Expo Go.

---

## Supabase (free hosting) vs. self-hosted

The backend **does not depend on Supabase**. It uses Supabase only as:

- **PostgreSQL** — set `DATABASE_URL` to the *transaction pooler* URL (port 6543, add `?pgbouncer=true`) and `DIRECT_URL` to the *direct/session* URL (port 5432, used for migrations).
- **File storage** (optional) — Supabase Storage speaks S3. Fill the `S3_*` variables from *Storage → Settings → S3 connection*.

Auth is our own (JWT access tokens + rotating refresh tokens, bcrypt passwords, Nodemailer email codes, SMS phone codes). To leave Supabase, point `DATABASE_URL`/`DIRECT_URL` at any Postgres, and the `S3_*` variables at Cloudflare R2, AWS S3 or MinIO. No code changes.

---

## Before launch — what the client and team must supply

1. **Real content.** The starter pack has seven lessons, 21 questions and one educational notice. Review and publish approved content before launch.
   - Questions: admin → *Question bank → Import CSV* (template included). Admins can import as already verified if the client's reviewers vetted them offline — this is logged.
   - Guides: admin → *Guides*.
2. **Zambian food composition table.** The local preview foods use **approximate placeholder values**. Import the official table: admin → *Food table → Import CSV*. Rows with the same `code` update on re-import.
3. **Ingredient explanations.** The local preview includes draft ingredient entries. The admin *Ingredients* page lists ingredients users actually scanned that have no reviewed explanation yet — most frequent first.
4. **Sources.** Check the titles, sections and links of the seeded laws and guidelines (*Sources & laws*), and add the Zambian food composition table and any standards the content team uses.
5. **Translations.** Translate app text (*App text*, ~160 strings) and content; reviewers verify.
6. **AI provider.** Check that the local model runs on the backend host and capacity-test concurrent scans. Keep the Ollama port private.

7. **SMS.** Register a sender ID with ZICTA, approved by MTN, Airtel and Zamtel, then set `SMS_PROVIDER` (`africastalking` or `twilio`). Until then, people can sign in by email.
8. **Email.** Any SMTP service (the `SMTP_*` variables).
9. **Web push.** `npm run vapid:generate -w @nutrialert/backend`, paste the keys into the backend `.env`.
10. **Privacy policy.** `apps/landing/src/pages/privacy.astro` is a template — have it reviewed against the Data Protection Act, 2021.
11. **Thresholds.** "High in sugar/salt/saturated fat" uses widely used front-of-pack levels per 100 g/ml (`apps/backend/src/scans/nutrition-rules.ts`). Replace with any thresholds the content team adopts.

---

## Deploying

| Part | Suggested host | Build |
|---|---|---|
| Database | Supabase free tier | `npm run db:deploy -w @nutrialert/backend` |
| API | Render, Railway, Fly.io or a VPS | `apps/backend/Dockerfile` (runs migrations on start) or `npm run build:backend` + `node apps/backend/dist/main.js` |
| PWA | Netlify, Vercel (static), Cloudflare Pages | `npm run build:pwa` → `apps/mobile/dist` (SPA: rewrite all paths to `/index.html`) |
| Admin | Same static hosts | `npm run build:admin` → `apps/admin/dist` (SPA rewrite) |
| Landing | Same static hosts | `npm run build:landing` → `apps/landing/dist` |
| Android / iOS | EAS | `cd apps/mobile && npx eas-cli@latest build -p android` (and `-p ios`), then `eas submit` |

**Addresses on nutrialert.app** (`.app` domains only work over HTTPS, which these hosts provide):

| Address | Serves |
|---|---|
| `nutrialert.app` | Landing page |
| `app.nutrialert.app` | Web app (PWA) |
| `admin.nutrialert.app` | Admin panel |
| `api.nutrialert.app` | API |

Set `CORS_ORIGINS` in the backend to the PWA, admin and landing addresses, and `EXPO_PUBLIC_API_URL` / `VITE_API_URL` to the API address. Before the first EAS build, run `npx eas-cli@latest init` in `apps/mobile` to get a project ID (needed for push notifications).

**Security settings for production:**

- `TRUST_PROXY`: leave at `0` if the API is reached directly. Set `1` behind Render, Railway, Fly.io, Cloudflare or a load balancer, so rate limits see each visitor's real address. A higher number than the real proxy count lets people fake their address and dodge the limits.
- Phone sign-in is switched off for now (`FEATURES.phoneSignIn` in `packages/shared/src/constants.ts`); people sign in with email. To turn it on, set it to `true`, configure a real SMS provider (`SMS_PROVIDER=africastalking` or `twilio`), and rebuild the app and API.
- Email sign-in needs `SMTP_*` (for example a mailbox on nutrialert.app). In production the API refuses to send codes without a real provider rather than writing them to the logs.
- Each static build writes `dist/_headers` (Content-Security-Policy, HSTS, frame and referrer rules). Cloudflare Pages and Netlify read it as-is; on other hosts, copy the same headers into the host's settings. Build with the production `VITE_API_URL` / `EXPO_PUBLIC_API_URL` set, because the policy only lets the sites talk to that API.
- Migrations turn on row-level security for every table. The API is unaffected (it owns the tables), and Supabase's public Data API can't read them. Add `ALTER TABLE … ENABLE ROW LEVEL SECURITY` to any migration that creates a table.

**PWA notes:** the service worker (`apps/mobile/public/sw.js`) caches the app shell and recently viewed guides/alerts for offline use, never caches scans or signed-in requests, and is version-stamped on every build so users always get updates. On iPhone, notifications only work after "Add to Home Screen" — the app explains this.

---

## API overview

Base path `/api`. Language is chosen with `?lang=bem` or the `X-App-Language` header.

- **Auth:** `POST /auth/register`, `/auth/email/verify`, `/auth/login`, `/auth/phone/request`, `/auth/phone/verify`, `/auth/refresh`, `/auth/logout`, `/auth/password/forgot`, `/auth/password/reset`
- **Me:** `GET/PATCH /me`, `GET /me/export`, `DELETE /me`
- **Content:** `GET /categories`, `/articles`, `/articles/:slug`, `POST /articles/:id/read`, `GET /sources`, `/languages`, `/ui-strings`
- **Quiz:** `POST /quiz/start`, `/quiz/attempts/:id/answer`, `/quiz/attempts/:id/complete`, `GET /quiz/progress`
- **Scans:** `POST /scans/label` (photo), `/scans/label-text`, `/scans/food` (photo), `/scans/food/recalculate`, `GET /foods?q=`
- **Alerts:** `GET /alerts`, `/alerts/:id` · **Push:** `GET /push/config`, `POST /push/register`
- **Admin:** everything under `/admin/*` (role-protected), incl. `/admin/translations/:entity/:id/:lang` (+ `/submit`, `/verify`, `/reject`, `/ai-draft`) and `/admin/translations/queue`
- `GET /health`

## Useful commands

```bash
npm run typecheck            # all workspaces
npm run db:migrate           # after changing apps/backend/prisma/schema.prisma
npm run db:studio -w @nutrialert/backend   # browse the database
```

## Design & motion

The app's interaction layer lives in `apps/mobile/src/components/motion.tsx`. Use it rather than raw `Pressable` or one-off animations:

- **`PressableScale`**: every tappable surface. Responds on press-down (sinks to ~97%), springs back from wherever it is when released, dims instead of moving when Reduce Motion is on, and takes a `hoverStyle` for mouse users on the web.
- **`SPRING`**: critically damped springs (no bounce) for anything that moves: the segmented control thumb, the tab pill, progress bars. Springs can be interrupted and reversed mid-motion.
- **`Appear`**: entrances. `rise` (8px + fade, 240ms) for results and errors, `fade` (180ms) for frequent swaps like the next quiz question. Change its `key` to replay it. It deliberately avoids Reanimated's `entering` layout animations, which detach views from the layout on the web.
- **`haptic`**: only at meaningful moments (quiz result, selection change, shutter). Fired on the same frame as the visual. No-op on the web.
- **`Segmented`** (in `ui.tsx`): the sliding two-to-four way switch used on Scan and in Settings.

Rules of thumb: no animation on things people do dozens of times without wanting to see it, exits faster than entrances, never animate from nothing (`scale(0)`), hover only for real pointers, and respect Reduce Motion everywhere. The admin panel and landing page follow the same rules in CSS (`--ease-out`, `:active` scale, `@media (hover: hover)`, `prefers-reduced-motion`).
