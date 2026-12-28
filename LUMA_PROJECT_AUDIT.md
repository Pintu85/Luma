# Luma: Project Overview and Technical Audit

Audit date: 2026-12-23. Branch: `main` in both repos (frontend `035de8e`, backend `ba74957`).

**Fixed since this audit (same day)**

- Startup migrations now run only in Development and Testing. In other environments the API refuses to start while migrations are missing, unless `Database:MigrateOnStartup=true` is set. (H-9)
- SETUP.md (both repos) has been corrected:
  - connection string name `ConnectionStrings:Default`;
  - manual migrations;
  - `Meta__FrontendUrl`;
  - Instagram and Reel scheduling being calendar-only;
  - Free and paid plan defaults;
  - public local uploads and the persistent disk they need;
  - WooCommerce being an import only.
- The code issues behind H-3 and the other findings are documented but **not yet fixed in code**.

**How this was checked**

- Code was read in both repos (frontend `d:\luma-social-studio`, backend `d:\luma-social-studio\backend`, which is a separate git repo).
- Builds and existing automated tests were run (results in section G).
- No files were changed except this report. The database was not changed by the audit itself: the tests use their own `LumaDb_Test` database.
- **No live external service was called during this audit.** Meta, Instagram, Facebook, Shopify, Razorpay, R2, Resend, Gemini, Groq, Pexels and Pixabay have only been tested against fakes in automated tests.
- Two kinds of evidence are used and kept apart:
  - **Code-verified**: the code path is connected and, where stated, covered by automated tests.
  - **Live-verified**: tested against the real external service. **Nothing in this project is live-verified.**

Status words used below:

| Status | Meaning |
|---|---|
| COMPLETE | Implemented, connected end to end, covered by tests or a browser check. No external service needed, or the external part is listed separately. |
| PARTIAL | Works in part; important pieces are missing. |
| BROKEN | Exists but fails or behaves incorrectly. |
| MISSING | Not implemented. |
| NEEDS LIVE TEST | Code is complete and tested against fakes, but depends on a real external service that has never been tested. |

---

## A. Project Overview

### Actual stack (verified from source)

| Layer | What is actually used |
|---|---|
| Frontend | React 19.3, TypeScript 7, Vite 8 (rolldown), Tailwind 3.4, Zustand 5, react-router-dom 6.30, recharts 3, framer-motion, lucide-react. Plain `fetch` (no HTTP library). A hand-written SignalR WebSocket client. Vitest 5 + jsdom for tests. **No ESLint config.** |
| Backend | ASP.NET Core on .NET 10, EF Core 10 (SQL Server), ASP.NET Identity with JWT bearer (15-minute access tokens, rotating hashed refresh tokens in `UserSessions`), SignalR, built-in rate limiter, 4 hosted background services. |
| Database | SQL Server (LocalDB `LumaDb` for development, `LumaDb_Test` for tests). 21 EF migrations. |
| Storage | Cloudflare R2 with hand-written SigV4 signing: a public bucket (publishing media, Reel exports) and a private bucket (Media Library, signed URLs). Local disk fallback in development. **Also local `wwwroot/uploads` and `wwwroot/exports`, served publicly** (see H). |
| AI | Gemini (text, images, text-to-speech) and Groq (text, Whisper speech-to-text), called through `HttpClient`. No vendor SDKs. |
| Integrations | Meta (Instagram, Facebook Pages, Marketing API for Meta Ads), Shopify (OAuth app with webhooks and sync), Razorpay (orders, subscriptions, webhooks), Resend (email), Pexels and Pixabay (stock), FFmpeg (Reel export and audio), Python rembg (background removal). |
| **Not as listed** | **WooCommerce is not an integration.** It is only a one-off product import (store URL plus consumer key and secret, first 50 products). |

### Folder structure

- **Frontend `src/`** (about 37,600 lines):
  - `pages/`: 46 files, including `admin/`, `shopify/` and `metaAds/`.
  - `components/`: 49 files.
  - `services/`: 40 API clients.
  - `store/`: 3 Zustand stores.
  - `lib/`: navigation, themes, creative rendering, utilities.
  - `data/`: demo JSON.
  - `types/`.
- **Backend `Luma.Api/`**:
  - `Controllers/`: 35 files, 37 controllers.
  - `Services/`: 40 files, including `MetaAds/` and `Notifications/`.
  - `Integrations/`: 48 files, covering Ai, Meta, Shopify, Payments, Storage, Email and more.
  - `Models/`: 21 files.
  - `Contracts/`: 14 DTO files.
  - `Data/`: DbContext, seeder, platform settings.
  - `Auth/`, `Migrations/` and `Scripts/` (`remove_bg.py`).
- **Backend `Luma.Api.Tests/`**: 29 test files and fakes, including FakeHttpHandler, FakeRazorpayServer and LumaApiFactory. Tests run against a real LocalDB.
- **Docs**: `SETUP.md` in both repos, `docs/META_FACEBOOK_SETUP.md`, `docs/SHOPIFY_SETUP.md`, `docs/AI_CONTENT_ROADMAP.md` and `PROGRESS.md`. `PROGRESS.md` is partly out of date.

### Architecture in one paragraph

The SPA talks to the API with JWTs. The API is multi-tenant: an EF global query filter scopes most tables to `Business.OwnerId == current user` or to `UserId == current user`. A business is the main tenant unit; a user can own several, up to the plan limit. AI calls go through a provider chain, Gemini first and then Groq. Credits live in an append-only ledger with a per-user SQL app lock. Plans and features are stored in the database and edited in Admin → Billing. Events from all modules go through one `AppEventService`, which writes the activity log, notifications, SignalR pushes and queued emails. Four hosted services run in the API process:

- Facebook scheduler
- Shopify sync and webhooks
- Billing maintenance
- Notification emails

---

## B. Module Inventory

| # | Module | Frontend | Backend (controllers → services) | Tables | External | Status |
|---|---|---|---|---|---|---|
| 1 | Auth and account | Login, SignUp, VerifyEmail, ForgotPassword, ResetPassword, Settings → Profile and Security | AuthController, AccountController → SessionService, AccountTokenService, AccountEmailService, UserAuditService, AccountDeletionService | AspNetUsers and roles, UserSessions, AccountTokens, UserAuditLogs | Resend | Code COMPLETE; email NEEDS LIVE TEST |
| 2 | Admin panel | /admin/* (dashboard, users, integrations, billing, media, music, analytics) | Admin, AdminAuth, AdminAccounts, AdminBilling, AdminMedia, AdminMusic, AdminAnalytics | PlatformSettings, BillingAuditLogs, and others | n/a | COMPLETE (code). Two overlapping user APIs. |
| 3 | Businesses | Business page, business switcher | BusinessesController | Businesses | n/a | PARTIAL: no onboarding redirect, blank dashboard with no business, no delete UI |
| 4 | Products and import | Products page | ProductsController, ProductImportController → ProductImportService | Products | DummyJSON, Shopify token import, WooCommerce | PARTIAL: import creates duplicates; WooCommerce currency hard-coded to USD |
| 5 | AI content (post, Reel script, chat) | PostCreator, ReelCreator, Assistant | AiController → AiService, AiPromptBuilder, PlaybookCatalog, OfferingResolver | AiUsageLogs, ContentRecords | Gemini, Groq | NEEDS LIVE TEST (code complete) |
| 6 | AI Image Studio | AiImageStudio | ImageGenerationController → ImageGenerationService, GeminiImageProvider | ImageGenerations, MediaAssets | Gemini image | NEEDS LIVE TEST |
| 7 | Media Library | MediaLibrary, MediaPicker, MediaPreview | MediaAssetsController → MediaLibraryService | MediaAssets, MediaAssetUsages | R2 private bucket | Local mode COMPLETE (browser-checked); R2 NEEDS LIVE TEST |
| 7b | Legacy uploads | Business logo, product photos, profile photo, ReelCreator video | MediaController (`/api/media`, `/api/media/video`) | none (files only) | R2 public bucket (images only) | PARTIAL: writes to public `wwwroot`, video never reaches R2, not counted in storage quota |
| 8 | Creative Studio | CreativeStudio and creative components | MediaAssets upload, BackgroundRemovalController | MediaAssets | Python rembg | PARTIAL: saving again always creates a new asset; background removal has no plan or credit check and writes to public disk |
| 9 | Reel Studio and export | ReelCreator, reel panels, Library export | ReelsController → ReelExportService | MediaAssets | FFmpeg, R2 public | NEEDS LIVE TEST / PARTIAL: no plan, credit or concurrency limit; synchronous render inside the request; local MP4s never deleted |
| 10 | Reel audio (voiceover, music, subtitles) | ReelCreator sound and subtitle panels, AdminMusic | ReelAudioController, AdminMusicController | AudioGenerations, SubtitleTracks, MusicTracks | Gemini TTS, Groq Whisper, FFmpeg | NEEDS LIVE TEST |
| 11 | Instagram connect and publish | SocialAccounts, InstagramManager, PostCreator, Library | MetaController → MetaService | MetaAccounts | Meta Graph | NEEDS LIVE TEST |
| 12 | Facebook Pages connect and publish | SocialAccounts, FacebookManager, PostCreator | FacebookController → FacebookPageService, PublicMediaResolver | FacebookPageAccounts, SocialPublishingLogs | Meta Graph, R2 public | NEEDS LIVE TEST |
| 13 | Scheduling | ScheduleModal, Calendar | FacebookController schedule endpoints, FacebookSchedulerService | FacebookScheduledPosts | Meta | Facebook posts: PARTIAL. **Instagram posts and all Reels: MISSING** (calendar entry only) |
| 14 | Content Library and Calendar | Library, Calendar | ContentController | ContentRecords (raw JSON) | n/a | PARTIAL: browser storage first, cache not per user, server save is fire-and-forget, primary key collision across users |
| 15 | Social analytics | Analytics, Dashboard, InstagramManager | AnalyticsController, MetaController insights | SocialAnalyticsSnapshots, SocialAnalyticsSyncStates | Meta insights | NEEDS LIVE TEST. `/api/analytics/*` has no plan check. |
| 16 | Shopify | /shopify/* (7 pages), Settings → Integrations | ShopifyIntegration, Shopify, ShopifyWebhook, ShopifyAi controllers → sync, mutation, analytics services, ShopifyBackgroundService | ShopifyStores, products, variants, orders, items, refunds, fulfillments, customers, sync jobs and logs, webhook events | Shopify Admin API | NEEDS LIVE TEST. Reliability gaps; no GDPR webhooks. |
| 17 | WooCommerce | Products → Import | ProductImportService.ImportWooCommerceAsync | Products | WooCommerce REST | **MISSING as an integration** (one-off import only) |
| 18 | Subscriptions and payments | Billing | PaymentController, SubscriptionController, PaymentWebhookController → PaymentService, SubscriptionService, CreditPurchaseService, BillingMaintenanceService | SubscriptionPlans, UserSubscriptions, SubscriptionHistory, PaymentOrders, PaymentWebhookEvents, CreditPackages | Razorpay | NEEDS LIVE TEST (code complete). Paid plans are seeded disabled. |
| 19 | Plan enforcement | Mostly server responses; Meta Ads pages handle it explicitly | PlanLimitService | SubscriptionPlans.Features and limits | n/a | PARTIAL (see C-12) |
| 20 | AI credits | Sidebar, Dashboard, Settings, Billing | CreditService | CreditLedgerEntries | n/a | Server COMPLETE; UI PARTIAL (maximum hard-coded to 50) |
| 21 | Notifications and Activity Center | Bell, Notifications, Activity, Settings → Notifications | NotificationsController, ActivityController, AppEventService, NotificationHub, NotificationEmailWorker | Notifications, NotificationPreferences, ActivityLogs | Resend | COMPLETE (code, tests, two-tab browser check); emails NEEDS LIVE TEST |
| 22 | Meta Ads | /meta-ads/* (5 pages), Settings card, admin plan field | MetaAdsController → 6 MetaAds services | MetaAdAccounts, MetaAdsDailyInsights, MetaAdsAuditLogs | Meta Marketing API | NEEDS LIVE TEST. Pages not yet opened in a browser. |
| 23 | Stock images | StockPhotoPicker | StockController | none | Pexels, Pixabay | NEEDS LIVE TEST |
| 24 | Email | Billing → email status and test | EmailController → EmailService | none | Resend | NEEDS LIVE TEST. **The test endpoint is open to every user** (H-1). |
| 25 | Browser-only demo mode | Whole app with `authMode='demo'` | none | localStorage | none | PARTIAL: starts with no business, so the dashboard is blank; three seed files are never used |

### Code that exists but is not reachable from the UI

- **Backend endpoints with no frontend caller:**
  - `DELETE /api/businesses/{id}` (no delete-business button)
  - `GET /api/subscription/history`
  - `GET /api/analytics/status`
  - `GET /api/reels/subtitles/{id}`
  - `GET /api/social/facebook/publishing-status/{id}` (wrapper exists, never called)
  - `GET /api/shopify/products/{id}`
  - `GET /api/shopify/inventory/low-stock` (wrapper exists, never called)
  - `GET /api/payment/packages` (same handler as `plans`)
- **Unused frontend exports:** about 25 small helpers and constants (for example `getShopifyProduct`, `listShopifyLowStock`, `fetchUnreadCount`, `titleCase`, `hexToRgb`, `APP_TAGLINE`).
- **Unused data files:** `src/data/businesses.json`, `posts.json` and `reels.json`.
- `AdminUsage.tsx` is not routed, but it is embedded in AdminDashboard, so it is reachable.
- Every frontend route is linked from the navigation.

---

## C. End-to-End Workflow Results

| # | Workflow | Result | Key findings |
|---|---|---|---|
| 1 | Register → verify email → login | NEEDS LIVE TEST (Resend) | Unverified users get a 403 at login, which is correct. **Without Resend, new users can never sign in** unless an admin marks them verified or `Auth:RequireVerifiedEmail` is turned off. Register returns 409 for an existing email, which reveals whether an address has an account. The email text says "24 hours" even though the expiry is configurable. |
| 2 | Login → business setup | PARTIAL | **No onboarding.** A new user lands on `/dashboard`, which renders `null` (blank) when there is no business (`Dashboard.tsx:175`); FacebookManager does the same. Other pages show "No business profile found". |
| 3 | Business → AI content | NEEDS LIVE TEST (code complete) | Business context is included in prompts: name, category, description, tone, audience, location, links, brand voice from the last 40 posts, playbook, product facts and photo, and Shopify data in chat. Returns 503 with no providers and 502 when all providers fail. |
| 4 | AI → credit deduction | COMPLETE (server) | Text AI checks the balance, calls the provider, then spends 1 credit only after success. The cost is **hard-coded to 1** and not configurable. Images and audio reserve credits first and refund on failure; jobs abandoned by a crash are refunded on that user's next request, not by a background sweep. No double deduction on the client. A stale local credit value of 0 can block generation in the UI even when the server has credits. Text AI has no idempotency key, so a client retry after a timeout can charge twice. |
| 5 | AI image → Media Library | NEEDS LIVE TEST | Saved to the private R2 bucket (or `App_Data` in development). Quota is checked first. One job at a time per user. Notification sent. |
| 6 | Media Library → Creative Studio | PARTIAL | Opening a saved design or an AI image works. Saving a reopened design creates a **new** asset instead of updating it. Plain library images have no "Open in Creative Studio" action. |
| 7 | Creative/Reel → video export | NEEDS LIVE TEST / PARTIAL | FFmpeg must be on the server PATH (503 otherwise). Renders synchronously for up to 300 s per request. **No plan, credit or concurrency limit**: one user can tie up the server's CPU. Output goes to `wwwroot/exports` (public) and then to R2; local files are never deleted. |
| 8 | Social connect → publish | NEEDS LIVE TEST | Instagram and Facebook OAuth, token encryption, Publishing feature check, and public media through R2 (503 without R2) are all connected. **OAuth callbacks redirect to `Meta:FrontendUrl`, which defaults to `http://127.0.0.1:5173` and has no documented env variable** (H-3). OAuth state is held in memory, so a restart or a second instance breaks connections in progress. |
| 9 | Scheduled content → background publishing | Facebook: PARTIAL. Instagram and Reels: **MISSING** | Only `FacebookSchedulerService` exists. **Scheduled Instagram posts and all scheduled Reels are never published automatically.** The UI says so in the schedule dialog, but the Calendar still shows them as "scheduled". Facebook rows can get **stuck in "publishing"** after a crash; nothing recovers them, and they then block cancel, retry and disconnect. No automatic retry. The claim on a row is not atomic, so two instances could publish twice. The plan is not re-checked at publish time. Base64 media is stored in the schedule row (up to 60 MB). No tests. |
| 10 | Shopify connect → sync | NEEDS LIVE TEST | OAuth with HMAC check, webhooks (HMAC, stored once each), queued sync, 30-minute re-sync. **A job left "running" after a crash stops that store from ever syncing again.** Webhook events stuck in "processing" or "failed" are never retried. No plan gate on Shopify itself. **Mandatory GDPR webhooks are not implemented** (they are acknowledged and ignored). |
| 11 | Subscription purchase → verify → activation | NEEDS LIVE TEST (code complete) | Signatures checked, state re-read from Razorpay, idempotent credit grants, webhook deduplication and retries, maintenance re-sync every 10 minutes. **Paid plans and credit packs are seeded disabled** until an admin enables them. Upgrades are charged in full immediately (no proration). |
| 12 | Plan → feature limits and credits | PARTIAL | **Checked:** AI text, images, audio, Shopify AI, publishing, Instagram insights, Meta Ads, and the business, social account, ad account and storage limits. **Not checked:** `/api/analytics/*`, Reel export, background removal, stock search, product import, Shopify connect, Facebook schedule update and retry, and legacy uploads (not counted in quota). **The seeded Free plan includes every feature except Meta Ads AI and Meta Ads management**, so plans differ mainly in credits until an admin edits them. Monthly credits are granted when the user next calls the API (no reset job) and roll over with no cap. |
| 13 | Admin login → management | COMPLETE (code) | Separate admin login with role check, role claims only in admin sessions, every admin controller requires the Admin role. The frontend admin guard only checks that a session exists, but the server enforces the role. There is no way to grant or comp a plan by hand. `GET /api/admin/users` is unpaged with about 3 queries per user, and it writes starting-credit rows as a side effect. |
| 14 | Notifications → real events | COMPLETE (code); emails NEEDS LIVE TEST | Events come from auth and account, credits, images, Reel export, Meta, Facebook, the scheduler, Shopify, imports, payments, subscriptions and Meta Ads. **Missing:** audio generation events, text AI events, and any reminder for Instagram schedules. |

---

## D. Database Overview

- **Size:** 49 DbSets plus the Identity tables. The migration list matches the model (`has-pending-model-changes`: none).
- **Migrations (21):**
  1. InitialCreate
  2. AddProductsAndContent
  3. AddAiUsageAndCredits
  4. AddMetaAccounts
  5. AddFacebookPagesAndSocialScheduling
  6. AddShopifyIntegration
  7. WidenFacebookPagePictureUrl
  8. MakeInstagramPerBusiness
  9. AddPlatformSettings
  10. AddUserTermsAccepted
  11. FixShopifyVariantStoreForeignKey
  12. AddPaymentOrders
  13. AddSubscriptions
  14. AddAccountManagement
  15. AddMediaLibrary
  16. AddSocialAnalytics
  17. AddImageGeneration
  18. AddReelAudio
  19. AddNotifications
  20. AddMetaAds
- **All migrations are applied to the local development database.** The tests apply them to `LumaDb_Test`.
- **Migrations run automatically at startup in every environment**, including production (`DbSeeder.cs:52`). This contradicts the SETUP.md advice to apply them by hand after a backup.
- **Tenant isolation:**
  - Global query filters on `Business.OwnerId`: businesses, products, content, Meta, Facebook, schedules, Shopify, Meta Ads.
  - Global query filters on `UserId`: media, analytics, images, audio, subtitles, Meta Ads audit.
  - Billing, AI usage, Shopify job and webhook tables are filtered by hand in code.
- **Cascades:**
  - User → Business → most business data.
  - Store → Shopify data; Order → items, refunds, fulfillments.
  - Plan → Subscription is Restrict.
  - Business → MediaAsset, Notification and ActivityLog are NoAction, and the code clears the link first.
- **Strong uniqueness rules:**
  - Ledger idempotency keys and purchase references.
  - Payment provider ids, webhook event ids, Shopify webhook ids.
  - At most one free plan.
  - Image and audio request ids.
  - Notification dedupe keys.
  - One Shopify store per business and per shop domain.
  - One Meta ad account per business.
- **Schema gaps:**
  - **`ContentRecord.Id` is a primary key chosen by the client and shared across all users.** If two users ever use the same id, the second save fails with a 500 error (`ContentController.cs:57-61`).
  - `UserId` columns have **no foreign key to AspNetUsers**: AiUsageLog, CreditLedgerEntry, PaymentOrder, UserSubscription, SubscriptionHistory, UserAuditLog, MetaAdsAuditLog, BillingAuditLog. Cleanup depends on `AccountDeletionService`. Keeping financial records without a foreign key is deliberate, but it is undocumented.
  - No foreign key on `ImageGeneration.BusinessId`/`ProductId`, `SocialPublishingLog.FacebookPageAccountId` or `ShopifyWebhookEvent.BusinessId`.
  - `BillingAuditLogs` is written but never read (no admin view).
  - `ContentRecords.DataJson` accepts any JSON up to the default 30 MB request size, with no schema.
  - Facebook schedules store base64 media in the database.
  - No retention or cleanup for notifications, activity, AI usage logs or webhook events.

---

## E. API Overview

| Area | Prefix | Notes |
|---|---|---|
| Auth | `/api/auth` | Rate limited (auth 10/min, email 5 per 15 min, refresh 60/min) |
| Account | `/api/account` | Sessions, activity, delete account |
| Businesses, products, content | `/api/businesses`, `/api/businesses/{id}/products`, `/api/content` | Content stored as raw JSON |
| AI | `/api/ai`, `/api/ai/images`, `/api/shopify/ai` | Per-user AI rate limit, 12/min by default |
| Reels and audio | `/api/reels` | Export (FFmpeg), voiceover, subtitles, music library |
| Media | `/api/media/assets` (Media Library), `/api/media` (legacy), `/api/images/remove-background`, `/api/stock` | Two upload paths |
| Social | `/api/meta` (Instagram), `/api/social/facebook` | OAuth callbacks are anonymous with state checks |
| Analytics | `/api/analytics`, `/api/admin/analytics` | |
| Shopify | `/api/integrations/shopify`, `/api/shopify`, `/api/webhooks/shopify` | Webhook HMAC checked |
| Billing | `/api/payment`, `/api/subscription`, `/api/payment/webhook` | Webhook HMAC checked, event deduplication |
| Notifications | `/api/notifications`, `/api/activity`, hub `/hubs/notifications` | Single-use 60-second tickets for the WebSocket |
| Meta Ads | `/api/meta-ads` | Plan features meta_ads, meta_ads_ai, meta_ads_manage |
| Admin | `/api/admin/*` | Admin role on every controller |
| Email | `/api/email` | **`POST test` has no admin check and no rate limit** |
| Health | `/api/health` | Anonymous |

- **Contract check:** every `/api/...` path used by the frontend exists in the backend with the same HTTP verb. Spot checks of request and response fields found no mismatches in auth, payments, subscriptions, AI, media upload, Facebook publish and schedule, notifications, Shopify order actions or analytics.
- **Duplicated integration code:**
  - Four separate Meta Graph callers: MetaService, FacebookPageService, MetaAdsGraph, and the insights services.
  - Two Instagram insights paths: `/api/meta/insights` and `/api/analytics`.
  - Two admin user APIs: `/api/admin/users` (unpaged) and `/api/admin/accounts` (paged).
  - Two upload paths.
- **Meta API version drift:** `MetaOptions.GraphBaseUrl` and `OAuthBaseUrl` hard-code v26.0 for Instagram. `META_GRAPH_API_VERSION` only changes Facebook Pages and Meta Ads, so the modules can end up on different versions. Meta's newest version is v27.0.
- **Error messages:** `EmailController` returns raw exception text (`ex.Message`). Other controllers map errors to safe messages.

---

## F. Frontend Overview

- **Routes:**
  - Public: login, sign-up, verify email, forgot password, reset password, admin login.
  - Admin (7 routes) under AdminLayout.
  - 31 protected routes under AppLayout.
  - Every route is in the navigation.
- **Modes:**
  - `authMode`: `api` (real) or `demo` (browser only).
  - `dataMode`: `real` or `demo`.
  - With `dataMode=real`, **no production screen shows invented numbers**. Analytics, Shopify and Meta Ads refuse demo data explicitly.
  - A signed-in user can switch to "Demo data" in Settings. Samples are labelled, but posts and reels created in that mode are silently overwritten at the next sync, and business edits go to local storage instead of the API.
- **Storage:**
  - Access and refresh tokens are kept in `localStorage` ("remember me") or `sessionStorage`. There are no httpOnly cookies, so an XSS bug could steal sessions.
  - Cached `luma:*` keys (settings including name and email, businesses, posts, reels, chat) are **not per user and are not cleared on logout**.
- **UI connection gaps:**
  - No onboarding or "create your first business" step; the dashboard is blank without a business.
  - **Credit maximum hard-coded to 50** in `Dashboard.tsx:290`, `Sidebar.tsx:32` and `Settings.tsx:87`, so plans with more credits show wrong bars and "of 50" text.
  - The footer in `AppLayout.tsx:64-66` says content "stays in this browser" even in API mode.
  - Plan restrictions are shown only as generic errors, except on the Meta Ads pages.
  - No Media Library entry for logos, product photos or Reel uploads, because they use the legacy upload path.
  - No delete-business UI and no subscription history view.
- **Loading and error states:**
  - Good on Shopify, Meta Ads, Media Library, Notifications, Activity, Analytics, Social Accounts, Billing, AdminBilling and AdminUsers.
  - Weak on Dashboard (no loading state; insights errors are swallowed), Assistant, Settings (toasts only) and the admin dashboard (one failed call blanks all four panels).
- **Size:** largest pages are PostCreator (1,700 lines) and ReelCreator (1,655). The production bundle is a single 1.9 MB JS chunk (525 kB gzipped) with no code splitting.
- **Duplication:** a token helper is copied in 8 services; there are two refresh-token rotators (user and admin).
- **Lint:** no ESLint configuration exists, so nothing is linted.

---

## G. Testing Results

### Results from this audit

| Check | Command | Result |
|---|---|---|
| Backend build | `dotnet build Luma.Api.Tests` | **Succeeded**: 0 errors, 13 warnings (xUnit analyzer style warnings in tests) |
| Backend tests | `dotnet test` (full suite, LocalDB) | **379 passed, 2 failed, 381 total** (12 min 44 s) |
| Frontend type check | `tsc --noEmit -p .` | **Passed**, no errors |
| Frontend unit tests | `vitest run` | **43 passed, 1 failed, 44 total**; 2 of 9 files failed |
| Frontend build | `npm run build` | **Succeeded**, with a large-chunk warning (1.9 MB) |
| Frontend lint | `eslint .` | **Not possible**: no ESLint config exists |
| Migrations | `dotnet ef migrations has-pending-model-changes` | No pending model changes |

### The failures, and why

1. **Backend:** `AiFailureTests.Status_WithEmptyKeys_ReportsNotConfigured` and `PostCopy_WithEmptyKeys_Returns503`. The tests set empty AI keys, but the API also loads `backend/Luma.Api/.env`, which holds real keys on this machine and overrides them. This is a **test isolation bug**, not an app bug. The tests pass on a machine without that `.env`.
2. **Frontend:** `aiService.test.ts` fails to load. Its `vi.mock('@/services/authService')` does not provide the newer `onSessionEnded` export, so the test is out of date.
3. **Frontend:** `spendCredit.test.ts` expects credits to fall from 5 to 4 in demo mode. The code now also checks `dataMode`, which the test does not set, so the test is out of date. The behaviour is intended.

### Coverage gaps (no automated tests)

- `FacebookSchedulerService` (background publishing)
- `ShopifyBackgroundService`
- `BillingMaintenanceService`
- Background removal
- `/api/content`
- `/api/stock`
- `/api/meta/publish-reel`
- Legacy `/api/media` uploads
- Products CRUD on its own
- The WooCommerce import (only an SSRF test)
- An actual FFmpeg render assertion
- No frontend page, route, auth or Billing tests

### Live tests still required (none done)

Each of these needs one real test before launch:

- Gemini text, image and TTS
- Groq text and Whisper
- Meta: Instagram and Facebook OAuth, publishing and insights
- Meta Marketing API
- Shopify OAuth, webhooks and sync
- Razorpay orders, subscriptions, webhooks and refunds
- R2 public and private buckets
- Resend
- Pexels and Pixabay
- FFmpeg on the production host
- Python rembg

---

## H. Critical Issues

Ordered by impact.

1. **Security: `POST /api/email/test` is open to every signed-in user** (`EmailController.cs:11,31`), with no admin role and no rate limit. Anyone can make your Resend sender email any address, which risks your sending reputation and Resend account. It also returns raw exception text.
2. **Scheduled Instagram posts and all scheduled Reels are never published.** Only Facebook posts have a background publisher. The schedule dialog says so, but the Calendar shows them as scheduled, and there is no reminder notification.
3. **OAuth callbacks redirect to localhost in production.** `Meta:FrontendUrl` defaults to `http://127.0.0.1:5173` and has no env mapping or documentation. This breaks Instagram, Facebook and Meta Ads connections unless `Meta__FrontendUrl` is set.
4. **Background jobs can stop for good:**
   - Facebook schedules stuck in "publishing" after a restart are never recovered, and they block cancel, retry and disconnect.
   - Shopify sync jobs stuck in "running" stop that store from syncing forever.
   - Job claims are not atomic, so a second API instance can publish twice.
5. **Files on the server's local disk are served publicly:**
   - Legacy uploads (logos, product photos, profile photos, Reel videos), background-removal output and Reel exports go to `wwwroot/uploads` and `wwwroot/exports`. `UseStaticFiles` serves them with no auth and nothing cleans them up.
   - Videos never reach R2, so they disappear on hosts with temporary disks or more than one instance.
   - These files are not counted in storage quotas.
6. **Plans do not limit much by default:**
   - The seeded Free plan has nearly every feature, and paid plans and credit packs are seeded disabled.
   - Reel export (up to 5 minutes of CPU per request), background removal, `/api/analytics/*`, product import, stock search and Shopify connect have no plan check. Reel export and background removal also have no credit check.
7. **New users land on a blank dashboard.** There is no onboarding step to create the first business. The browser-only demo has the same problem, because it starts with zero businesses.
8. **Without Resend, nobody can sign up.** Email verification is required by default.
9. **Migrations run automatically at startup in production**, with no backup step.
10. **Required compliance callbacks are missing:**
    - Shopify GDPR webhooks (`customers/data_request`, `customers/redact`, `shop/redact`) are acknowledged but do nothing, while customer emails and phone numbers are stored. Shopify requires these for public apps.
    - There is no Meta data-deletion or deauthorize callback, which Meta App Review expects.
11. **Content ids collide across users** (`ContentRecord` primary key). This causes a 500 error and could block saves.
12. **Only one API instance can run.** OAuth state, Meta Ads pending sessions, SignalR tickets and connections, caches and local files are all held in one process.
13. **Browser data is not per user.** The cache (name, email, businesses, posts) is not cleared on logout. Tokens are in Web Storage.
14. **The UI shows a hard-coded maximum of 50 credits**, which is wrong for paid plans.
15. **WooCommerce is advertised in the stack but is only a product import:** first 50 products, USD only, duplicates on every re-import.

---

## I. Module-by-Module Action Plan

Recommended order. Each item is small and keeps existing behaviour.

1. **Security and configuration (start here)**
   - Restrict `/api/email/test` to admins, rate-limit it and stop returning exception text.
   - Map `META_FRONTEND_URL` (or reuse `APP_FRONTEND_URL`) for `Meta:FrontendUrl` and document it.
   - Make the Instagram Graph base URL use `META_GRAPH_API_VERSION`.
   - Decide whether startup migrations should be switched off in Production.
2. **Background jobs**
   - Recover stuck "publishing" and "running" rows after a timeout.
   - Claim rows atomically with a conditional update.
   - Add automatic retry with backoff for Facebook schedules and failed Shopify webhook events.
   - Add tests for the three untested hosted services.
3. **Scheduling**
   - Build an Instagram scheduled publisher, reusing the Facebook scheduler pattern, the media resolver and MetaService.
   - Add Reel scheduling for Instagram and Facebook.
   - Until then, show "reminder only" clearly in the Calendar and send a reminder notification at the scheduled time.
4. **Storage and uploads**
   - Move legacy `/api/media` and `/api/media/video` to the Media Library (private R2) or at least to R2.
   - Stop serving `wwwroot/uploads` publicly.
   - Delete local Reel exports after upload.
   - Count these files in storage quotas.
5. **Plans and credits**
   - Add plan checks to `/api/analytics/*`, Reel export, background removal, product import and Shopify connect.
   - Add a concurrency limit, and optionally a credit cost, for Reel export.
   - Make the text-AI credit cost configurable.
   - Decide the Free plan's real feature set.
   - Replace the hard-coded 50 in the UI with plan and server values.
6. **Onboarding and businesses**
   - Redirect users with no business to a "create your business" step, and show an empty state instead of `null` on Dashboard and FacebookManager.
   - Add delete-business UI.
   - Fix the misleading footer text.
7. **Content and Calendar**
   - Make the content key unique per business (or validate ids server-side), so different users can never collide.
   - Retry or report failed content saves.
   - Clear per-user caches on logout.
8. **Shopify**
   - Implement the GDPR webhooks.
   - Add stuck-job recovery (see 2).
   - Live-test OAuth, webhooks and protected customer data access.
9. **Meta (Instagram, Facebook, Ads)**
   - Add a data-deletion callback.
   - Run live tests with your own app in development mode.
   - Prepare App Review screencasts.
   - Open the Meta Ads pages in a browser.
10. **Email and auth**
    - Live-test Resend.
    - Consider a neutral response on register for existing emails.
    - Read the "24 hours" in the email text from configuration.
11. **WooCommerce**
    - Decide whether to keep it as an import only (then fix duplicates and currency, and stop calling it an integration) or build a real connection.
12. **Tests and tooling**
    - Fix the two outdated frontend tests and the backend `.env` leak in AI tests.
    - Add an ESLint config.
    - Add code splitting for the 1.9 MB bundle.
    - Add page-level smoke tests for login, billing and post creation.
13. **Clean-up**
    - Merge the two admin user APIs (and page `/api/admin/users`).
    - Remove unused seed files and exports.
    - Share one token helper in the frontend.
    - Update `PROGRESS.md`.

---

## J. Final Launch Readiness

**Honest assessment: not ready for a public launch. Suitable for a closed beta with a small group, on a single server, after the items marked "start here" are fixed.**

- **What is solid (code-verified):**
  - Authentication and sessions.
  - Tenant isolation.
  - The credit ledger.
  - Payment and subscription logic (signature checks, idempotency, server-side state).
  - Media Library in local mode.
  - Notifications.
  - The frontend and backend contracts match.
  - 379 of 381 backend tests pass; the 2 failures are a test setup problem.
  - The frontend type-checks and builds.
- **What blocks a real launch:**
  - **Zero live integration tests.** Every AI provider, Meta, Shopify, Razorpay, R2 and Resend path has only been tested against fakes.
  - The open email endpoint.
  - OAuth redirects defaulting to localhost.
  - Instagram and Reel scheduling missing.
  - Background jobs that can stall permanently.
  - Public local uploads.
  - Plan defaults that do not limit features.
  - Missing Shopify and Meta compliance callbacks.
- **External approvals still needed:**
  - Meta App Review and Business Verification (Instagram and Facebook permissions; `ads_read` and `ads_management` for other people's ad accounts).
  - Shopify app review and protected customer data approval.
  - Razorpay live keys.
  - A verified Resend domain.
- **Infrastructure assumptions:** one API instance only (in-memory state), FFmpeg and Python installed on the host, and a persistent disk until legacy uploads move to R2.

Rough readiness by area, based on code only:

| Area | Readiness |
|---|---|
| Auth, accounts, admin | High |
| Payments and subscriptions | High in code; needs a live test-mode run |
| AI content, images, audio | Medium-high in code; needs live keys |
| Media Library and Creative Studio | Medium (legacy upload path) |
| Publishing | Medium for Facebook, Low for Instagram scheduling |
| Shopify | Medium (reliability and compliance gaps) |
| Analytics and Meta Ads | Medium in code; needs live Meta access |
| WooCommerce | Low (import only) |
