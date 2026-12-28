# Luma setup guide: what you need to set up

This guide lists everything you have to set up yourself, module by module. Code alone does not give you these things: accounts, keys, buckets, webhooks and server tools.

The same file sits in both repos:
- frontend: `luma-social-studio/SETUP.md`
- backend: `Luma-API/SETUP.md`

Edit both copies when anything changes.

Status words used below:
- **Required**: the app will not start, or a core flow breaks, without it.
- **Optional**: the feature stays off, and the app says so, until you add it.
- **Verified live**: tested against the real external service.
- **Not verified live**: only tested with mocks or in local mode. Test it yourself before you rely on it.

---

## 1. Where settings go

| Where | What |
|---|---|
| `Luma-API/Luma.Api/.env` (or its parent folder) | Backend keys. Copy `.env.example` and fill in what you have. **Never commit `.env`.** |
| `Luma-API/Luma.Api/appsettings.json` | Non-secret settings: `Auth`, `RateLimits`, `MediaLibrary`, `Cors:AllowedOrigins`. Override any of them with env vars, for example `Auth__AccessTokenMinutes=15`. |
| **Admin > Integrations** (in the app) | Most provider keys can be saved here instead of `.env`: Gemini, Gemini image generation, Cloudflare image generation, text to speech, speech to text, Groq, Pexels, Pixabay, Meta, Shopify app, Email, Payment and R2. Saved values override `.env`. They are stored encrypted with `SOCIAL_TOKEN_ENCRYPTION_KEY`. |
| **Admin > Billing** (in the app) | Plans, prices, credits, storage limits and credit packs. |
| `luma-social-studio/.env` | Frontend: `VITE_API_URL`, and optionally `VITE_DEMO_EMAIL`/`VITE_DEMO_PASSWORD` for the demo button. |

---

## 2. Machine prerequisites

| Tool | Needed for | Notes |
|---|---|---|
| .NET 10 SDK | Backend | `dotnet --version` |
| SQL Server or LocalDB | Database | Development uses `(localdb)\LumaLocal`. Set `ConnectionStrings:Default` for production (env var `ConnectionStrings__Default`). |
| Node.js 20+ and npm | Frontend | `npm install`, then `npm run dev` or `npm run build` |
| `dotnet-ef` tool | Running migrations | `dotnet tool install --global dotnet-ef` |
| **FFmpeg** and **ffprobe** on PATH | Reel export (MP4), Reel audio mixing, audio upload checks | Without it, Reel export fails with a clear error. On Windows: `winget install Gyan.FFmpeg`. On Linux: `apt install ffmpeg`. |
| **Fonts** | Reel export captions | **The code currently looks only in Windows font paths** (`C:/Windows/Fonts/segoeui*.ttf`, `arial*`, `calibri*`). On a Linux server, Reel export needs a code change to add a font path such as DejaVu or Noto. This is a known gap. |
| **Python 3 + rembg** | Background removal in Creative Studio | `pip install "rembg[cpu]"`. Set `PYTHON_PATH` if `python` is not on PATH. The script is `Luma.Api/Scripts/remove_bg.py`. The first run downloads a model, about 170 MB. |

---

## 3. Module by module

### 3.1 Core API and authentication (**Required**)

| Setting | What to do |
|---|---|
| `JWT_KEY` | Required. Use 32+ random bytes: `openssl rand -base64 48`. The API refuses to start without it. |
| `SOCIAL_TOKEN_ENCRYPTION_KEY` | Required outside Development: `openssl rand -base64 32`. It encrypts stored social tokens and admin-saved keys. **Do not change it later**, or saved tokens and keys can no longer be read. |
| `LUMA_ADMIN_EMAIL` / `LUMA_ADMIN_PASSWORD` | The admin account created at startup. The password needs 12+ characters outside Development. |
| `LUMA_DEMO_EMAIL` / `LUMA_DEMO_PASSWORD` | The demo account. Created only in Development or Testing. |
| `Cors:AllowedOrigins` (appsettings) | Add your real frontend URL, for example `https://app.example.com`. |
| `VITE_API_URL` (frontend `.env`) | The backend URL, for example `https://api.example.com`. |

Notes:
- After this release reaches production, every user has to **sign in again once**, because sessions now use refresh tokens.
- Rate limits are per IP address. If the API runs behind a proxy or load balancer, it currently sees the proxy's IP. **Forwarded-headers handling is not configured yet.** Add it before you rely on the limits in production.

### 3.2 Database and migrations (**Required**)

- Development and Testing migrate automatically at startup.
- **Production (and any other environment) does not migrate automatically.** If migrations are missing, the API logs which ones and **refuses to start**, so it never runs against an out-of-date database.
- To migrate at startup anyway (for example on a small test server), set `Database:MigrateOnStartup=true` (env var `Database__MigrateOnStartup=true`). `false` turns it off in Development too.
- Apply migrations by hand after you take a backup, then start the new API version:
  ```
  cd Luma-API/Luma.Api
  dotnet ef database update --connection "<production connection string>"
  ```
  Or generate a script, review it, then run it:
  ```
  dotnet ef migrations script <last-applied> --idempotent -o migrate.sql
  ```
- The newest migrations are:
  - `AddPaymentOrders`, `AddSubscriptions`: billing.
  - `AddAccountManagement`: email verification, refresh tokens, lockout, account deletion.
  - `AddMediaLibrary`: media assets and usage. It also sets plan storage limits: free plans 500 MB, paid plans 10 GB, but only where the limit is still unset.
  - `AddSocialAnalytics`: daily analytics snapshots and sync health per connected account.
  - `AddImageGeneration`: AI image history. It also adds the `ai_images` feature to every existing plan.
  - `AddReelAudio`: voiceover history, subtitle tracks, the admin music library and audio length on media items. It also adds the `ai_audio` feature to every existing plan.
  - `AddNotifications`: notifications, notification preferences and the activity log. New tables only.
  - `AddMetaAds`: Meta ad accounts, saved daily ad figures and the ads audit log. It adds the `meta_ads` feature to every plan, `meta_ads_ai` to paid plans, `meta_ads_manage` to professional and business, and a max ad accounts limit per plan (1, 3 for professional, 10 for business).
- All of these are additive. None of them drop data.

### 3.3 AI content (Gemini / Groq) (**Optional**, but the main feature)

- `GEMINI_API_KEY`: free key from Google AI Studio (aistudio.google.com).
- `GROQ_API_KEY`: free key from console.groq.com. Used as the fallback.
- Neither is a paid API. With no key, AI generation reports that it is not configured.
- AI **image** generation is separate and paid. See section 3.14.
- `OPENROUTER_API_KEY` is reserved and unused.

### 3.4 Stock images (**Optional**)

- `PEXELS_API_KEY` from pexels.com/api, and `PIXABAY_API_KEY` from pixabay.com/api/docs. Both are free.

### 3.5 Instagram and Facebook publishing (Meta) (**Optional**)

- Follow **[docs/META_FACEBOOK_SETUP.md](docs/META_FACEBOOK_SETUP.md)** for the app, permissions and review steps.
- Env vars:
  - `META_APP_ID`, `META_APP_SECRET`
  - `META_REDIRECT_URI` (Instagram callback)
  - `FACEBOOK_REDIRECT_URI` (Pages callback)
  - `META_GRAPH_API_VERSION` (default `v26.0`). It changes Facebook Pages and Meta Ads only. Instagram uses `Meta:GraphBaseUrl` and `Meta:OAuthBaseUrl`, which default to v26.0; set `Meta__GraphBaseUrl` and `Meta__OAuthBaseUrl` if you change the version.
  - **`Meta__FrontendUrl`**: the public web app URL (for example `https://app.example.com`). After a user signs in with Instagram, Facebook or Meta Ads, Meta returns to the API, and the API sends the user on to this URL. **It defaults to `http://127.0.0.1:5173`, so production connections break if it is not set.** It is separate from `APP_FRONTEND_URL`.
- Add both callback URLs to the Meta app's valid OAuth redirect URIs.
- **Scheduling:** only **Facebook Page posts** are published automatically at the scheduled time (section 3.12). **Instagram posts and all Reels (Instagram and Facebook) are not.** Their schedule is a calendar plan: the user opens the item and presses Publish.
- Publishing **also needs R2 with a public bucket** (section 3.9), because Meta downloads the media from a public HTTPS URL.

### 3.6 Shopify (**Optional**)

- Follow **[docs/SHOPIFY_SETUP.md](docs/SHOPIFY_SETUP.md)**.
- Env vars: `SHOPIFY_CLIENT_ID`, `SHOPIFY_CLIENT_SECRET`, `SHOPIFY_REDIRECT_URI`, `SHOPIFY_API_VERSION`, `SHOPIFY_FRONTEND_URL`, `SHOPIFY_WEBHOOK_CALLBACK_URI`.
- **WooCommerce is not an integration.** Products > Import can copy products once from a WooCommerce store, using its URL plus a consumer key and secret typed in for that import. Only the first 50 products are imported, prices are treated as USD, and importing again creates duplicates. Nothing is stored or synced: there are no orders, webhooks or background sync.

### 3.7 Email (Resend, with Gmail SMTP fallback) (**Required for sign-up in production**)

Email powers sign-up verification, password reset and email-change links. With the default `Auth:RequireVerifiedEmail=true`, **new users cannot sign in until they verify**. Without email set up, an admin must mark each user as verified in Admin > Users.

To set it up:
1. Create a Resend account and **verify your sending domain**: add its DNS records.
2. Set `RESEND_API_KEY` and `RESEND_FROM_EMAIL`, for example `Luma <hello@yourdomain.com>`.
3. Set `APP_FRONTEND_URL` to the public web app URL. Email links are built from it.

**Without a domain: Gmail SMTP fallback.** Luma tries Resend first. If Resend is not set up, or a send fails, the email goes through SMTP instead. For example, Resend's test mode only delivers to the Resend account owner until a domain is verified. Gmail works well for small volumes: about 500 emails a day, sent as your Gmail address.
1. Turn on 2-Step Verification for the Gmail account. Then go to Google Account → Security → **App passwords**, create one named "Luma", and copy the 16 characters.
2. Set `SMTP_USERNAME` to the full Gmail address and `SMTP_PASSWORD` to the app password (spaces are ignored). `SMTP_HOST` defaults to `smtp.gmail.com`, `SMTP_PORT` to 587 (STARTTLS). `SMTP_FROM_EMAIL` defaults to the username. Gmail always sends as the signed-in account.
3. These can also be saved in Admin > Integrations > "Email (Resend, with Gmail SMTP fallback)". The card shows which route is active.

Keep both: once a domain is verified in Resend, Resend handles everything and SMTP only covers Resend outages. Test hosts (`ASPNETCORE_ENVIRONMENT=Testing`) never use SMTP, so tests cannot send real email.

**Not verified live:** the tests use a fake email sender.

### 3.8 Payments: subscriptions and credits (Razorpay) (**Optional**)

1. Create a Razorpay account. Use **test keys** (`rzp_test_…`) first.
2. Set `RAZORPAY_KEY_ID` and `RAZORPAY_KEY_SECRET`.
3. Go to Razorpay Dashboard > Webhooks and add the URL `https://<api>/api/payment/webhook`:
   - Set a secret and copy it into `RAZORPAY_WEBHOOK_SECRET`.
   - Subscribe to `subscription.*`, `payment.captured`, `payment.failed`, `order.paid` and `refund.processed`.
   - The webhook needs a public HTTPS API URL. On a local machine, use a tunnel.
4. In **Admin > Billing**, check the plans, prices, credits, storage limits and credit packs, then enable the ones to sell.
   - **Paid plans and credit packs are created disabled.** Nobody can buy anything until you enable them.
   - **The Free plan is created with almost every feature turned on** (everything except Meta Ads AI and Meta Ads campaign management), so out of the box paid plans differ mainly in credits and limits. Untick the features Free users should not get.

Notes:
- Without keys, checkout says payments are not configured. It never fakes a successful payment.
- **Not verified live:** signatures and webhooks were tested with test signatures only. Run a full test-mode purchase and a webhook delivery before going live.

### 3.9 Storage: Cloudflare R2 (**Required in production** for publishing and the Media Library)

You need **two buckets** in one R2 account:

| Bucket | Env var | Public access | Used for |
|---|---|---|---|
| Public bucket | `R2_BUCKET_NAME` + `R2_PUBLIC_BASE_URL` | **On** (r2.dev or a custom domain, HTTPS) | Media that Meta must download when publishing: post images, exported Reels |
| Private bucket | `R2_PRIVATE_BUCKET_NAME` | **Off** (never enable it) | The Media Library. Files open only through signed links that expire after 15 minutes (`MediaLibrary:SignedUrlMinutes`). |

Steps:
1. Cloudflare dashboard > R2: create both buckets.
2. Public bucket only: enable the public r2.dev URL or connect a custom domain. Put that HTTPS URL in `R2_PUBLIC_BASE_URL`.
3. Create an R2 API token with **Object Read & Write on both buckets**. Set `R2_ACCOUNT_ID`, `R2_ACCESS_KEY_ID` and `R2_SECRET_ACCESS_KEY`.
4. Set `R2_PRIVATE_BUCKET_NAME`. Do not reuse the public bucket's name.
5. You can also enter all of these in Admin > Integrations > Cloudflare R2. The status there shows whether the Media Library is on.

Notes:
- Without a private bucket, the Media Library is **off outside Development**. In Development, files go to `Luma.Api/App_Data/media-library` (gitignored). That folder is for local testing only.
- **Some files still go to the API server's own disk**, in `Luma.Api/wwwroot`:
  - `wwwroot/uploads/{user}`: business logos, product photos, profile photos, Reel source videos and background-removal results (the older upload path, not the Media Library);
  - `wwwroot/exports/{user}`: exported Reels (a copy also goes to the public bucket when R2 is set up).
- These files are **public**: anyone with the link can open them. They are not counted in storage limits and are never cleaned up. Videos are never copied to R2.
- So the API host needs a **disk that keeps files across restarts and deploys**, and **only one API instance** should run. Hosts with temporary disks lose these files.
- **Not verified live:** the R2 code was tested with a mocked R2. Before production, upload, preview, download and delete one file against your real buckets.

### 3.10 Media Library (**needs the R2 private bucket**)

- Limits are in `appsettings.json` under `MediaLibrary`:

  | Setting | Default |
  |---|---|
  | `MaxImageMb` | 15 |
  | `MaxVideoMb` | 100 |
  | `SignedUrlMinutes` | 15 |
  | `LargeFileMb` (admin "large files" threshold) | 50 |

- Per-plan storage limits are set in **Admin > Billing > plan > Storage limit**. 0 means no limit.
- Accepted files are JPG, PNG and WebP images, and MP4, MOV and WebM videos. The type is checked from the file's bytes.
- Known limits right now:
  - Older uploads made before this feature are not moved into the library.
  - Videos have no thumbnails.
  - There are no folders or collections.
  - Usage tracking covers Creative Studio designs and Reel exports only.

### 3.11 Creative Studio and Reel Studio

- Creative Studio background removal needs Python and rembg (section 2).
- Reel export needs FFmpeg and, on Linux, the font fix (section 2).
- "Save to library" in both studios needs the Media Library (section 3.10).

### 3.12 Background jobs (scheduling, Shopify sync, billing)

- Four jobs run inside the API process, with no separate worker:
  - publishing scheduled Facebook Page posts (**not** Instagram posts or Reels: those schedules are calendar plans only, see section 3.5);
  - Shopify sync;
  - billing maintenance, such as subscription expiry and "ends soon" reminders;
  - sending notification emails (section 3.16).
- **Keep the API running.** On a host that sleeps idle apps, these jobs stop too.
- If you run more than one API instance, check for double publishing before you scale out.

### 3.13 Social media analytics (**needs Meta**, section 3.5)

The Analytics page (`/analytics`) and the admin **Social health** page read Meta insights with the tokens Luma already stores. There are no new env vars.

Meta permissions:

| Permission | Used for | Status |
|---|---|---|
| `instagram_basic`, `instagram_manage_insights`, `pages_read_engagement` | Instagram account and post insights | Already requested by the Instagram connect flow |
| `read_insights` | Facebook Page insights | **New**: added to the Facebook Page connect flow |
| `pages_read_engagement` | Facebook post reactions, comments, shares | Already requested |

What you need to do:
1. In your Meta app, make sure `read_insights` and `instagram_manage_insights` are added. For accounts you don't own or manage, they need **Advanced Access, which requires Meta App Review**. Follow **[docs/META_FACEBOOK_SETUP.md](docs/META_FACEBOOK_SETUP.md)** for the review steps.
2. **Users must reconnect their Facebook Pages once** so Meta grants `read_insights`. Until they do, Meta returns empty Page insights, and Analytics shows "No insights from Meta" with a Reconnect link.
3. Optional: change the cache settings in `appsettings.json` under `Analytics`:

   | Setting | Default | Meaning |
   |---|---|---|
   | `CacheMinutes` | 30 | How long results are reused before Meta is asked again |
   | `StaleCacheHours` | 24 | How long the last good result is kept, shown as stale when Meta fails |
   | `MinRefreshSeconds` | 60 | A manual Refresh sooner than this returns the saved result |
   | `MaxContentPerAccount` | 50 | Most recent posts checked per account and range |

Meta's limits that you will see in the app:
- Instagram keeps account metrics for 90 days. Daily new followers cover the last 30 days only and need 100+ followers. Older days appear only if Luma stored them earlier as snapshots.
- Facebook Page Insights keep 2 years of data and need a Page with 100+ likes.
- Meta removed `impressions` (Instagram) and `page_impressions`/`page_fans` (Facebook). Luma uses the replacement metrics (`views`, `page_media_view`, `page_follows`).

**Not verified live:** the tests use a fake Meta API. With a real account, check that the numbers on `/analytics` match Instagram's and Facebook's own insights screens.

### 3.14 AI Image Studio (**Optional**, paid API, needs the Media Library)

The AI Image Studio (`/image-studio`) makes marketing images with a **Gemini image model**. It has its own key and settings, kept apart from the text AI in section 3.3. Groq and Gemini text models are never used to make images.

**Image output is a paid API. There is no free tier.** Google charges per image, for example about $0.034 per 1K image on `gemini-nano-banana-2.1` (Google's list price on 2026-12-22; check the current price). Luma charges users **5 credits per image** on every plan.

| Setting | Where | What to do |
|---|---|---|
| `GEMINI_IMAGE_API_KEY` | `.env`, or Admin > Integrations > "AI image generation (Gemini)" | A Google AI Studio key on a Google Cloud project **with billing enabled**. It can be a different key from `GEMINI_API_KEY`. Without it the page says image generation is not set up. |
| `GEMINI_IMAGE_MODEL` | `.env` or Admin > Integrations | Default `gemini-nano-banana-2.1` (stable). `gemini-nano-banana-3` is newer. It must be an image model. |
| `ImageGeneration:CreditsPerImage` | appsettings | Default 5. This is the only place the price is set. The browser never sends a price. |
| `ImageGeneration:TimeoutSeconds` | appsettings | Default 120 |
| `ImageGeneration:MaxReferenceImages` | appsettings | Default 3: a product photo plus Media Library images |

**Free option: Cloudflare Workers AI (recommended for testing and small volumes).** Luma can make images with FLUX.1 [schnell] (`@cf/black-forest-labs/flux-1-schnell`) on Cloudflare Workers AI instead of Gemini. With `IMAGE_PROVIDER=auto` (the default), Cloudflare is used whenever it is set up.

| Setting | Where | What to do |
|---|---|---|
| `CLOUDFLARE_AI_API_TOKEN` | `.env`, or Admin > Integrations > "AI image generation (Cloudflare Workers AI, free)" | Cloudflare dashboard → My Profile → API Tokens → Create Token → **Workers AI** template (Workers AI Read + Edit), limited to your account. |
| `CLOUDFLARE_ACCOUNT_ID` | `.env` or Admin > Integrations | Optional. When empty, `R2_ACCOUNT_ID` is used (the same Cloudflare account). |
| `IMAGE_PROVIDER` | `.env` or Admin > Integrations | `auto` (default), `cloudflare` or `gemini`. |
| `CLOUDFLARE_AI_DAILY_NEURON_BUDGET` | `.env` or Admin > Integrations | Luma's own daily cap. Default 8000. It is never allowed above the free 10,000. |
| `CLOUDFLARE_AI_IMAGE_MODEL` | `.env` | Default `@cf/black-forest-labs/flux-1-schnell`. Only change it to a text-to-image model that takes `prompt` and `steps`. |

Cost and limits:
- **Price.** Workers AI is billed in "neurons". FLUX.1 [schnell] costs 4.80 neurons per 512x512 tile plus 9.60 per step, so one 1024x1024 image at 4 steps is about **58 neurons**. The free allowance is **10,000 neurons a day** (about 170 images). It resets at 00:00 UTC (5:30 AM India time).
- **No surprise charges on the Free plan.** On the Workers **Free** plan, use beyond the allowance cannot be billed: Cloudflare refuses requests with error 3036 until the reset. Luma shows "free allowance used up" and refunds the credits. Check the plan in the Cloudflare dashboard → Workers & Pages → Plans. It must say **Free**. Upgrading to Workers Paid makes overage billable (about $0.011 per 1,000 neurons).
- **Luma's own cap.** Before every Cloudflare call, Luma estimates today's use from its own image records and stops at `DailyNeuronBudget` (default 8000). Failed requests count too, to stay on the safe side. When the cap is reached, users see "Today's free AI image limit has been reached", no credits are used, and Cloudflare is not called. Admins get a notification and an email once a day at 80% of the cap and again when it is reached.
- **Where to see use.** Admin > Integrations shows today's estimate, the cap and the images left. This is an estimate that only counts images made by Luma. The Cloudflare dashboard (AI → Workers AI) shows the real figure, including any other Workers AI use on the account.
- **What the model can't do.** It makes square (1:1) images only and takes no reference images. So with Cloudflare, the Studio offers 1:1 only, hides "Use the product photo" and reference images, and turns off variations and AI edits. A product's name and description still guide the image. The images carry no SynthID watermark; the page says they are AI-generated.

**Not verified live:** the tests use a fake Workers AI API. The request and response format comes from Cloudflare's docs as of 2026-12-23. After adding a token, generate one image. Check that it appears in the Media Library and that the Cloudflare dashboard shows the neurons used.

How it works:
- **Credits.** They are reserved before the provider is called. If the provider or storage fails, they are refunded automatically, once per request. Repeating a request with the same request id returns the first image without charging again. A user can run only one generation at a time. If the server stops partway through a request, it is refunded when that user next generates.
- **Storage.** Every image is saved to the Media Library (private R2 bucket) as "AI generated". Nothing is kept permanently on the API server's disk.
- **Plan feature.** The feature key is `ai_images`. The `AddImageGeneration` migration adds it to every existing plan. To restrict it, remove it from a plan in Admin > Billing.
- **Variations and AI edits.** These send the original image back to the model as a reference and save the result as a **new** image. The original is never changed.
- **Product photos.** A product photo is sent as a reference. The model tries to keep the product's look, but **exact reproduction is not guaranteed**. Users are told to check results.
- **Text in images.** Images have no text unless the user turns on "Draw text into the image" and types the exact words. For prices and offers, the page suggests adding text in Creative Studio instead ("Open in Creative Studio" passes the image and an optional headline and CTA).
- **Marketing text.** Headlines, captions, CTAs and hashtags use the existing text AI (post copy, 1 credit). This needs a business.
- **SynthID.** Every Gemini image carries Google's invisible SynthID watermark marking it as AI-generated. The page says so.

**Not verified live:** no real Gemini image call has been made. The tests and the browser check used a fake image API. Before launch, set a billed key and generate one image of each aspect ratio (1:1, 4:5, 9:16, 16:9). Check the result, the charge in Google's billing, and the 5-credit deduction in Luma. The Interactions API request format comes from Google's docs as of 2026-12-22.

### 3.15 AI Reel audio: voiceover, music, subtitles (**Optional**, needs FFmpeg and the Media Library)

Reel Studio (step 3) has a Sound panel, a Subtitles panel and a timeline with four tracks: video, voiceover, music and subtitles. The export mixes the audio with FFmpeg and burns subtitles into the MP4. Without audio turned on, export works exactly as before (silent MP4).

Voiceover and transcription use their **own** providers and keys, kept apart from the text AI in section 3.3.

| Setting | Where | What to do |
|---|---|---|
| `GEMINI_TTS_API_KEY` | `.env`, or Admin > Integrations > "AI voiceovers (Gemini TTS)" | A Google AI Studio key. It can be the same key as `GEMINI_API_KEY` or a different one. Without it, the voiceover section says it is not set up. |
| `GEMINI_TTS_MODEL` | `.env` or Admin > Integrations | Default `gemini-3.8-flash-tts`. It must be a TTS model. |
| `GROQ_STT_API_KEY` | `.env`, or Admin > Integrations > "Subtitles from speech (Groq Whisper)" | A Groq key, used for Whisper (`whisper-large-v3-turbo`). It can be the same as `GROQ_API_KEY`. Without it, "From speech" subtitles are off; "From script" subtitles still work. |
| `TextToSpeech:CreditsPerVoiceover` | appsettings | Default 1 |
| `SpeechToText:CreditsPerTranscription` | appsettings | Default 1 |
| `TextToSpeech:MaxTextLength`, `SpeechToText:MaxFileMb`, `SpeechToText:MaxSeconds` | appsettings | Defaults 2500 characters, 25 MB, 600 seconds |
| `ReelExport:TimeoutSeconds` | appsettings (optional) | Default 300. How long one export may run before FFmpeg is stopped |

How it works:
- **Credits.** Voiceover 1 credit, speech-to-text 1 credit, on every plan. Script-based subtitles, voice samples and exports are free. Credits are taken on the server before the provider is called and refunded once if it fails. Repeating a request id does not charge twice. The feature key is `ai_audio`; the `AddReelAudio` migration adds it to every existing plan.
- **Voices.** The voice list is Gemini's published TTS voice list. Voice samples are generated once per voice and cached in memory (free to the user, but they do use your Gemini quota).
- **Storage.** Voiceovers and uploaded audio are saved to the Media Library as audio items. Nothing is kept on the API server after an export, except the MP4 itself when the Media Library runs in local mode.
- **Music.** Users can upload their own audio. Admins add shared tracks in **Admin > Music**. Every admin track needs a title, a licence name and a ticked "allows commercial and social media use" box. Only add music you hold a licence for. Luma never downloads music from YouTube or other sites.
- **Subtitles.** "From script" timing is estimated from word counts. "From speech" uses Groq Whisper on a voiceover or video and gives real timings. Users can edit text, timing and style, and download an SRT file.
- **Fonts.** Subtitles use Windows fonts (Segoe UI, Georgia, and Nirmala UI for Indian scripts). On Linux this needs the same font fix as captions (section 2).
- **Free tiers.** Google and Groq free tiers may use submitted data to improve their products. Use paid tiers if users' scripts or audio are private.

**Not verified live:** no real Gemini TTS or Groq Whisper call has been made. The tests and the browser check used a local fake. Before launch, set both keys, generate a voiceover in two languages, transcribe it, export a Reel with voiceover, music and subtitles, and check the credit charges.

### 3.16 Notifications and Activity Center (**built in**, email part needs Resend)

The bell in the top bar, the **Notifications** page, the **Activity** page and **Settings > Notifications** need no new keys and no new service. Notifications are saved in SQL Server first. Live delivery over SignalR is an extra on top, so nothing is lost when a browser is closed.

| Setting | Where | What to do |
|---|---|---|
| `RESEND_API_KEY` and `APP_FRONTEND_URL` | Section 3.7 | Needed only for notification **emails**. Without Resend, in-app notifications still work and the email toggle says email is not set up. |
| `Notifications:LowCreditThreshold` | appsettings (optional) | Default 10. A "credits running low" notice is sent when the balance drops below this. |

How it works:
- **Real events only.** Notifications come from what really happens: posts and Reels published or failed (Facebook and Instagram, now and scheduled), schedules made or cancelled, accounts connected, disconnected or needing to reconnect, Shopify sync and sign-in problems, AI images and Reel exports ready or failed, low or used-up credits, credit purchases, payments, subscription changes and reminders, and account and security changes.
- **Live updates.** The browser connects to `/hubs/notifications` over a **WebSocket**. It first asks the API for a single-use ticket that lasts 60 seconds; tokens are never put in the URL. If a proxy or host sits in front of the API (Nginx, IIS, Cloudflare and so on), **it must allow WebSocket upgrades** on that path. Without them, notifications still show up when the page loads or the bell refreshes, but not live.
- **Emails.** Only important events are emailed: failed posts or Reels, payments that succeed or fail, credit purchases, and subscriptions that are about to end or have ended. Each event is emailed at most once. Failed sends are retried up to 3 times. Users must have a confirmed email address. Password and email-change alerts keep using the existing account security emails.
- **Preferences.** Each user can turn in-app and email notifications on or off, and turn off each category. **Account and security notifications are always on** and cannot be turned off.
- **Activity Center.** A separate history of what the user did and what happened (published, scheduled, imported, signed out and so on). It is kept even when notifications for that category are off.
- **Subscription reminders** ("ends in 3 days") are sent by the billing job (section 3.12), so they only run when payments are set up.
- **One server only.** Live connections and tickets are kept in memory. With more than one API instance, a user connected to another instance does not get live updates (they still see everything on refresh). Scaling out needs a SignalR backplane, such as Redis or Azure SignalR, which is not set up.
- **No cleanup yet.** Old notifications and activity are kept until the user deletes them or their account is deleted.

**Not verified live:** notification emails were tested only against a fake Resend server, and the publishing, Shopify and payment events only against fake Meta, Shopify and Razorpay servers. In-app and live delivery were checked in a browser against the local API. Before launch, publish one real post, make one test-mode payment, and check that the notification and the email arrive.

### 3.17 Meta Ads: reports, campaigns and the AI Ads Assistant (**Optional**, needs the Meta app from section 3.5)

You'll find this under **Marketing > Meta Ads**, with a summary card in **Settings > Integrations**. It uses the same Meta app as section 3.5. Advertising access is separate, though: connecting a Facebook Page or Instagram account does **not** give Luma access to ads. Each user connects their ad accounts separately.

| Setting | Where | What to do |
|---|---|---|
| `META_APP_ID`, `META_APP_SECRET` | Section 3.5 | Reused. No new app is needed. |
| `META_ADS_REDIRECT_URI` | env (optional) | The callback, `https://<your-api>/api/meta-ads/callback`. If it is not set, the API builds it from the request. **Add this exact URL to the Meta app's Valid OAuth Redirect URIs.** |
| `META_ADS_GRAPH_API_VERSION` | env (optional) | Uses `META_GRAPH_API_VERSION` (v26.0) when not set. Meta's newest version is v27.0 (November 2026). Test before switching. |
| `MetaAds:ReportCacheMinutes` | appsettings (optional) | Default 5. How long reports are kept before Meta is asked again. |
| `MetaAds:CreditsPerAssistantRequest` | appsettings (optional) | Default 1. Luma AI credits per AI Ads Assistant answer. |
| `MetaAds:MaxBudget` | appsettings (optional) | Default 1,000,000 (in the ad account's currency). An upper limit on any budget entered in Luma. |

In the Meta developer dashboard:
1. Add the **Marketing API** product to the app.
2. Add the permissions **`ads_read`** (reports) and **`ads_management`** (create, pause and resume campaigns). Luma asks only for `ads_read` on plans without campaign management.
3. In development mode, only people with a role on the app (admin, developer, tester) who are also admins of the ad account can use it. Otherwise Meta returns error 270, which Luma explains to the user.
4. To let **other people's** ad accounts connect, both permissions need **Advanced Access**, which requires **Meta App Review and Business Verification**. App Review needs a screencast of the connect, report, create and pause flows.
5. Marketing API access starts at the **Limited** tier, which has low rate limits. Meta upgrades to Full access after enough successful calls (about 500 in 15 days with a low error rate). Until then, expect "rate limited" messages. Luma then shows saved history and the wait time.

How it works:
- **Plans** (Admin > Billing): `meta_ads` turns on reports, `meta_ads_ai` turns on the AI Ads Assistant, and `meta_ads_manage` allows creating, pausing and resuming campaigns. **Max Meta ad accounts** limits connected accounts. The migration sets free and starter plans to 1 account, professional to 3 and business to 10. Only professional and business get campaign management.
- **Ad spend is billed by Meta** to the user's own ad account and payment method. Luma never touches Meta billing or payment methods. Ad spend is separate from Luma plans and AI credits.
- **Never launched automatically.** New campaigns, ad sets and ads are always created **paused**, after a review screen and a confirmation. Resuming a campaign asks the user to confirm that it will start spending, and shows the budget. Every status change is read back from Meta. Luma reports success only if Meta confirms it. If a later creation step fails, the partly created campaign is deleted.
- **Real numbers only.** Metrics Meta does not return are shown as "Not available", not 0. ROAS is shown only when Meta reports it. Daily figures are saved when reports are viewed, so they can be shown, marked as saved data, when Meta is unavailable.
- Tokens are stored encrypted with `SOCIAL_TOKEN_ENCRYPTION_KEY` and never sent to the browser. Every connection, disconnection, status change and creation is written to an audit log, shown on the Ad accounts page.

Current limits: only the **Traffic** and **Awareness** objectives; **image** ads only (no video or carousel); interests from the AI are suggestions to type into Meta Ads Manager, not Meta targeting IDs; no background sync (history is saved only when reports are opened); pending selections and report caches are in memory, so one API instance only.

**Not verified live:** everything was tested against a fake Meta API (18 backend tests) only. No real ad account was used and no real money was spent. Before launch, connect a real ad account you own, check the reports against Ads Manager, create a campaign with a tiny budget, confirm it shows as paused in Ads Manager, then delete it there.

---

## 4. Production checklist

- [ ] `JWT_KEY` and `SOCIAL_TOKEN_ENCRYPTION_KEY` are set and backed up somewhere safe.
- [ ] `ASPNETCORE_ENVIRONMENT=Production` is set, and `ConnectionStrings__Default` points at the production database.
- [ ] Migrations were applied by hand after a database backup (the API refuses to start if any are missing).
- [ ] CORS origins, `VITE_API_URL`, `APP_FRONTEND_URL` and `Meta__FrontendUrl` point at the real domains.
- [ ] The API host has a persistent disk for `wwwroot/uploads` and `wwwroot/exports`.
- [ ] In Admin > Billing, the Free plan's features were reviewed and the paid plans and credit packs to sell were enabled.
- [ ] The Resend domain is verified and a test email arrives.
- [ ] Both R2 buckets exist, the private bucket has public access **off**, and a test upload, preview, download and delete works.
- [ ] Razorpay: a test-mode purchase works, webhooks arrive, and plans are enabled in Admin > Billing.
- [ ] FFmpeg is installed, and Reel fonts are fixed if the server runs Linux.
- [ ] Python and rembg are installed if you want background removal.
- [ ] Forwarded headers are configured if the API runs behind a proxy, so rate limits see real client IPs.
- [ ] The Meta app has `read_insights` and `instagram_manage_insights`, with App Review done if others' accounts will use it.
- [ ] Users have been told to reconnect their Facebook Pages once, for Page insights.
- [ ] Users have been told they need to sign in again once.
- [ ] If AI images are offered: a billed Gemini image key is set, one test image per ratio was generated, and the credit charge was checked.
- [ ] If Reel audio is offered: TTS and speech-to-text keys are set, a live voiceover, a transcription and an export with sound were tested, and every Admin > Music track has a real licence.
- [ ] Notifications: the proxy allows WebSockets on `/hubs/notifications`, the bell updates live after a real publish, and one notification email arrives. Only one API instance runs, or a SignalR backplane was added.
- [ ] Meta Ads: the Marketing API product, `ads_read` and `ads_management` are added, `{api}/api/meta-ads/callback` is a valid redirect URI, App Review is done if others' ad accounts will connect, and a real paused test campaign was created and checked in Ads Manager.

## 5. What has and has not been verified

| Area | Automated tests | Live external test |
|---|---|---|
| Auth, sessions, account management | Yes | Not applicable (no external service) |
| Email sending | Fake sender | **No** |
| Razorpay payments and webhooks | Test signatures | **No** |
| R2 public and private buckets | Mocked R2 | **No** |
| Media Library in local mode | Yes, plus a browser check | Not applicable |
| Reel export with FFmpeg | Yes (on Windows) | Not applicable |
| Meta and Shopify | Partial | Follow their setup docs and test with your own app |
| Social analytics (Instagram, Facebook insights) | Fake Meta API, plus a browser check against a local fake | **No** |
| AI Image Studio (Gemini images) | Fake image API (33 tests), plus a browser check against a local fake | **No** |
| Reel audio (Gemini TTS, Groq Whisper) | Fake audio APIs (27 tests), plus a browser check against a local fake | **No** |
| Reel audio mixing and burned subtitles (FFmpeg) | Yes (on Windows), plus a browser export check | Not applicable |
| Notifications, preferences, Activity Center, live updates (SignalR) | Yes (18 backend tests, 9 frontend tests), plus a two-tab browser check against the local API | Not applicable |
| Notification emails (Resend) | Fake sender | **No** |
| Meta Ads (connect, reports, campaigns, create paused, AI assistant) | Fake Meta API (18 backend tests, 7 frontend tests) | **No** |
